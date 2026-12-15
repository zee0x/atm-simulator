"""Structured JSON logging and Prometheus metrics for the ATM simulator."""
import json
import logging
import os
import sys
from datetime import datetime, timezone

from logging.handlers import RotatingFileHandler

from prometheus_client import Counter, Gauge, Histogram, Info

SERVICE = "atm-simulator"

# Fields that must never reach the logs, even by mistake.
FORBIDDEN_FIELDS = {"pin", "new_pin", "card_number"}


class JsonFormatter(logging.Formatter):
    """One JSON object per line: easy to search and filter in Loki."""

    def format(self, record: logging.LogRecord) -> str:
        entry = {
            "timestamp": datetime.fromtimestamp(record.created, timezone.utc).isoformat(timespec="milliseconds"),
            "level": record.levelname.lower(),
            "service": SERVICE,
            "logger": record.name,
            "message": record.getMessage(),
        }
        student = os.environ.get("STUDENT_ID") or os.environ.get("STUDENT_NAME")
        if student:
            entry["student"] = student
        for key, value in getattr(record, "fields", {}).items():
            if key not in FORBIDDEN_FIELDS:
                entry[key] = value
        if record.exc_info:
            entry["exception"] = self.formatException(record.exc_info)
        return json.dumps(entry)


class StdoutHandler(logging.StreamHandler):
    """Always writes to the *current* sys.stdout (container logs; works with test capture)."""

    @property
    def stream(self):
        return sys.stdout

    @stream.setter
    def stream(self, _value):
        pass


def setup_logging() -> logging.Logger:
    logger = logging.getLogger("atm")
    logger.setLevel(os.environ.get("LOG_LEVEL", "INFO").upper())
    logger.handlers.clear()
    logger.propagate = False
    formatter = JsonFormatter()
    stdout = StdoutHandler()
    stdout.setFormatter(formatter)
    logger.addHandler(stdout)
    log_file = os.environ.get("LOG_FILE")
    if log_file:  # In docker compose, Grafana Alloy tails this file and ships it to Loki.
        os.makedirs(os.path.dirname(log_file) or ".", exist_ok=True)
        file_handler = RotatingFileHandler(log_file, maxBytes=5_000_000, backupCount=3, encoding="utf-8")
        file_handler.setFormatter(formatter)
        logger.addHandler(file_handler)
    return logger


def log(logger: logging.Logger, level: int, message: str, **fields) -> None:
    logger.log(level, message, extra={"fields": fields})


# ---- Prometheus metrics -----------------------------------------------------
REQUESTS = Counter("atm_http_requests_total", "HTTP requests", ["method", "endpoint", "status"])
LATENCY = Histogram(
    "atm_http_request_duration_seconds", "HTTP request duration", ["endpoint"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5),
)
CARDS_INSERTED = Counter("atm_cards_inserted_total", "Cards inserted")
PIN_RESULTS = Counter("atm_pin_attempts_total", "PIN attempts", ["result"])
CARDS_EJECTED = Counter("atm_cards_ejected_total", "Cards ejected by the server", ["reason"])
WITHDRAWALS = Counter("atm_withdrawals_total", "Successful withdrawals", ["notes"])
WITHDRAWN_TL = Counter("atm_withdrawn_tl_total", "Total cash withdrawn in Turkish lira (TL)")
NOTES_DISPENSED = Counter("atm_notes_dispensed_total", "Banknotes dispensed", ["denomination_tl"])
RULE_VIOLATIONS = Counter("atm_rule_violations_total", "Rejected withdrawals", ["rule"])
APP_INFO = Info("atm_app", "Application build and owner information")
ACTIVE_SESSIONS = Gauge("atm_active_sessions", "Card sessions active in the last 2 minutes")
