#!/usr/bin/env sh
# Waits for PostgreSQL, runs Django's deploy checks, applies migrations, creates the cache table, collects static files, then starts the given command.
set -eu

attempt=0
db_ready() {
    python -c "import django; django.setup(); from django.db import connection; connection.ensure_connection()"
}

until db_ready 2>/dev/null; do
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 30 ]; then
        echo "Database not reachable after $attempt attempts:" >&2
        db_ready
        exit 1
    fi
    echo "Waiting for database ($attempt)..."
    sleep 2
done

# Deploy checks on every start (WP-081, audit S-4): in production an ERROR stops the start; elsewhere the findings are only logged.
if [ "${ENVIRONMENT:-development}" = "production" ]; then
    python manage.py check --deploy --fail-level ERROR
else
    python manage.py check --deploy --fail-level ERROR \
        || echo "WARNING: deploy check failed (ENVIRONMENT=${ENVIRONMENT:-development}, start continues)." >&2
fi

python manage.py migrate --noinput
# Cache table of the database cache (throttles, report cache; WP-080 D4); idempotent.
python manage.py createcachetable
python manage.py collectstatic --noinput
exec "$@"
