#!/usr/bin/env sh
# Waits for PostgreSQL, applies migrations, collects static files, then starts the given command.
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

python manage.py migrate --noinput
python manage.py collectstatic --noinput
exec "$@"
