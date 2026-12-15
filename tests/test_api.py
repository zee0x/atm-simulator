"""API tests for the ATM simulator business rules."""
import json

import pytest

from app.main import create_app


class Clock:
    def __init__(self):
        self.t = 1_800_000_000.0

    def __call__(self):
        return self.t


@pytest.fixture
def clock():
    return Clock()


@pytest.fixture
def app(tmp_path, clock):
    return create_app({"DATABASE": str(tmp_path / "test.db"), "CLOCK": clock, "TESTING": True})


@pytest.fixture
def client(app):
    return app.test_client()


def insert_card(client, new_pin=None):
    payload = {} if new_pin is None else {"new_pin": new_pin}
    res = client.post("/api/card", json=payload)
    assert res.status_code == 200, res.get_json()
    return res.get_json()["session_token"]


def verify(client, token, pin):
    return client.post("/api/verify-pin", json={"pin": pin}, headers={"X-Session-Token": token})


def logged_in(client, pin="1234"):
    token = insert_card(client)
    assert verify(client, token, pin).status_code == 200
    return token


def withdraw(client, token, amount):
    return client.post("/api/withdraw", json={"amount": amount}, headers={"X-Session-Token": token})


def account(client, token):
    return client.get("/api/account", headers={"X-Session-Token": token})


# ---- health -------------------------------------------------------------------
def test_health(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.get_json()["status"] == "ok"


def test_metrics_endpoint(client):
    client.get("/health")
    res = client.get("/metrics")
    assert res.status_code == 200
    assert b"atm_http_requests_total" in res.data


# ---- PIN ------------------------------------------------------------------------
def test_correct_pin(client):
    token = insert_card(client)
    res = verify(client, token, "1234")
    assert res.status_code == 200 and res.get_json()["ok"] is True


def test_wrong_pin_reports_remaining_attempts(client):
    token = insert_card(client)
    res = verify(client, token, "0000")
    assert res.status_code == 401
    body = res.get_json()
    assert body["attempts_remaining"] == 2
    assert body["message"] == "Incorrect PIN — 2 attempts remaining"


def test_three_wrong_pins_eject_card(client):
    token = insert_card(client)
    verify(client, token, "1111")
    verify(client, token, "2222")
    res = verify(client, token, "3333")
    assert res.status_code == 403
    assert res.get_json()["card_ejected"] is True
    assert "PIN limit reached" in res.get_json()["message"]
    # The session is closed: even the correct PIN is refused now.
    assert verify(client, token, "1234").status_code == 401


def test_account_requires_pin(client):
    token = insert_card(client)
    assert account(client, token).status_code == 401


def test_pin_is_stored_hashed(app, client):
    insert_card(client, new_pin="9876")
    import sqlite3
    conn = sqlite3.connect(app.config["DATABASE"])
    stored = conn.execute("SELECT pin_hash FROM accounts").fetchone()[0]
    assert "9876" not in stored and "1234" not in stored


# ---- withdrawal rules ---------------------------------------------------------------
def test_minimum_withdrawal(client):
    res = withdraw(client, logged_in(client), 10)
    assert res.status_code == 400
    assert res.get_json()["message"] == "Minimum withdrawal is $20."


def test_maximum_withdrawal(client):
    res = withdraw(client, logged_in(client), 501)
    assert res.status_code == 400
    assert res.get_json()["message"] == "Maximum withdrawal is $500. Please enter an amount of $500 or less."


def test_insufficient_funds(client):
    token = logged_in(client)
    balance = account(client, token).get_json()["balance"]  # seeded: $1,200
    for _ in range(2):
        assert withdraw(client, token, 500).status_code == 200
    res = withdraw(client, token, 300)
    assert res.status_code == 400
    assert res.get_json()["error"] == "insufficient_funds"
    assert res.get_json()["message"] == f"Insufficient funds. Your balance is ${balance - 1000:,.0f}."


def test_invalid_amount(client):
    assert withdraw(client, logged_in(client), "abc").status_code == 400


def test_withdrawal_saved_in_history(client):
    token = logged_in(client)
    before = account(client, token).get_json()
    res = withdraw(client, token, 60)
    assert res.status_code == 200
    after = account(client, token).get_json()
    assert after["balance"] == before["balance"] - 60
    newest = after["transactions"][0]
    assert newest["type"] == "Withdrawal" and newest["amount"] == 60
    assert newest["balance_after"] == after["balance"]
    assert len(after["transactions"]) == len(before["transactions"]) + 1


def test_history_is_seeded_and_newest_first(client):
    txs = account(client, logged_in(client)).get_json()["transactions"]
    assert len(txs) >= 3
    assert [t["timestamp"] for t in txs] == sorted((t["timestamp"] for t in txs), reverse=True)


# ---- session timeout ----------------------------------------------------------------
def test_session_expires_after_inactivity(client, clock):
    token = logged_in(client)
    clock.t += 119
    assert account(client, token).status_code == 200  # activity resets the timer
    clock.t += 121
    res = account(client, token)
    assert res.status_code == 401
    assert res.get_json()["error"] == "session_expired"
    assert account(client, token).get_json()["error"] == "no_session"


# ---- custom PIN and visitor isolation -------------------------------------------------
def test_custom_pin(client):
    token = insert_card(client, new_pin="4321")
    assert verify(client, token, "1234").status_code == 401  # old demo PIN no longer works
    token = insert_card(client)  # PIN persists for this visitor
    assert verify(client, token, "4321").status_code == 200


def test_custom_pin_must_be_four_digits(client):
    for bad in ["12", "12345", "12a4", 1234]:
        res = client.post("/api/card", json={"new_pin": bad})
        assert res.status_code == 400


def test_pin_limit_applies_to_custom_pin(client):
    token = insert_card(client, new_pin="5555")
    for pin in ["1234", "0000"]:
        assert verify(client, token, pin).status_code == 401
    assert verify(client, token, "1111").status_code == 403


def test_visitors_are_isolated(app):
    alice, bob = app.test_client(), app.test_client()
    token_a = insert_card(alice, new_pin="1111")
    assert verify(alice, token_a, "1111").status_code == 200
    assert withdraw(alice, token_a, 500).status_code == 200

    token_b = insert_card(bob)  # Bob still has the default PIN and full balance
    assert verify(bob, token_b, "1111").status_code == 401
    assert verify(bob, token_b, "1234").status_code == 200
    bob_account = account(bob, token_b).get_json()
    assert bob_account["balance"] == 1200
    assert all(t["timestamp"] < 1_800_000_000 for t in bob_account["transactions"])
    # Bob cannot use Alice's session either: tokens are per card insert.
    assert account(alice, token_a).get_json()["balance"] == 700


# ---- logging --------------------------------------------------------------------------
def test_logs_are_json_and_never_contain_pin(client, capsys):
    token = insert_card(client, new_pin="8642")
    verify(client, token, "1357")
    out = capsys.readouterr().out.strip().splitlines()
    entries = [json.loads(line) for line in out]
    assert any(e["level"] == "warning" and e.get("event") == "pin_incorrect" for e in entries)
    assert all("8642" not in line and "1357" not in line for line in out)
