# Scenapse: the V3 site and the server in one image.
FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /srv
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
# AI worker libraries in their own layer (the web server never imports them)
COPY backend/requirements-ai.txt backend/requirements-ai.txt
RUN pip install --no-cache-dir -r backend/requirements-ai.txt
COPY backend backend
# The agents the AI worker runs (found at backend/../ai/agents) and the prompts they read
COPY ai ai
COPY web site
COPY extension extension
# APK files for /get/android: start.sh copies any that are here onto the volume, where the site serves them from.
# The folder is empty until a signed Android release exists, and then the copies already on the volume stay.
COPY downloads downloads
# The product version (docs/VERSIONS.md) and, from a CI deploy, the commit: GET /api/version reads both.
COPY VERSION VERSION
ARG SCENAPSE_COMMIT=""
ENV SCENAPSE_COMMIT=$SCENAPSE_COMMIT
COPY start.sh start.sh
RUN chmod +x start.sh
# /data is the Fly volume: the SQLite file, phone recordings and found subtitles live there.
ENV SCENAPSE_DATA=/data \
    SCENAPSE_FILMS=/data/films \
    SCENAPSE_LANDING=/srv/site \
    SCENAPSE_EXTENSION=/srv/extension \
    SCENAPSE_DOWNLOADS=/data/downloads
EXPOSE 8080
CMD ["./start.sh"]
