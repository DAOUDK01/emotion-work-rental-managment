#!/bin/bash
# cPanel auto-deploy, run by a cron job every 5 minutes:
#   [ -d $HOME/emotionworks/.git ] || git clone -q -b deploy --single-branch <repo url> $HOME/emotionworks; bash $HOME/emotionworks/update.sh >> $HOME/emotionworks-deploy.log 2>&1
# Pulls the prebuilt `deploy` branch (made by .github/workflows/deploy-cpanel.yml), installs
# production dependencies into the Node.js app's virtualenv and restarts the app. Quiet when
# there is nothing new. Every run also pings the site, which keeps the app (and its scheduled
# jobs) awake between visits.
set -euo pipefail

APP="$HOME/emotionworks"
VENV="$HOME/nodevenv/emotionworks/20/bin/activate"
ERP="https://erp.emotionworksoy.com"
WEB_ROOT="$HOME/public_html" # emotionworksoy.com: the public website (apps/site)
cd "$APP"

# The account allows 100 processes/threads in total and the running app already uses some:
# no Prisma update-check child process, and small thread pools for npm / prisma generate.
export CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1 TOKIO_WORKER_THREADS=2 UV_THREADPOOL_SIZE=2

# one run at a time: an install can outlast the 5-minute cron interval
exec 9>"$HOME/.emotionworks-deploy.lock"
flock -n 9 || exit 0

git fetch -q origin deploy
if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/deploy)" ] || [ ! -e node_modules/.package-lock.json ]; then
  if [ ! -f "$VENV" ]; then
    echo "$(date -Is) waiting: create the Node.js app (root: emotionworks, Node 20) in cPanel first"
    exit 0
  fi
  echo "$(date -Is) deploying $(git rev-parse --short origin/deploy)"
  git reset -q --hard origin/deploy
  # CloudLinux's activate script reads unset variables, so relax `set -u` while it runs
  set +u
  # shellcheck disable=SC1090
  source "$VENV"
  set -u
  npm install --omit=dev --no-audit --no-fund --loglevel=error
  npx prisma generate >/dev/null
  # Passenger/LiteSpeed restart; the next request starts the new build (app.cjs migrates first)
  mkdir -p tmp && touch tmp/restart.txt
  pkill -f "lsnode:$APP" || true
  echo "$(date -Is) deployed $(cat BUILD_ID)"
fi

# Public website → ~/public_html, whenever the bundle has a newer one. Never while the ERP
# still runs on the main domain (cPanel's Passenger block in public_html/.htaccess):
# moving the Node.js app to erp.emotionworksoy.com in cPanel removes that block.
if [ -d site ] && [ "$(cat BUILD_ID)" != "$(cat "$WEB_ROOT/.site-build" 2>/dev/null || true)" ]; then
  if grep -qs PassengerAppRoot "$WEB_ROOT/.htaccess"; then
    [ -f tmp/site-waiting ] || { echo "$(date -Is) website waiting: the ERP still runs on the main domain"; mkdir -p tmp; touch tmp/site-waiting; }
  else
    mkdir -p "$WEB_ROOT"
    cp -R site/. "$WEB_ROOT/"
    cp BUILD_ID "$WEB_ROOT/.site-build"
    rm -f tmp/site-waiting
    echo "$(date -Is) website installed $(cat BUILD_ID)"
  fi
fi

# keep the app (and its scheduled jobs) awake; before the move it still answers on the main domain
curl -s -o /dev/null --max-time 60 "$ERP/api/health" || curl -s -o /dev/null --max-time 60 "https://emotionworksoy.com/api/health" || true
