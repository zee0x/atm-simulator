# ATM Simulator

[![CI/CD](https://github.com/zee0x/atm-simulator/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/zee0x/atm-simulator/actions/workflows/ci-cd.yml)

A small web app that works like an ATM in Türkiye: insert a demo card, enter the PIN, check the balance, withdraw
Turkish lira (₺) in 50, 100 and 200 TL notes and see the transaction history. Backend: Python (Flask + SQLite). Frontend: HTML, CSS and JavaScript.

The project is packaged with Docker, built and deployed by a GitHub Actions pipeline, and monitored with
Prometheus, Grafana and Loki.

**Live demo:** https://atm-simulator-rr8w.onrender.com (free Render instance: the first visit after a quiet period can take about a minute to wake up, and demo data resets on each deploy)

![ATM in Turkish: notes in a fan and the printed receipt](docs/screenshots/14-tr-take-cash.png)

## Tools

| Phase | Tool |
|---|---|
| Packaging | Docker, Docker Compose |
| CI/CD | GitHub Actions (build → test → package → push image to GHCR → deploy) |
| Monitoring | Prometheus + Grafana (dashboard and alert rules) |
| Logging | Grafana Loki + Grafana Alloy |

## Run the system

Requires Docker Desktop.

```bash
git clone https://github.com/zee0x/atm-simulator.git
cd atm-simulator
cp .env.example .env            # set STUDENT_NAME, STUDENT_ID and GRAFANA_ADMIN_PASSWORD
docker compose up -d --build
```

Generate some traffic (normal requests and errors) so the dashboards have data:

```bash
python scripts/generate_traffic.py http://localhost:8000 40
```

| Service | URL | Login |
|---|---|---|
| ATM app | http://localhost:8000 | – |
| Grafana dashboard | http://localhost:3000/d/atm-simulator | `admin` / password from `.env` |
| Prometheus | http://localhost:9090/targets, http://localhost:9090/alerts | – |
| Alloy | http://localhost:12345 | – |

Logs in Grafana: **Explore → Loki**, then for example:

```
{service="atm-simulator", level="error"}
{service="atm-simulator"} |= "not_multiple_of_50"
```

The dashboard also has a **Log level** filter and a **Search logs** box.

Stop everything with `docker compose down`.

## Run the tests

```bash
pip install -r requirements-dev.txt
pytest -v
```

## Demo card and rules

- Demo PIN: **1234** (shown on the page). You can also set your own 4-digit PIN before inserting the card.
- Each browser gets its own demo account, so visitors don't affect each other.
- 3 wrong PIN attempts eject the card.
- Withdrawal: minimum **50 TL**, maximum **500 TL**, in **multiples of 50 TL** (the dispenser holds 50, 100 and 200 TL notes), and not more than the balance.
- Quick amounts: 50, 100, 200, 300 and 500 TL, or type another amount.
- Notes: choose **Large notes** (largest first, e.g. 350 TL = 200 + 100 + 50) or **Mixed notes** (more 50s and 100s). The breakdown is shown on screen, on the receipt and in the history.
- The session ends after 2 minutes without activity.
- **EN / TR** switch in the top bar: every screen, the keypad (İPTAL / DÜZELT / ONAY) and the receipt switch to Turkish, with Turkish number format (1.350,00 ₺).
- Cash-out: the machine counts the notes, they slide out one by one into a fan while the cash slot glows green, and a receipt is printed line by line (date `dd.mm.yyyy`, transaction number, note breakdown). Click the receipt to save it as a PNG.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/card` | Insert the card (optional `new_pin`), returns a session token |
| POST | `/api/verify-pin` | Check the PIN |
| GET | `/api/account` | Balance and transaction history |
| POST | `/api/withdraw` | Withdraw cash: `{"amount_tl": 350, "notes": "large"}`, returns the note breakdown and a transaction number |
| GET | `/health` | Health check |
| GET | `/metrics` | Prometheus metrics |

Banknote images: the app only uses low-resolution (72 dpi) copies of the 50, 100 and 200 TL notes with "SPECIMEN" printed across them, following the Central Bank of the Republic of Türkiye (TCMB) rules for reproducing banknotes.

More details: [docs/architecture.md](docs/architecture.md) and [docs/configuration.md](docs/configuration.md).
