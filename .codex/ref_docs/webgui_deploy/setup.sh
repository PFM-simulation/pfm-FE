#!/usr/bin/env bash
# One-shot bootstrap for README Option A (Docker + Caddy). Safe to re-run --
# it only creates files that are missing and never overwrites an existing
# users.json / pfm-webgui.env / .env, so it won't clobber a running
# deployment's secrets or accounts.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

for cmd in docker python3; do
    command -v "$cmd" >/dev/null 2>&1 || { echo "error: $cmd not found on PATH" >&2; exit 1; }
done
docker compose version >/dev/null 2>&1 || { echo "error: 'docker compose' plugin not available" >&2; exit 1; }

if [[ ! -f users.json ]]; then
    echo '{}' > users.json
    echo "created users.json (empty whitelist)"
fi

mkdir -p _uploads

if [[ ! -f pfm-webgui.env ]]; then
    cp deploy/pfm-webgui.env.example pfm-webgui.env
    secret=$(python3 -c "import secrets; print(secrets.token_hex(32))")
    sed -i.bak "s/^PFM_WEBGUI_SECRET_KEY=.*/PFM_WEBGUI_SECRET_KEY=${secret}/" pfm-webgui.env
    rm -f pfm-webgui.env.bak
    chmod 600 pfm-webgui.env
    echo "created pfm-webgui.env with a freshly generated secret key"
else
    echo "pfm-webgui.env already exists, leaving it as is"
fi

if [[ ! -f .env ]]; then
    read -rp "Domain for HTTPS (blank = plain-HTTP LAN test, no TLS): " domain
    if [[ -n "${domain}" ]]; then
        echo "DOMAIN=${domain}" > .env
        echo "wrote .env (DOMAIN=${domain}) -- make sure DNS for it points at this host first"
    fi
else
    echo ".env already exists, leaving it as is"
fi

# Plain-HTTP mode (no .env/DOMAIN) needs PFM_WEBGUI_INSECURE_COOKIES=1, or the
# session cookie keeps its Secure flag and browsers silently drop it over
# http:// -- login succeeds but you never leave the login page. Real-domain
# mode (.env present) must NOT have it set, since Caddy terminates real TLS there.
if [[ -f .env ]]; then
    if grep -q '^PFM_WEBGUI_INSECURE_COOKIES=1' pfm-webgui.env 2>/dev/null; then
        echo "warning: .env sets a real DOMAIN but pfm-webgui.env has PFM_WEBGUI_INSECURE_COOKIES=1 -- remove that line before going live" >&2
    fi
elif ! grep -q '^PFM_WEBGUI_INSECURE_COOKIES=1' pfm-webgui.env 2>/dev/null; then
    if grep -q '^# *PFM_WEBGUI_INSECURE_COOKIES=1' pfm-webgui.env 2>/dev/null; then
        sed -i.bak 's/^# *PFM_WEBGUI_INSECURE_COOKIES=1/PFM_WEBGUI_INSECURE_COOKIES=1/' pfm-webgui.env
        rm -f pfm-webgui.env.bak
    else
        echo 'PFM_WEBGUI_INSECURE_COOKIES=1' >> pfm-webgui.env
    fi
    echo "no DOMAIN set -- enabled PFM_WEBGUI_INSECURE_COOKIES=1 in pfm-webgui.env for this plain-HTTP LAN test"
fi

export HOST_UID="$(id -u)"
export HOST_GID="$(id -g)"
echo "building and starting containers..."
docker compose up -d --build

if [[ "$(tr -d '[:space:]' < users.json)" == "{}" ]]; then
    read -rp "No users yet -- create the first admin account now? Username (blank to skip): " admin_user
    if [[ -n "${admin_user}" ]]; then
        docker compose run --rm app python manage_users.py add "${admin_user}" --admin
    fi
fi

echo "done. tail logs with: docker compose logs -f"
