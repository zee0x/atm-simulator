# Architecture

```mermaid
flowchart TB
    subgraph CI["Delivery: GitHub Actions pipeline (.github/workflows/ci-cd.yml)"]
        direction LR
        dev([Developer]) -- git push --> gh[(GitHub repo)] -- triggers --> b[1 Build] --> t[2 Test<br/>pytest] --> p[3 Package<br/>docker build] --> o[4 Observability<br/>check] --> d[5 Deploy] -- deploy hook --> render[Render<br/>live app]
        p -- push image --> ghcr[(GHCR)]
    end
    subgraph RT["Runtime: docker compose (laptop and CI)"]
        direction LR
        user([Browser /<br/>traffic script]) -- HTTP --> app[ATM app<br/>Flask + SQLite]
        app -- "/metrics<br/>pull every 5 s" --> prom[Prometheus<br/>+ alert rules]
        app -- "JSON log file<br/>shared volume" --> alloy[Grafana<br/>Alloy]
        alloy -- push --> loki[Loki]
        prom -- PromQL --> grafana[Grafana<br/>dashboard]
        loki -- LogQL --> grafana
    end
    CI -. "step 4 starts the stack" .-> RT
```

| Flow | From → To | How |
|---|---|---|
| Code | Developer → GitHub → GitHub Actions | `git push` starts the pipeline: build → test → package → observability check → deploy |
| Image | GitHub Actions → GHCR | `docker push ghcr.io/<owner>/atm-simulator:<sha>` and `:latest` |
| Deployment | GitHub Actions → Render | `curl` on the Render deploy hook (secret), then the pipeline polls `/health` until the new commit is live |
| Metrics | App → Prometheus → Grafana | Prometheus scrapes `app:8000/metrics` every 5 s; Grafana queries Prometheus with PromQL |
| Logs | App → Alloy → Loki → Grafana | App writes one JSON object per line to `/var/log/atm/app.log`; Alloy tails it, turns `level` into a label and pushes to Loki; Grafana queries with LogQL |
| Alerts | Prometheus | `alerts.yml` rules (app down, 5xx errors, many wrong PINs, slow responses), shown at `:9090/alerts` and in a Grafana table |
