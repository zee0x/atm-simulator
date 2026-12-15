"""Generate realistic traffic (normal use + mistakes + a few failures) against the ATM simulator.

Usage:  python scripts/generate_traffic.py [base_url] [visitors]
        python scripts/generate_traffic.py http://localhost:8000 30

Only the standard library is used. Slow requests and HTTP 500 errors are produced with the
X-Simulate-Fault header, which the app honours only when ALLOW_FAULT_INJECTION=true
(set in docker-compose.yml, never on the public deployment).
"""
import http.cookiejar
import json
import random
import sys
import urllib.error
import urllib.request
from collections import Counter

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000").rstrip("/")
VISITORS = int(sys.argv[2]) if len(sys.argv) > 2 else 25
stats = Counter()


class Visitor:
    """One browser: its own cookie jar, so it gets its own demo account."""

    def __init__(self):
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.token = None

    def call(self, method, path, body=None, fault=None):
        headers = {"Content-Type": "application/json"}
        if self.token:
            headers["X-Session-Token"] = self.token
        if fault:
            headers["X-Simulate-Fault"] = fault
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
        try:
            with self.opener.open(req, timeout=10) as res:
                status, payload = res.status, json.loads(res.read() or b"{}")
        except urllib.error.HTTPError as err:
            status, payload = err.code, json.loads(err.read() or b"{}")
        stats[f"{method} {path} -> {status}"] += 1
        return status, payload

    def insert_card(self, new_pin=None):
        status, payload = self.call("POST", "/api/card", {"new_pin": new_pin} if new_pin else {})
        self.token = payload.get("session_token")
        return status


def session(v: Visitor):
    pin = "1234"
    if random.random() < 0.2:  # some visitors choose their own PIN
        pin = f"{random.randint(0, 9999):04d}"
        v.insert_card(new_pin=pin)
    else:
        v.insert_card()

    if random.random() < 0.15:  # forgets the PIN: 3 wrong attempts -> card ejected
        for wrong in ("0000", "1111", "2222"):
            if wrong != pin:
                v.call("POST", "/api/verify-pin", {"pin": wrong})
        return
    if random.random() < 0.35:  # one typo first
        v.call("POST", "/api/verify-pin", {"pin": "9999" if pin != "9999" else "8888"})
    v.call("POST", "/api/verify-pin", {"pin": pin})

    v.call("GET", "/api/account")
    for _ in range(random.randint(1, 3)):
        # valid TL amounts plus rule violations: below 50, above 500, not a multiple of 50, not a number
        amount = random.choice([50, 100, 150, 200, 300, 350, 500, 20, 120, 275, 750, 5000, "abc"])
        v.call("POST", "/api/withdraw", {"amount_tl": amount, "notes": random.choice(["large", "mixed"])})
    v.call("GET", "/api/account")


def main():
    status, health = Visitor().call("GET", "/health")
    print(f"Target {BASE} health: {status} {health}")
    for i in range(VISITORS):
        session(Visitor())
        if i % 8 == 3:  # a slow request (shows up in the latency panel and traces)
            v = Visitor()
            v.insert_card()
            v.call("GET", "/api/account", fault="slow")
        if i % 10 == 5:  # a simulated server failure -> HTTP 500 + error log
            v = Visitor()
            v.insert_card()
            v.call("POST", "/api/withdraw", {"amount_tl": 100}, fault="error")
    Visitor().call("GET", "/api/account")  # no card inserted -> 401
    print("\nRequests sent:")
    for key, count in sorted(stats.items()):
        print(f"  {count:4d}  {key}")


if __name__ == "__main__":
    main()
