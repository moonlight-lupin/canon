# Running Canon with Docker

Docker is an alternative to `start-canon.bat`. It suits a small always-on server, a NAS (Synology, QNAP), a Linux box or a cloud VM. Everything Canon stores lives in one Docker volume, so moving or upgrading is simple.

## Start

Canon's image is published on GitHub for every release, for ordinary PCs and servers (amd64) and for ARM machines such as many NAS models (arm64): `ghcr.io/moonlight-lupin/canon`. Nothing needs building.

**From GitHub, without the source:** make a folder (e.g. `canon`) with a `backups` folder in it and this `docker-compose.yml`:

```yaml
services:
  canon:
    image: ghcr.io/moonlight-lupin/canon:latest
    container_name: canon
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      TZ: Asia/Kuala_Lumpur
    volumes:
      - canon-data:/app/data
      - ./backups:/app/backups
volumes:
  canon-data:
```

```bash
docker compose pull
docker compose up -d
```

On a Synology NAS: **Container Manager → Project → Create**, choose the folder, and paste the file above. On QNAP: **Container Station → Applications → Create**.

**With the source** (this repository): `docker compose pull && docker compose up -d` uses the same published image; `docker compose up -d --build` builds it from the source instead.

To stay on one version, use `ghcr.io/moonlight-lupin/canon:0.18.0` (or `CANON_VERSION=0.18.0` with this repository's compose file) instead of `latest`.

Open <http://localhost:3000> (or `http://<server-name>:3000` from the office network). The first screen creates the administrator account and asks for your worship languages. It also asks for the **setup code** that a new Canon prints when it starts: `docker compose logs canon` shows it (on a Synology or QNAP NAS, the container's log), and it is in `data/run/setup-code.txt` in the data volume until Canon is set up. Nobody who can't see the log can make themselves the administrator of a new Canon. The Bible import runs from the onboarding page, so no command line is needed after this point.

| Task | Command |
|---|---|
| See logs | `docker compose logs -f canon` |
| Stop | `docker compose down` (your data is kept) |
| Update to a new version | `docker compose pull && docker compose up -d` (from the source: `git pull`, then `docker compose up -d --build`) |
| Back up now | `docker compose exec canon npm run backup` (the backup file is written to `./backups` on the host) |
| Restore | see [Restoring a backup](#restoring-a-backup) |
| Use another port | `CANON_HTTP_PORT=8080 docker compose up -d` |

Canon runs as an unprivileged user (uid 1000) inside the container. When it starts, it makes the `backups` folder its own, so backups work on a Synology or QNAP NAS without a command line. (If you set `user:` in `docker-compose.yml`, that user must be able to write to `backups`.)

Backups can also go to the church's Google Drive (Settings → Backups → Google Drive). The sign-in uses a code at google.com/device, so it works from the container with no public address or port. The container only needs outbound HTTPS. See the user guide, "Backups to Google Drive".

They can go to an S3 bucket as well, or instead (Settings → Backups → Backup storage), also one on the same NAS or in the same Docker network, e.g. `http://minio:9000`. A bucket on the NAS itself is lost with the NAS, so keep another copy elsewhere. See the user guide, "Backups to a storage bucket".

## Updates

About Canon → **Updates** tells administrators when a newer version is out (Canon asks GitHub once a day; turn that off there). Canon can't replace its own image: update on the server with

```bash
docker compose pull
docker compose up -d
```

The database is upgraded on start, with a copy in `pre-upgrade/` inside the data volume.

## Restoring a backup

The easy way: **Settings → Backups → Restore** (or **Restore from a file…**) while Canon is running. Canon saves a copy of the current data first.

If Canon will not start, restore by hand, with Canon stopped:

```bash
docker compose stop canon
docker compose run --rm --user node canon npm run restore-backup -- /app/backups/canon-YYYY-MM-DD-HHMM.db.enc
docker compose start canon
```

Replace the file name with your backup (the `backups` folder next to `docker-compose.yml` is `/app/backups` inside). For a backup from another Canon — a new NAS after the old one was lost — add its recovery key after the file name; a new volume gets new keys, and their new recovery key is shown once: print it. The command checks the backup, gives it this Canon's own key, sets the database there was aside in `pre-restore/` and brings back the archived years — from inside the backup (0.19.3 and later; the volume's own are set aside first), or for an older backup those in `backups/archives/` that the volume doesn't have. Don't copy a backup over `canon.db` by hand: an encrypted Canon refuses a plain database beside its keys, on purpose.

## Going back to the previous version

An older Canon refuses a database that a newer one has upgraded. Before each upgrade, Canon keeps a copy of the database in `pre-upgrade/` inside the data volume (the newest three). To go back:

```bash
git checkout v0.17.4          # the version you had
docker compose down
docker run --rm -v canon_canon-data:/data alpine sh -c "ls /data/pre-upgrade"
docker run --rm -v canon_canon-data:/data alpine sh -c "rm -f /data/canon.db-wal /data/canon.db-shm && cp /data/pre-upgrade/<the copy> /data/canon.db && chown 1000:1000 /data/canon.db"
docker compose up -d --build
```

With the published image (no source), put the version you had in the compose file instead of `latest` (e.g. `ghcr.io/moonlight-lupin/canon:0.17.4`), copy the database back as above, then `docker compose pull && docker compose up -d`.

Anything entered since the upgrade is not in that copy.

## A test copy of the church's data

To try a new version on the church's real data (for example on a NAS, away from the office PC), restore a backup in the test Canon with **Settings → Backups → Restore from a file…** rather than copying the database by hand: the restore keeps the test Canon's own connections to Google Drive and a backup storage, so it can't send to, or tidy up, the church's.

Then start the test copy with `CANON_TEST_COPY=1` (in `.env` next to `docker-compose.yml`, or `environment:` in the compose file). A test copy sends no e-mail (no loan reminders, codes, rotas or notices to real members) and doesn't touch Google Drive or the backup storage; a banner says it is a test copy.

## Connecting claude.ai (optional)

claude.ai needs a public **https** address. The compose file includes an optional Cloudflare Tunnel:

1. In the Cloudflare Zero Trust dashboard, create a tunnel. Add a public hostname (e.g. `canon.your-church.org`) that points to the service `http://canon:3000`.
2. Copy the tunnel token into a file named `.env` next to `docker-compose.yml`:
   ```
   TUNNEL_TOKEN=eyJhIjoi...
   ```
3. Start Canon with the tunnel:
   ```bash
   docker compose --profile tunnel up -d
   ```
4. In Canon, go to **Settings → Church → Public address**. Enter `https://canon.your-church.org`, then press **Check** and **Save**.
5. To have everyone use the https address, also in the office, put `CANON_HTTP_BIND=127.0.0.1` in `.env` and run `docker compose --profile tunnel up -d` again: port 3000 then answers only on the server itself, and the tunnel still reaches Canon.

Other reverse proxies (Caddy, Nginx, Traefik) also work. Point them at port 3000 and enter the public address in Settings in the same way. One on another computer, or on this computer but outside Docker, also needs its IP address entered there (see [ADMINISTRATION.md](ADMINISTRATION.md#a-tunnel-or-proxy-in-front-of-canon)).

## Encryption keys

Canon encrypts its data (see [ADMINISTRATION.md](ADMINISTRATION.md#encryption)). In Docker the keys are in `keys.json` in the data volume, protected by the file's permissions — so anyone who can copy the whole volume can read it. To keep the key that locks them outside the volume, give Canon a secret:

```yaml
services:
  canon:
    environment:
      CANON_KEY_FILE: /run/secrets/canon_key
    secrets: [canon_key]
secrets:
  canon_key:
    file: ./canon-key.bin   # 32 random bytes or more, e.g. `head -c 32 /dev/urandom > canon-key.bin`
```

Set it before the first start (or before **Encrypt now**). Keep a copy of that file and the printed recovery key somewhere safe: without the file Canon starts locked. The locked page answers only a browser on the same computer, which in Docker is never the case, so unlock from the command line instead, then restart:

```bash
docker compose run --rm --user node canon npm run unlock -- XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX
docker compose restart canon
```

## What's in the image

- Node 24 (slim) running Canon's TypeScript server directly, plus the pre-built web app.
- Volumes: `/app/data` for the database, Bible source files and uploaded images, and `/app/backups`.
- A health check that calls `/api/me` every 30 seconds.
- Optional environment variables: `CANON_PORT`, `CANON_DB`, `CANON_PUBLIC_URL` and `CANON_TRUST_PROXY`. You normally don't need any of them, because the public address is set in the UI.
- In `.env` beside the compose file: `CANON_HTTP_PORT` (3000), `CANON_HTTP_BIND` (0.0.0.0: every network of the server) and `CANON_MEM_LIMIT` (2g: the most memory Canon may take; raise it, e.g. `4g`, to restore a very large backup).
