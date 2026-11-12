#!/usr/bin/env sh
# Root .env for the Docker stack (make up): created from .env.example if missing; a placeholder SECRET_KEY is replaced by a
# generated one, because the backend refuses placeholders whenever DEBUG is off (WP-081, audit S-4).
set -eu
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
    cp .env.example .env
    echo "==> Created .env from .env.example."
fi

if grep -Eq '^SECRET_KEY=(change-me|changeme|secret)?$' .env; then
    key=$(python3 -c "import secrets; print(secrets.token_urlsafe(50))")
    # token_urlsafe uses only [A-Za-z0-9_-], so it is safe inside the sed replacement.
    sed -i.bak "s|^SECRET_KEY=.*|SECRET_KEY=$key|" .env && rm -f .env.bak
    echo "==> Wrote a generated SECRET_KEY into .env."
fi
