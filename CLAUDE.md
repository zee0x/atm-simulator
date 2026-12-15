# ATM Simulator — ESOF401 Final Assignment

Source of truth: `docs/requirements.pdf` (instructor's file, git-ignored). If the PDF and this spec
conflict, **the PDF wins**. Deadline: one week from 2026-12-15 → **2026-12-22**.

## Chosen tools (PDF section 2: 3 tools from 3 phases + optional bonus)
| Phase | Tool | Why |
|---|---|---|
| Packaging | Docker (Dockerfile + docker compose) | Recommended starter, runs on Windows via Docker Desktop |
| Deployment (CI/CD) | GitHub Actions (+ push to GHCR, deploy hook to Render) | Free for public repos, no server to host (Jenkins needs one) |
| Monitoring | Prometheus + Grafana (counts as one tool) | `/metrics` scrape + provisioned dashboard + alert rule |
| Logging (bonus 4th tool) | Grafana Loki + Grafana Alloy | Much lighter than ELK/Graylog, viewed in the same Grafana |
| Live hosting | Render free web service (Docker) | Free public URL for the demo |

## Tech constraints (spec)
- Backend: Python only (Flask + SQLite). Frontend: plain HTML/CSS/JS (SVG allowed). No frameworks.
- Config files (Dockerfile, YAML, monitoring config) allowed.
- Code, UI text, README, comments in English. Talk to the user in Arabic.

## API (PDF: 2–4 endpoints + health) — final list
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/card` | Insert card: creates/gets this visitor's demo account (cookie), optionally sets a new 4-digit PIN (`new_pin`), starts a session, returns session token |
| POST | `/api/verify-pin` | Check PIN; max 3 attempts per card session, counted on the server; 3rd failure ends session (card ejected) |
| GET | `/api/account` | Balance + transaction history (newest first) |
| POST | `/api/withdraw` | Withdraw cash with server-side rules |
| GET | `/health` | App status (infrastructure endpoint) |
| GET | `/metrics` | Prometheus metrics (infrastructure endpoint, required by the PDF) |

"Exit / eject card" is client-side + the session simply expires; "Set your own PIN" is sent with `/api/card`.

## Checklist

### PDF §1 — Application
- [x] Small web app with 2–4 API endpoints (4 above)
- [x] `/health` returns status
- [x] Structured JSON logs: info / warning / error (wrong PIN=warning, card ejected after 3 fails=warning, rule violation=warning, successful withdrawal=info, server error=error). Never log PIN or full card number
- [x] Automated tests (pytest) that run in the pipeline
- [x] Public GitHub repo with clear README.md (https://github.com/zee0x/atm-simulator)

### PDF §3 — Tool configuration (all in repo)
- [x] `Dockerfile` for the app
- [x] `docker-compose.yml` starting app + Prometheus + Grafana + Loki + Alloy together
- [x] `.github/workflows/*.yml`: build → test → package (docker image); push to GHCR (plus); deploy
- [x] `/metrics` endpoint; `monitoring/prometheus.yml` scrapes it
- [x] Grafana dashboard (provisioned) with ≥2 panels (request count, response time, …); alert rule (plus)
- [x] Logs shipped to Loki; show a search and a filter by log level
- [x] Generate traffic (normal + errors) — `scripts/generate_traffic.py`; results visible in tools

### PDF §4 — Document & demonstrate (user's report needs these)
- [x] Architecture diagram (code, metrics, logs flow) — `docs/architecture.md` (Mermaid) + image
- [x] Configuration explanation for each tool (key lines) — `docs/configuration.md`
- [x] Why these tools (2–3 sentences per phase vs. alternative)
- [ ] Evidence screenshots with **name or student ID visible** (env vars `STUDENT_NAME`, `STUDENT_ID` shown in app footer, logs, dashboard title) — USER provides name/ID and takes screenshots
- [ ] Problems and lessons learned paragraph
- [ ] AI assistance statement in the report

### PDF §5 — Submit
- [x] Public GitHub repo link: https://github.com/zee0x/atm-simulator
- [ ] Word report `Name_Surname_StudentID_ESOF401_Final.docx`, 10–15 pages, name + ID on cover (NOT in the spec — PDF requires it; draft can be generated, user finalizes)
- [x] No secrets committed (use GitHub secrets / env vars)
- [ ] Before submitting: repo public, `docker compose up` works, pipeline green, report complete

### Spec — ATM app
- [x] Realistic ATM UI: body, screen, side buttons, physical keypad, card slot with blinking light, cash dispenser, receipt slot
- [x] Welcome: demo card beside machine, "Click here to insert your card", pulsing arrow; card slides in and stays visible
- [x] Demo info bar: "Demo card PIN: 1234 — or set your own PIN"; PIN printed on card like a sticky note
- [x] "Set your own PIN" (exactly 4 digits) + Save, before card insert; bar then shows new PIN
- [x] Per-visitor (browser) isolated account: own PIN, balance, history
- [x] PIN entry: masked ●●●●, keypad + keyboard, Clear/Cancel/Enter
- [x] 3 attempts counted on server; "Incorrect PIN — 2 attempts remaining"; 3rd → eject + "PIN limit reached — incorrect PIN entered 3 times. Card ejected." → welcome
- [x] PIN stored hashed
- [x] Menu: Balance Inquiry · Withdraw Cash · Transaction History · Exit
- [x] Withdraw: rules shown first ("Minimum $20 — Maximum $500 per withdrawal"); quick $20/$50/$100/$200/$500 + Other
- [x] Errors: >$500, <$20, > balance ("Insufficient funds. Your balance is $X.") then retry
- [x] Success: saved in DB, cash animation "Please take your cash" → click → "Please take your card" eject → welcome; receipt (optional)
- [x] History: date/time, type, amount, balance after; newest first; seeded
- [x] Session timeout 2 min inactivity: countdown, reset on action, warning in last 30 s ("Are you still there?" + Continue), at 0 "Your session has ended" + eject; expired on server too
- [x] Animations, beeps + mute button, red errors / green success, messages say what happened + what next, keyboard support, focus, contrast, responsive

### Spec — tests (pytest)
- [x] correct/wrong PIN, 3-attempt limit, $20 min, $500 max, insufficient funds, transaction saved, session expiry, custom PIN, visitor isolation

### Spec — process
- [x] `docs/requirements.pdf` in .gitignore
- [x] Commit + push after each phase
- [ ] README: what, screenshots, demo card + PIN (and custom PIN), rules, API, run locally, tests, CI/CD, live link, observability, tools + why
- [ ] Final check of this list, report to user in Arabic
