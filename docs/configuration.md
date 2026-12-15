# Configuration explained

The most important lines of every configuration file, in plain words.

## 1. Packaging — Docker

### `Dockerfile`
| Line | What it does |
|---|---|
| `FROM python:3.13-slim` | Small official Python base image. |
| `COPY requirements.txt .` then `RUN pip install -r requirements.txt` | Dependencies are installed **before** the code is copied, so Docker reuses this cached layer when only the code changes. |
| `COPY app/ static/ wsgi.py` | Only the files needed at runtime go into the image (`.dockerignore` keeps tests, docs, `.git` out). |
| `useradd ... atm` / `USER atm` | The app does not run as root. |
| `mkdir -p /app/data /var/log/atm` | SQLite database folder and the log folder that Alloy reads. |
| `HEALTHCHECK ... /health` | Docker marks the container unhealthy if `/health` stops answering. |
| `CMD gunicorn --workers 1 --threads 8 wsgi:app` | Production WSGI server. One worker keeps all Prometheus counters in one process; threads give concurrency. `${PORT}` lets Render choose the port. |

### `docker-compose.yml`
| Line | What it does |
|---|---|
| `app: build: .` | Builds the image from the Dockerfile and publishes port 8000. |
| `LOG_FILE: /var/log/atm/app.log` + volume `atm-logs` | The app writes its JSON logs to a file on a shared volume; the `alloy` service mounts the same volume **read-only**. |
| `ALLOW_FAULT_INJECTION: "true"` | Only in compose: lets the traffic script create slow requests and HTTP 500 errors on purpose. |
| `STUDENT_NAME`, `STUDENT_ID` | Read from `.env`; shown in the app footer, in every log line and in the Grafana "Owner" panel. |
| `prometheus`, `loki`, `alloy`, `grafana` | Pinned image versions; each mounts its own config file from `monitoring/` read-only. |
| `volumes:` | Named volumes keep the database, metrics, logs and Grafana state between restarts. |

## 2. Deployment (CI/CD) — GitHub Actions, `.github/workflows/ci-cd.yml`
| Line | What it does |
|---|---|
| `on: push (main), pull_request, workflow_dispatch` | Runs on every push/PR and can be started by hand. |
| Job `build` | Installs dependencies, compiles all Python files and creates the app once (catches import/syntax errors). |
| Job `test` (`needs: build`) | Runs `pytest -v` (35 tests) and uploads the JUnit report as an artifact. |
| Job `package` (`needs: test`) | `docker/build-push-action` builds the image with the commit SHA as `APP_VERSION`, starts it and checks `/health` and `/metrics`; on `main` it pushes `ghcr.io/<owner>/atm-simulator:latest` and `:<sha>` using the built-in `GITHUB_TOKEN` (`permissions: packages: write`). |
| Job `observability` | Starts the whole `docker compose` stack, runs `scripts/generate_traffic.py`, then asks Prometheus (`up{job="atm-simulator"}`), Loki (warning and error logs) and Grafana (data sources + dashboard) through their HTTP APIs. The job fails if any tool did not receive data. |
| Job `deploy` (`if: push to main`) | Calls the Render deploy hook stored in the secret `RENDER_DEPLOY_HOOK_URL`, then polls `LIVE_URL/health` until the new commit SHA is reported. No secret is written in the repository. |

## 3. Monitoring — Prometheus + Grafana

### App side (`app/observability.py`)
`prometheus_client` exposes `/metrics`: `atm_http_requests_total{method,endpoint,status}` (request count),
`atm_http_request_duration_seconds` (histogram → response time), plus business metrics
(`atm_withdrawals_total{notes}`, `atm_withdrawn_tl_total`, `atm_notes_dispensed_total{denomination_tl}`, `atm_pin_attempts_total{result}`,
`atm_cards_ejected_total{reason}`, `atm_rule_violations_total{rule}`, `atm_active_sessions`, `atm_app_info`).

### `monitoring/prometheus/prometheus.yml`
| Line | What it does |
|---|---|
| `scrape_interval: 5s` | Prometheus pulls metrics every 5 seconds. |
| `rule_files: [/etc/prometheus/alerts.yml]` | Loads the alert rules. |
| `job_name: atm-simulator` / `targets: ["app:8000"]` / `metrics_path: /metrics` | Scrape the app container by its compose service name. |

