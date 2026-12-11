#!/bin/sh
# fresh backend with consent enforced (consumer-ready spec test)
pkill -f "uvicorn app:app"; sleep 1
mkdir -p /tmp/bec && cp -r /mnt/project-files/scenapse/backend/. /tmp/bec/ && find /tmp/bec -name __pycache__ -prune -exec rm -r {} + ; mv /tmp/bec/data /tmp/bec-old-data-$$ 2>/dev/null
cd /tmp/bec && SCENAPSE_REQUIRE_CONSENT=1 SCENAPSE_DATA=/tmp/bec/data nohup python3 -m uvicorn app:app --port 8000 > /tmp/bec.log 2>&1 &
sleep 4
