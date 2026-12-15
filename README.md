# ATM Simulator — Package, Deploy and Observe

[![CI/CD](https://github.com/zee0x/atm-simulator/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/zee0x/atm-simulator/actions/workflows/ci-cd.yml)

A realistic ATM machine in the browser (insert the card, enter the PIN, check the balance, withdraw cash, see the history),
built as the ESOF401 *Software Deployment and Maintenance* final assignment. The app is small; the focus is on
**packaging (Docker), automatic deployment (GitHub Actions → GHCR → Render) and observability
(Prometheus + Grafana, plus Grafana Loki for logs as the bonus tool).**

**Live demo:** LIVE_URL_PLACEHOLDER

![ATM walkthrough](docs/screenshots/atm-demo.gif)

## Contents
- [Demo card and PIN](#demo-card-and-pin)
- [Business rules](#business-rules)
- [API](#api)
- [Run locally](#run-locally)
- [Run the tests](#run-the-tests)
- [CI/CD pipeline](#cicd-pipeline)
- [Observability](#observability)
- [Tools chosen and why](#tools-chosen-and-why)
- [Project structure](#project-structure)

## Demo card and PIN

| | |
|---|---|
| Card | Demo Bank •••• 7421 (shown next to the machine — click it to insert it) |
| PIN | **1234** — printed on the yellow sticky note on the card and in the yellow *Demo info* bar at the top |
| Starting balance | $1,200 with 5 seeded transactions |

**Set your own PIN:** before inserting the card, type any 4 digits in *Set your own PIN* in the demo bar and press **Save**.
The bar and the sticky note then show your new PIN, and it is sent to the server when you insert the card.

**Every visitor has their own account.** The server gives each browser a random, HTTP-only cookie and creates a separate demo
account (own PIN, balance and history) for it, so one visitor's PIN change or withdrawals never affect anyone else.
Clearing the browser's cookies gives you a fresh account.

| Screen | |
|---|---|
| ![Welcome](docs/screenshots/01-welcome.png) | ![PIN](docs/screenshots/03-wrong-pin.png) |
| ![Menu](docs/screenshots/04-menu.png) | ![Withdraw](docs/screenshots/06-withdraw.png) |
| ![Take cash](docs/screenshots/08-take-cash.png) | ![History](docs/screenshots/10-history.png) |

## Business rules
All rules are enforced by the **server**; the browser checks the same rules first only for instant feedback.

| Rule | Behaviour |
|---|---|
| PIN | Exactly 4 digits, stored as a salted PBKDF2-SHA256 hash (never in plain text, never logged). |
| PIN attempts | Max **3 per card insertion**, counted on the server. Wrong PIN → *"Incorrect PIN — 2 attempts remaining"*. 3rd wrong PIN → *"PIN limit reached — incorrect PIN entered 3 times. Card ejected."* and the session is closed. Applies to the default or your own PIN. |
| Withdrawal | **Minimum $20 — Maximum $500 per withdrawal**, whole dollars, not more than the balance (*"Insufficient funds. Your balance is $X."*). |
| Saved transactions | Every successful withdrawal is stored in SQLite and appears first in *Transaction History*. |
| Session timeout | **2 minutes** of inactivity. Countdown on the screen, *"Are you still there?"* + Continue in the last 30 s, then *"Your session has ended"* and the card is ejected. The server expires the session after the same time. |

Keyboard: digits, <kbd>Enter</kbd>, <kbd>Backspace</kbd> (delete one digit), <kbd>Delete</kbd> (clear), <kbd>Esc</kbd> (cancel / eject card). Sounds can be muted with the 🔊 button.

## API
Four API endpoints (the assignment asks for 2–4) plus the infrastructure endpoints.

| Method | Path | Body / headers | Purpose |
|---|---|---|---|
| POST | `/api/card` | `{"new_pin": "5678"}` (optional) | Insert the card: creates this visitor's account if needed, optionally sets a new PIN, returns `session_token`. |
| POST | `/api/verify-pin` | `{"pin": "1234"}`, header `X-Session-Token` | Check the PIN (max 3 attempts). |
| GET | `/api/account` | header `X-Session-Token` | Balance + transaction history (newest first). |
| POST | `/api/withdraw` | `{"amount": 100}`, header `X-Session-Token` | Withdraw cash (rules above). |
| GET | `/health` | | `{"status": "ok", "database": "ok", "version": "...", ...}` |
| GET | `/metrics` | | Prometheus metrics. |

```bash
curl -c jar -X POST localhost:8000/api/card -H 'Content-Type: application/json' -d '{}'
# -> {"session_token": "...", "card_last4": "7421", "timeout_seconds": 120, ...}
curl -b jar -X POST localhost:8000/api/verify-pin -H "X-Session-Token: <token>" -H 'Content-Type: application/json' -d '{"pin":"1234"}'
curl -b jar -X POST localhost:8000/api/withdraw   -H "X-Session-Token: <token>" -H 'Content-Type: application/json' -d '{"amount":100}'
```

## Run locally

### Option A — the whole system with Docker (app + Prometheus + Grafana + Loki + Alloy)
Requires [Docker Desktop](https://www.docker.com/products/docker-desktop/).
```bash
git clone https://github.com/zee0x/atm-simulator.git
cd atm-simulator
cp .env.example .env          # put your name / student ID and a Grafana password in .env
docker compose up -d --build
python scripts/generate_traffic.py http://localhost:8000 30   # optional: normal traffic + errors
```

| Service | URL | Login |
|---|---|---|
| ATM app | <http://localhost:8000> | — |
| Grafana dashboard | <http://localhost:3000/d/atm-simulator> | `admin` / `GRAFANA_ADMIN_PASSWORD` from `.env` |
| Prometheus (targets, alerts) | <http://localhost:9090/targets>, <http://localhost:9090/alerts> | — |
| Loki (API, used by Grafana) | <http://localhost:3100/ready> | — |
| Alloy (pipeline UI) | <http://localhost:12345> | — |

Stop with `docker compose down` (add `-v` to delete the data volumes).

### Option B — only the app, with Python 3.12+
```bash
python -m venv .venv
.venv\Scripts\activate            # Windows  (Linux/macOS: source .venv/bin/activate)
pip install -r requirements-dev.txt
python wsgi.py                    # http://127.0.0.1:8000
```

Environment variables: `PORT` (8000), `DATABASE_PATH` (`data/atm.db`), `SESSION_TIMEOUT_SECONDS` (120), `LOG_FILE` (unset = stdout only),
`STUDENT_NAME`, `STUDENT_ID`, `ALLOW_FAULT_INJECTION` (`false`; `true` only for the traffic generator).

## Run the tests
```bash
pytest -v
```
19 tests cover: health and metrics, correct / wrong PIN, the 3-attempt limit, PIN stored hashed, $20 minimum, $500 maximum,
insufficient funds, invalid amounts, withdrawal saved in history, seeded history order, session expiry, custom PIN
(and its format), the 3-attempt limit with a custom PIN, visitor isolation, and JSON logs that never contain the PIN.

`scripts/ui_walkthrough.py` drives the real UI in Chromium with Playwright (both desktop and phone sizes) and saves the screenshots in `docs/screenshots/`.

## CI/CD pipeline
`.github/workflows/ci-cd.yml` runs on every push and pull request:

```
1. Build ─► 2. Test ─► 3. Package ─► 4. Observability check ─► 5. Deploy
 compile     pytest      docker build    docker compose up +       Render deploy hook
 + import    (JUnit      + smoke test    traffic; asserts data     + wait for /health
             artifact)   + push to GHCR  in Prometheus, Loki,      to report the new
                         (main only)     Grafana                   commit (main only)
```

- Image: `ghcr.io/zee0x/atm-simulator:latest` and `:<commit-sha>`.
- Secrets (never committed): `RENDER_DEPLOY_HOOK_URL` (repository secret). Variable: `LIVE_URL`.

## Observability
- **Metrics:** `/metrics` → Prometheus (every 5 s) → Grafana dashboard *ATM Simulator — Metrics & Logs*: request rate per endpoint, p50/p95 response time, status codes, withdrawals and cash, wrong PINs and ejected cards, rule violations, active sessions, owner (student) panel and firing alerts.
- **Alerts:** `monitoring/prometheus/alerts.yml` — app down, 5xx errors, many wrong PINs, slow responses.
- **Logs:** one JSON object per line (`info` / `warning` / `error`) → Grafana Alloy → Loki → Grafana. Filter by level with the dashboard's *Log level* variable or in Explore, e.g. `{service="atm-simulator", level="error"}`; search with `{service="atm-simulator"} |= "Insufficient"`.
- On the public Render deployment the same JSON logs are visible in Render's *Logs* tab and `/metrics` is public.

Details of every configuration line: [docs/configuration.md](docs/configuration.md). Architecture diagram: [docs/architecture.md](docs/architecture.md).

![Architecture](docs/architecture.png)

## Tools chosen and why
| Phase | Tool | Why (vs. the alternative) |
|---|---|---|
| Packaging | Docker + Docker Compose | Standard on GitHub runners and Render; one `docker compose up` starts all five services. Podman would need more setup on Windows. |
| Deployment (CI/CD) | GitHub Actions (+ GHCR, Render) | Code already on GitHub, free runners for public repos, no server to maintain (Jenkins needs its own always-on server and plugins). |
| Monitoring | Prometheus + Grafana | Pull model needs only `/metrics`; histograms give response-time percentiles; dashboards and data sources provisioned from files. |
| Logging (bonus) | Grafana Loki + Grafana Alloy | Indexes only labels, so it is far lighter than ELK or Graylog, and logs sit next to metrics in the same Grafana. |

## Project structure
```
app/                 Flask app (main.py), SQLite storage (db.py), JSON logs + metrics (observability.py)
static/              ATM UI: index.html, style.css, app.js (plain HTML/CSS/JS)
tests/               pytest suite
scripts/             generate_traffic.py, ui_walkthrough.py
monitoring/          prometheus/, grafana/, loki/, alloy/ configuration
.github/workflows/   ci-cd.yml
Dockerfile, docker-compose.yml, .env.example
docs/                architecture, configuration notes, screenshots
```

---
ESOF401 Final Assignment · STUDENT_PLACEHOLDER
