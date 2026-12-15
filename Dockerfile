# ---- ATM Simulator container image ----
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000 \
    DATABASE_PATH=/app/data/atm.db

WORKDIR /app

# Install dependencies first so this layer is cached when only the code changes.
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY app/ app/
COPY static/ static/
COPY wsgi.py .

# Run as an unprivileged user; data/ holds SQLite, /var/log/atm holds the log file Alloy ships to Loki.
RUN useradd --create-home --uid 10001 atm \
    && mkdir -p /app/data /var/log/atm \
    && chown -R atm:atm /app/data /var/log/atm
USER atm

ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}

EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD python -c "import os,urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\",\"8000\")}/health', timeout=2)"

# One worker keeps Prometheus counters in a single process; threads handle concurrency.
CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:${PORT} --workers 1 --threads 8 wsgi:app"]
