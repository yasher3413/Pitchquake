# Pitchquake: one image serving the API and the built web app on :8080.
# Build from the repo root:  docker build -t pitchquake -f deploy/Dockerfile .

# 1. Rust: the simulator as a Python extension wheel, plus the pqsim CLI fallback.
FROM rust:1-slim-bookworm AS sim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip python3-venv \
    && rm -rf /var/lib/apt/lists/*
RUN python3 -m venv /opt/maturin && /opt/maturin/bin/pip install --no-cache-dir "maturin>=1.7,<2"
WORKDIR /src
COPY sim ./sim
RUN cd sim && cargo build --release -p pitchquake-core --bin pqsim \
    && /opt/maturin/bin/maturin build --release -m py/Cargo.toml --compatibility linux -o /wheels

# 2. Node: the web app.
FROM node:22-slim AS web
RUN corepack enable
WORKDIR /src/web
COPY web/package.json web/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY web ./
RUN pnpm build

# 3. Runtime.
FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    PQ_SIM_THREADS=2 PQ_CACHE_DIR=/app/.cache PQ_WEB_DIST=/app/web/dist \
    PQ_DATA_DIR=/app/data PQ_CONFIG_DIR=/app/config
WORKDIR /app
COPY --from=sim /wheels /wheels
COPY --from=sim /src/sim/target/release/pqsim /usr/local/bin/pqsim
COPY api ./api
RUN pip install --no-cache-dir /wheels/*.whl ./api && rm -rf /wheels
COPY config ./config
COPY data ./data
COPY --from=web /src/web/dist ./web/dist
RUN useradd --create-home pq && mkdir -p /app/.cache && chown -R pq /app/.cache
USER pq
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/api/health', timeout=4)"
CMD ["uvicorn", "pitchquake.app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8080", "--proxy-headers"]
