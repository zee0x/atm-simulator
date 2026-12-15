"""SQLite storage for the ATM simulator: accounts, transactions and card sessions."""
import hashlib
import hmac
import os
import secrets
import sqlite3

SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    visitor_id    TEXT UNIQUE NOT NULL,
    card_last4    TEXT NOT NULL,
    pin_hash      TEXT NOT NULL,
    balance_cents INTEGER NOT NULL,
    created_at    REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS transactions (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id          INTEGER NOT NULL REFERENCES accounts(id),
    type                TEXT NOT NULL,
    amount_cents        INTEGER NOT NULL,
    balance_after_cents INTEGER NOT NULL,
    created_at          REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token         TEXT PRIMARY KEY,
    account_id    INTEGER NOT NULL REFERENCES accounts(id),
    attempts      INTEGER NOT NULL DEFAULT 0,
    authenticated INTEGER NOT NULL DEFAULT 0,
    active        INTEGER NOT NULL DEFAULT 1,
    last_activity REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tx_account ON transactions(account_id, created_at);
"""

DEMO_PIN = "1234"
DEMO_CARD_LAST4 = "7421"
DAY = 86400
# Seeded history for every new demo account: (days ago, type, signed amount in dollars).
SEED_HISTORY = [
    (9, "Deposit", 1000),
    (7, "Withdrawal", -60),
    (5, "Deposit", 500),
    (3, "Withdrawal", -200),
    (1, "Withdrawal", -40),
]


def hash_pin(pin: str) -> str:
    """Salted PBKDF2-SHA256 hash; the PIN itself is never stored."""
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode(), salt, 100_000)
    return f"{salt.hex()}${digest.hex()}"


def check_pin(pin: str, stored: str) -> bool:
    salt_hex, digest_hex = stored.split("$")
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode(), bytes.fromhex(salt_hex), 100_000)
    return hmac.compare_digest(digest.hex(), digest_hex)


def connect(path: str) -> sqlite3.Connection:
    conn = sqlite3.connect(path, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(path: str) -> None:
    folder = os.path.dirname(path)
    if folder:
        os.makedirs(folder, exist_ok=True)
    with connect(path) as conn:
        conn.executescript(SCHEMA)


def get_or_create_account(conn, visitor_id: str, now: float) -> sqlite3.Row:
    """Each visitor (browser) gets its own demo account with a seeded history."""
    row = conn.execute("SELECT * FROM accounts WHERE visitor_id = ?", (visitor_id,)).fetchone()
    if row:
        return row
    balance = 0
    cur = conn.execute(
        "INSERT INTO accounts (visitor_id, card_last4, pin_hash, balance_cents, created_at) "
        "VALUES (?, ?, ?, 0, ?)",
        (visitor_id, DEMO_CARD_LAST4, hash_pin(DEMO_PIN), now),
    )
    account_id = cur.lastrowid
    for days_ago, kind, dollars in SEED_HISTORY:
        balance += dollars * 100
        conn.execute(
            "INSERT INTO transactions (account_id, type, amount_cents, balance_after_cents, created_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (account_id, kind, abs(dollars) * 100, balance, now - days_ago * DAY),
        )
    conn.execute("UPDATE accounts SET balance_cents = ? WHERE id = ?", (balance, account_id))
    return conn.execute("SELECT * FROM accounts WHERE id = ?", (account_id,)).fetchone()


def new_session(conn, account_id: int, now: float) -> str:
    # Inserting a card ends any earlier session of the same account.
    conn.execute("UPDATE sessions SET active = 0 WHERE account_id = ?", (account_id,))
    token = secrets.token_urlsafe(32)
    conn.execute(
        "INSERT INTO sessions (token, account_id, last_activity) VALUES (?, ?, ?)",
        (token, account_id, now),
    )
    return token


def history(conn, account_id: int, limit: int = 20) -> list:
    rows = conn.execute(
        "SELECT type, amount_cents, balance_after_cents, created_at FROM transactions "
        "WHERE account_id = ? ORDER BY created_at DESC, id DESC LIMIT ?",
        (account_id, limit),
    ).fetchall()
    return [
        {
            "type": r["type"],
            "amount": r["amount_cents"] / 100,
            "balance_after": r["balance_after_cents"] / 100,
            "timestamp": r["created_at"],
        }
        for r in rows
    ]
