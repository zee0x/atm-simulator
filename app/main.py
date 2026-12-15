"""ATM Simulator — Flask backend.

API (kept small, as the assignment asks):
  POST /api/card        insert the demo card (optionally with a new 4-digit PIN) -> session token
  POST /api/verify-pin  check the PIN (max 3 attempts, counted here)
  GET  /api/account     balance + transaction history
  POST /api/withdraw    withdraw cash in TL (50-500 TL, multiples of 50, not above balance) as banknotes
  GET  /health          application status
  GET  /metrics         Prometheus metrics
"""
import json
import logging
import os
import re
import secrets
import time

from flask import Flask, g, jsonify, request, send_from_directory
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from werkzeug.middleware.proxy_fix import ProxyFix

from . import db
from .observability import (
    ACTIVE_SESSIONS, APP_INFO, CARDS_EJECTED, CARDS_INSERTED, LATENCY, PIN_RESULTS, REQUESTS,
    NOTES_DISPENSED, RULE_VIOLATIONS, WITHDRAWALS, WITHDRAWN_TL, log, setup_logging,
)

MIN_WITHDRAWAL_TL = 50
MAX_WITHDRAWAL_TL = 500
NOTE_STEP_TL = 50
NOTE_MODES = ("large", "mixed")
MAX_PIN_ATTEMPTS = 3
PIN_RE = re.compile(r"^\d{4}$")
VISITOR_RE = re.compile(r"^[A-Za-z0-9_-]{20,64}$")
VISITOR_COOKIE = "atm_visitor"
# Render sets RENDER_GIT_COMMIT; the Docker build sets APP_VERSION.
VERSION = os.environ.get("RENDER_GIT_COMMIT") or os.environ.get("APP_VERSION", "dev")
STATIC_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "static")


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, **extra):
        super().__init__(message)
        self.status, self.code, self.message, self.extra = status, code, message, extra


def tl(value: float) -> str:
    """2000 -> '2,000 TL', 12.5 -> '12.50 TL'."""
    text = f"{value:,.2f}".replace(".00", "")
    return f"{text} TL"


