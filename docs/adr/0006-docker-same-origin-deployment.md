# ADR-0006: Docker Compose, same-origin deployment

Status: accepted; hosting details open (Q3)

## Decision
- Delivery as a Docker Compose stack: `db` (PostgreSQL), `backend` (Gunicorn, migrations on start), `web` (nginx or Caddy:
  serves the built SPA and proxies `/api`, `/_allauth`, `/accounts` to Django). Later: `oxigraph` service.
- Everything is same-origin in production and in dev (Vite proxy must cover `/api`, `/_allauth`, `/accounts`).
  CORS stays configured but is not needed in production.
- Target: a Debian server of the employer; fetching a dockerized repo is the expected install path.
  `.env.example` documents all settings; a `make backup` target runs `pg_dump`.
- Production behind the employer's reverse proxy must work (`SECURE_PROXY_SSL_HEADER` is already set).
