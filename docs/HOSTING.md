# Scenapse hosting (Fly.io)

Live at https://scenapse.fly.dev (app "scenapse", one 256 MB machine, region ewr). Always deploy with `--ha=false`.

One Machine runs the server, which also serves the V3 site. Data sits on a 1 GB volume at /data.

    fly launch --copy-config --no-deploy     (first time only; pick the name, keep the config)
    fly deploy                               (every release)
    fly logs                                 (what the server is saying)
    .\backup.ps1                             (copy the live database to backups\)

In this repository the Dockerfile, fly.toml and start.sh sit at the root and copy backend/, web/ and extension/
directly. Pushing to main deploys through .github/workflows/site-and-backend.yml; `fly deploy` by hand from the
root does the same, minus the phone apps' live-update bundles (run `node tools/build-app-bundle.js` first).
Never run more than one Machine: the volume and SQLite are single-writer. backup.ps1 is in tools/.

Secrets (optional; the server runs without them): fly secrets set TMDB_TOKEN=... OPENSUBTITLES_KEY=...
ANTHROPIC_API_KEY=... SCENAPSE_INVITE=...  Never write key values into any file here.

Fly keeps a daily snapshot of the volume for 14 days (fly volumes snapshots list <volume id>).
