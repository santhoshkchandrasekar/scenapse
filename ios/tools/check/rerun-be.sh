#!/bin/sh
# fresh backend for the flow test (rate limits and data reset)
pkill -f "uvicorn app:app"; sleep 1
rm -rf /tmp/be && cp -r /mnt/project-files/scenapse/backend /tmp/be && rm -rf /tmp/be/__pycache__ /tmp/be/data
cd /tmp/be && SCENAPSE_DATA=/tmp/be/data nohup python3 -m uvicorn app:app --port 8000 > /tmp/be.log 2>&1 &
sleep 3
