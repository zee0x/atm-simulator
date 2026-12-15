# Architecture

```mermaid
flowchart LR
    dev([Developer]) -- git push --> gh[(GitHub repository)]
    gh -- triggers --> b

    subgraph CI["GitHub Actions (.github/workflows/ci-cd.yml)"]
        direction TB
        b[1 Build] --> t[2 Test - pytest] --> p[3 Package - docker build] --> o[4 Observability check] --> d[5 Deploy]
    end
    p -- push image --> ghcr[(GitHub Container Registry)]
    d -- deploy hook --> render[Render: public ATM app]
    o -. "docker compose up + traffic" .-> app

    subgraph Compose["docker compose (local laptop / CI)"]
        direction TB
        user([Browser / traffic script]) -- HTTP --> app[ATM app - Flask + SQLite]
        app -- "/metrics pulled every 5 s" --> prom[Prometheus + alert rules]
        app -- "JSON log file, shared volume" --> alloy[Grafana Alloy]
        alloy -- push --> loki[Loki]
        prom -- PromQL --> grafana[Grafana dashboard]
        loki -- LogQL --> grafana
    end
```

| Flow | From → To | How |
|---|---|---|
| Code | Developer → GitHub → GitHub Actions | `git push` starts the pipeline: build → test → package → observability check → deploy |
| Image | GitHub Actions → GHCR | `docker push ghcr.io/<owner>/atm-simulator:<sha>` and `:latest` |
| Deployment | GitHub Actions → Render | `curl` on the Render deploy hook (secret), then the pipeline polls `/health` until the new commit is live |
| Metrics | App → Prometheus → Grafana | Prometheus scrapes `app:8000/metrics` every 5 s; Grafana queries Prometheus with PromQL |
| Logs | App → Alloy → Loki → Grafana | App writes one JSON object per line to `/var/log/atm/app.log`; Alloy tails it, turns `level` into a label and pushes to Loki; Grafana queries with LogQL |
| Alerts | Prometheus | `alerts.yml` rules (app down, 5xx errors, many wrong PINs, slow responses), shown at `:9090/alerts` and in a Grafana table |
