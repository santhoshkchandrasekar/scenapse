#!/bin/sh
set -e
mkdir -p /data/films /data/downloads
# app files live on the volume, so an image without them never empties the Download buttons
for f in /srv/downloads/*.apk; do [ -f "$f" ] && cp -f "$f" /data/downloads/; done
# "Update available" reads latest.json; a deploy that brought new APKs also brought the matching latest.json
if [ -f /srv/downloads/latest.json ]; then cp -f /srv/downloads/latest.json /data/downloads/latest.json; fi
# film notes ship in the image; never overwrite what the server found and saved on the volume
cp -rn /srv/backend/films/. /data/films/ 2>/dev/null || true
# catalogue.json is edited by the team, so the image's copy always wins
cp /srv/backend/films/catalogue.json /data/films/catalogue.json
cd /srv/backend
# one process on purpose: SQLite and the sign-up limiter live in this process
exec python -m uvicorn app:app --host 0.0.0.0 --port 8080 --proxy-headers --forwarded-allow-ips="*"
