#!/usr/bin/env bash
# Runs on the VPS (called by .github/workflows/deploy-vps.yml).
# Swaps in the new dist, api and services, restarts the API, checks it, and rolls back on failure.
set -euo pipefail

APP=/home/dg/frontends/trip-scanner/app
PKG=/tmp/trip-scanner-release.tgz
NEW=$(mktemp -d /tmp/trip-scanner-new.XXXXXX)
TS=$(date +%Y%m%d%H%M%S)
BAK="$APP/.release-bak-$TS"

trap 'rm -rf "$NEW" "$PKG"' EXIT

tar -xzf "$PKG" -C "$NEW"
test -f "$NEW/dist/index.html"
test -f "$NEW/api/frappe.js"

mkdir -p "$BAK"
for d in dist api services; do
  [ -e "$APP/$d" ] && cp -a "$APP/$d" "$BAK/$d"
done
cp -a "$APP/package.json" "$APP/package-lock.json" "$BAK/" 2>/dev/null || true

rollback() {
  echo "Deploy check failed, restoring $BAK"
  for d in dist api services; do
    [ -e "$BAK/$d" ] && { rm -rf "$APP/$d"; cp -a "$BAK/$d" "$APP/$d"; }
  done
  sudo -n systemctl restart trip-scanner-api || true
  exit 1
}

# Server dependencies only change when package-lock.json changes
DEPS_CHANGED=0
cmp -s "$NEW/package-lock.json" "$APP/package-lock.json" || DEPS_CHANGED=1

for d in dist api services; do
  rm -rf "$APP/$d.new"
  cp -a "$NEW/$d" "$APP/$d.new"
  rm -rf "$APP/$d"
  mv "$APP/$d.new" "$APP/$d"
done
cp -a "$NEW/package.json" "$NEW/package-lock.json" "$APP/"

if [ "$DEPS_CHANGED" = 1 ]; then
  export PATH="/home/dg/.nvm/versions/node/v22.23.2/bin:$PATH"
  (cd "$APP" && npm ci --omit=dev --no-audit --no-fund) || rollback
fi

sudo -n systemctl restart trip-scanner-api
sleep 3

code=$(curl -s -o /dev/null -w '%{http_code}' --resolve tms.celtcoksa.com:443:127.0.0.1 https://tms.celtcoksa.com/ || true)
api=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3410/api/health || true)
echo "site=$code api=$api"
[ "$code" = 200 ] && [ "$api" = 200 ] || rollback

# Keep the last 5 backups
ls -1dt "$APP"/.release-bak-* 2>/dev/null | tail -n +6 | xargs -r rm -rf
echo "Deployed $TS"
