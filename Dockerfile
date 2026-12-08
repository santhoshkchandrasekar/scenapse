# Scenapse: the V3 site and the server in one image.
FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /srv
COPY backend/requirements.txt backend/requirements-ai.txt backend/
RUN pip install --no-cache-dir -r backend/requirements.txt -r backend/requirements-ai.txt
COPY backend backend
# The agents the AI worker runs (found at backend/../ai/agents) and the prompts they read
COPY ai ai
COPY web site
COPY extension extension
# APK files for /get/android; the folder is empty until a signed Android release exists
COPY downloads downloads
COPY start.sh start.sh
RUN chmod +x start.sh
# /data is the Fly volume: the SQLite file, phone recordings and found subtitles live there.
ENV SCENAPSE_DATA=/data \
    SCENAPSE_FILMS=/data/films \
    SCENAPSE_LANDING=/srv/site \
    SCENAPSE_EXTENSION=/srv/extension \
    SCENAPSE_DOWNLOADS=/srv/downloads
EXPOSE 8080
CMD ["./start.sh"]