def create_app(config: dict | None = None) -> Flask:
    app = Flask(__name__, static_folder=None)
    app.config.update(
        DATABASE=os.environ.get("DATABASE_PATH", os.path.join("data", "atm.db")),
        SESSION_TIMEOUT=int(os.environ.get("SESSION_TIMEOUT_SECONDS", "120")),
        ALLOW_FAULT_INJECTION=os.environ.get("ALLOW_FAULT_INJECTION", "false").lower() == "true",
        CLOCK=time.time,
    )
    app.config.update(config or {})
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)  # behind Render's HTTPS proxy
    logger = setup_logging()
    APP_INFO.info({
        "version": VERSION,
        "student": os.environ.get("STUDENT_NAME", "unknown"),
        "student_id": os.environ.get("STUDENT_ID", "unknown"),
    })
    db.init_db(app.config["DATABASE"])
    log(logger, logging.INFO, "ATM simulator started", event="startup",
        session_timeout=app.config["SESSION_TIMEOUT"], fault_injection=app.config["ALLOW_FAULT_INJECTION"])

    def now() -> float:
        return app.config["CLOCK"]()

    def conn():
        if "db" not in g:
            g.db = db.connect(app.config["DATABASE"])
        return g.db

    @app.teardown_appcontext
    def close_db(_exc):
        connection = g.pop("db", None)
        if connection is not None:
            connection.close()

    # ---- request metrics, request logs and optional fault injection ---------
    @app.before_request
    def before():
        g.start = time.perf_counter()
        if app.config["ALLOW_FAULT_INJECTION"] and request.path.startswith("/api/"):
            fault = request.headers.get("X-Simulate-Fault", "")
            if fault == "slow":
                time.sleep(1.5)
            elif fault == "error":
                raise RuntimeError("Simulated cash dispenser fault")

    @app.after_request
    def after(response):
        endpoint = request.url_rule.rule if request.url_rule else "unmatched"
        duration = time.perf_counter() - g.get("start", time.perf_counter())
        REQUESTS.labels(request.method, endpoint, str(response.status_code)).inc()
        LATENCY.labels(endpoint).observe(duration)
        if endpoint.startswith("/api/"):
            log(logger, logging.INFO, "request completed", method=request.method, path=endpoint,
                status=response.status_code, duration_ms=round(duration * 1000, 1))
        return response

    @app.errorhandler(ApiError)
    def api_error(err: ApiError):
        return jsonify({"error": err.code, "message": err.message, **err.extra}), err.status

    @app.errorhandler(Exception)
    def server_error(err: Exception):
        if hasattr(err, "code") and isinstance(getattr(err, "code"), int) and err.code < 500:
            return jsonify({"error": "not_found" if err.code == 404 else "bad_request",
                            "message": str(err)}), err.code
        logger.error("unhandled server error", exc_info=err,
                     extra={"fields": {"event": "server_error", "path": request.path}})
        return jsonify({"error": "server_error",
                        "message": "Sorry, the ATM had a technical problem. Please take your card and try again."}), 500

    # ---- helpers --------------------------------------------------------------
    def body() -> dict:
        data = request.get_json(silent=True)
        return data if isinstance(data, dict) else {}

    def load_session(require_pin: bool = True):
        token = request.headers.get("X-Session-Token", "")
        row = conn().execute(
            "SELECT s.*, a.card_last4, a.balance_kurus, a.pin_hash FROM sessions s "
            "JOIN accounts a ON a.id = s.account_id WHERE s.token = ?", (token,)).fetchone()
        if row is None or not row["active"]:
            raise ApiError(401, "no_session", "No card inserted. Please insert your card to start.")
        if now() - row["last_activity"] > app.config["SESSION_TIMEOUT"]:
            with conn():
                conn().execute("UPDATE sessions SET active = 0 WHERE token = ?", (token,))
            CARDS_EJECTED.labels("timeout").inc()
            log(logger, logging.INFO, "session expired after inactivity", event="session_expired",
                account_id=row["account_id"])
            raise ApiError(401, "session_expired",
                           "Your session has ended because of inactivity. Please take your card.")
        with conn():
            conn().execute("UPDATE sessions SET last_activity = ? WHERE token = ?", (now(), token))
        if require_pin and not row["authenticated"]:
            raise ApiError(401, "pin_required", "Please enter your PIN first.")
        return row

    # ---- pages ----------------------------------------------------------------
    @app.get("/")
    def index():
        return send_from_directory(STATIC_DIR, "index.html")

    @app.get("/static/<path:filename>")
    def static_files(filename):
        return send_from_directory(STATIC_DIR, filename)

    @app.get("/health")
    def health():
        try:
            conn().execute("SELECT 1").fetchone()
            database = "ok"
        except Exception:  # pragma: no cover - reported, not raised
            database = "error"
        status = "ok" if database == "ok" else "degraded"
        return jsonify({
            "status": status, "service": "atm-simulator", "database": database,
            "student": os.environ.get("STUDENT_NAME", ""), "student_id": os.environ.get("STUDENT_ID", ""),
            "version": VERSION,
        }), 200 if status == "ok" else 503

    @app.get("/metrics")
    def metrics():
        cutoff = now() - app.config["SESSION_TIMEOUT"]
        active = conn().execute(
            "SELECT COUNT(*) FROM sessions WHERE active = 1 AND last_activity >= ?", (cutoff,)).fetchone()[0]
        ACTIVE_SESSIONS.set(active)
        return generate_latest(), 200, {"Content-Type": CONTENT_TYPE_LATEST}

    # ---- API ------------------------------------------------------------------
    @app.post("/api/card")
    def insert_card():
        data = body()
        new_pin = data.get("new_pin")
        if new_pin is not None and not (isinstance(new_pin, str) and PIN_RE.match(new_pin)):
            log(logger, logging.WARNING, "invalid custom PIN format", event="rule_violation", rule="pin_format")
            raise ApiError(400, "invalid_pin_format", "Your new PIN must be exactly 4 digits. Please try again.")
        visitor = request.cookies.get(VISITOR_COOKIE, "")
        new_visitor = not VISITOR_RE.match(visitor)
        if new_visitor:
            visitor = secrets.token_urlsafe(24)
        with conn():
            account = db.get_or_create_account(conn(), visitor, now())
            if new_pin is not None:
                conn().execute("UPDATE accounts SET pin_hash = ? WHERE id = ?",
                               (db.hash_pin(new_pin), account["id"]))
            token = db.new_session(conn(), account["id"], now())
        CARDS_INSERTED.inc()
        log(logger, logging.INFO, "card inserted", event="card_inserted", account_id=account["id"],
            card_last4=account["card_last4"], custom_pin_set=new_pin is not None)
        response = jsonify({"session_token": token, "card_last4": account["card_last4"],
                            "pin_changed": new_pin is not None,
                            "timeout_seconds": app.config["SESSION_TIMEOUT"],
                            "max_attempts": MAX_PIN_ATTEMPTS})
        response.set_cookie(VISITOR_COOKIE, visitor, max_age=365 * 86400, httponly=True, samesite="Lax",
                            secure=request.is_secure)
        return response

    @app.post("/api/verify-pin")
    def verify_pin():
        session = load_session(require_pin=False)
        if session["authenticated"]:
            return jsonify({"ok": True})
        pin = body().get("pin")
        if not (isinstance(pin, str) and PIN_RE.match(pin)):
            raise ApiError(400, "invalid_pin_format", "Please enter all 4 digits of your PIN.")
        if db.check_pin(pin, session["pin_hash"]):
            with conn():
                conn().execute("UPDATE sessions SET authenticated = 1 WHERE token = ?", (session["token"],))
            PIN_RESULTS.labels("correct").inc()
            log(logger, logging.INFO, "PIN verified", event="pin_ok", account_id=session["account_id"])
            return jsonify({"ok": True})
        attempts = session["attempts"] + 1
        remaining = MAX_PIN_ATTEMPTS - attempts
        PIN_RESULTS.labels("incorrect").inc()
        with conn():
            conn().execute("UPDATE sessions SET attempts = ?, active = ? WHERE token = ?",
                           (attempts, 1 if remaining > 0 else 0, session["token"]))
        log(logger, logging.WARNING, "incorrect PIN entered", event="pin_incorrect",
            account_id=session["account_id"], attempt=attempts, attempts_remaining=remaining)
        if remaining <= 0:
            CARDS_EJECTED.labels("pin_limit").inc()
            log(logger, logging.WARNING, "card ejected after 3 incorrect PIN attempts", event="card_ejected",
                reason="pin_limit", account_id=session["account_id"])
            raise ApiError(403, "pin_limit_reached",
                           "PIN limit reached — incorrect PIN entered 3 times. Card ejected.", card_ejected=True)
        word = "attempt" if remaining == 1 else "attempts"
        raise ApiError(401, "incorrect_pin", f"Incorrect PIN — {remaining} {word} remaining",
                       attempts_remaining=remaining)

    @app.get("/api/account")
    def account():
        session = load_session()
        return jsonify({
            "card_last4": session["card_last4"],
            "currency": "TRY",
            "balance_tl": session["balance_kurus"] / 100,
            "transactions": db.history(conn(), session["account_id"]),
        })

    @app.post("/api/withdraw")
    def withdraw():
        session = load_session()
        data = body()
        amount = data.get("amount_tl")
        if isinstance(amount, str) and amount.strip().isdigit():
            amount = int(amount.strip())
        if isinstance(amount, float) and amount.is_integer():
            amount = int(amount)
        if not isinstance(amount, int) or isinstance(amount, bool):
            violation("whole_lira", session)
            raise ApiError(400, "invalid_amount", "Please enter a whole TL amount, for example 150.")
        mode = data.get("notes", "large")
        if mode not in NOTE_MODES:
            raise ApiError(400, "invalid_notes", "Please choose Large notes or Mixed notes.")
        balance = session["balance_kurus"] / 100
        if amount > MAX_WITHDRAWAL_TL:
            violation("maximum", session, amount)
            raise ApiError(400, "above_maximum",
                           "Maximum withdrawal is 500 TL. Please enter an amount of 500 TL or less.")
        if amount < MIN_WITHDRAWAL_TL:
            violation("minimum", session, amount)
            raise ApiError(400, "below_minimum", "Minimum withdrawal is 50 TL.")
        if amount % NOTE_STEP_TL:
            violation("not_multiple_of_50", session, amount)
            raise ApiError(400, "not_multiple_of_50",
                           "This ATM dispenses 50, 100 and 200 TL notes only. Please enter a multiple of 50.")
        if amount > balance:
            violation("insufficient_funds", session, amount)
            raise ApiError(400, "insufficient_funds", f"Insufficient funds. Your balance is {tl(balance)}.",
                           balance_tl=balance)
        notes = db.breakdown(amount, mode)
        new_balance = session["balance_kurus"] - amount * 100
        with conn():
            conn().execute("UPDATE accounts SET balance_kurus = ? WHERE id = ?", (new_balance, session["account_id"]))
            cur = conn().execute(
                "INSERT INTO transactions (account_id, type, amount_kurus, balance_after_kurus, notes, created_at) "
                "VALUES (?, 'Withdrawal', ?, ?, ?, ?)",
                (session["account_id"], amount * 100, new_balance, json.dumps(notes), now()))
        WITHDRAWALS.labels(mode).inc()
        WITHDRAWN_TL.inc(amount)
        for item in notes:
            NOTES_DISPENSED.labels(str(item["note"])).inc(item["count"])
        log(logger, logging.INFO, "cash withdrawn", event="withdrawal", account_id=session["account_id"],
            amount_tl=amount, balance_after_tl=new_balance / 100, note_mode=mode,
            notes=" + ".join(f"{i['note']} TL x {i['count']}" for i in notes))
        return jsonify({"ok": True, "currency": "TRY", "amount_tl": amount, "balance_tl": new_balance / 100,
                        "note_mode": mode, "notes": notes, "transaction_id": cur.lastrowid,
                        "timestamp": now()})

    def violation(rule: str, session, amount=None):
        RULE_VIOLATIONS.labels(rule).inc()
        log(logger, logging.WARNING, "withdrawal rejected by business rule", event="rule_violation",
            rule=rule, amount_tl=amount, account_id=session["account_id"])

    return app