### `monitoring/prometheus/alerts.yml`
`AtmAppDown` (`up == 0` for 30 s), `AtmServerErrors` (any 5xx rate), `AtmManyPinFailures` (> 10 wrong PINs in 5 min),
`AtmSlowResponses` (p95 > 1 s for 1 min). Visible at <http://localhost:9090/alerts> and in the dashboard table.

### Grafana provisioning
| File | What it does |
|---|---|
| `provisioning/datasources/datasources.yml` | Creates the Prometheus (`uid: prometheus`, default) and Loki (`uid: loki`) data sources automatically. |
| `provisioning/dashboards/dashboards.yml` | Loads every JSON file in `/var/lib/grafana/dashboards` into the "ATM Simulator" folder. |
| `dashboards/atm-simulator.json` | 15 panels. Key queries: request rate `sum by (endpoint)(rate(atm_http_requests_total[1m]))`; response time `histogram_quantile(0.95, sum by (le, endpoint)(rate(atm_http_request_duration_seconds_bucket[2m])))`; status codes; PIN failures; rule violations (including `not_multiple_of_50`); banknotes dispensed by denomination; firing alerts; and Loki panels. |

## 4. Logging (bonus tool) — Grafana Loki + Grafana Alloy

### App side
Every log line is one JSON object: `timestamp`, `level` (`info` / `warning` / `error`), `service`, `message`, `event`,
`student`, and safe context (account id, last 4 card digits, amount). PINs and full card numbers are never logged.
Wrong PIN, card ejected after 3 failures and business-rule violations are `warning`; successful withdrawals are `info`;
unhandled exceptions are `error` with the stack trace.

### `monitoring/alloy/config.alloy`
| Block | What it does |
|---|---|
| `local.file_match "atm_logs"` | Finds `/var/log/atm/*.log` and adds the labels `service="atm-simulator"`, `job="atm"`. |
| `loki.source.file` | Tails the file and forwards new lines. |
| `loki.process` → `stage.json` | Parses each JSON line and extracts `level`, `event`, `timestamp`. |
| `stage.labels { level }` | Makes `level` a Loki label → fast filter by log level. |
| `stage.timestamp` | Uses the app's own timestamp instead of the read time. |
| `loki.write` | Pushes to `http://loki:3100/loki/api/v1/push`. |

### `monitoring/loki/loki-config.yml`
Single-process Loki (`auth_enabled: false`, `replication_factor: 1`, in-memory ring) storing chunks and the TSDB index on the local
filesystem (`schema: v13`), with 7-day retention handled by the compactor.

### Search and filter by level
In Grafana → Explore → Loki, or the dashboard's logs panel (variables **Log level** and **Search logs**):
```logql
{service="atm-simulator", level="error"}                       # filter by level
{service="atm-simulator"} |= "not_multiple_of_50"              # text search
{service="atm-simulator", level="warning"} | json | event="card_ejected"
sum by (level) (count_over_time({service="atm-simulator"}[5m])) # log volume by level
```

## Why these tools

- **Docker vs. Podman (packaging):** Docker is the default on GitHub runners and Render, Docker Desktop runs on Windows, and Docker Compose starts all five services with one command. Podman would work too, but its Windows setup and compose support need more effort for no benefit here.
- **GitHub Actions vs. Jenkins (CI/CD):** The code is already on GitHub, the YAML lives in the repository and runners are free for public repos. Jenkins needs its own always-on server, plugins and credentials management, which is extra work for a one-person project.
- **Prometheus + Grafana (monitoring):** Prometheus' pull model only needs a `/metrics` endpoint and its histograms give response-time percentiles directly; Grafana dashboards and data sources can be provisioned from files so the setup is reproducible. It is the de-facto open-source standard.
- **Loki + Alloy vs. ELK / Graylog (logging, bonus):** Loki indexes only labels (service, level), so it runs in a few hundred MB of RAM instead of the several GB Elasticsearch or Graylog (with MongoDB + OpenSearch) need, and the logs appear in the same Grafana as the metrics. Alloy is Grafana's current agent (Promtail reached end-of-life), and it can parse our JSON logs and promote `level` to a label.
- **Render (hosting the public demo):** Free tier builds the same Dockerfile and offers a deploy hook the pipeline can call; nothing to install.
