# conserFAIRy backend: Django + Gunicorn, static files via WhiteNoise.
# Build context = the repository root (WP-106), so the seeds can go into the image; Dockerfile.dockerignore keeps the rest out.
FROM python:3.13-slim

COPY --from=ghcr.io/astral-sh/uv:0.11.26 /uv /bin/uv

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    DJANGO_SETTINGS_MODULE=djangoproject.settings \
    FIXTURES_DIR=/fixtures \
    PATH="/opt/venv/bin:$PATH"

WORKDIR /app

# Dependencies first (cached layer), then the code.
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY backend/ .
# Seeds and the invented example for `manage.py seed_demo` (Q3: production loads them too); read-only for the app user.
COPY fixtures/seeds /fixtures/seeds
COPY fixtures/examples /fixtures/examples
RUN useradd --system --uid 10001 --home-dir /app app \
    && mkdir -p /app/staticfiles \
    && chown -R app:app /app/staticfiles \
    && chmod +x /app/docker-entrypoint.sh

USER app
# Timeout 60 s: an import of a file at UPLOAD_MAX_BYTES (10 MB) fits (WP-080 D1).
EXPOSE 8000
ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["gunicorn", "djangoproject.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3", "--timeout", "60", "--access-logfile", "-"]
