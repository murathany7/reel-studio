# Usage counts

Reel Studio counts installs and finished videos, so we know whether it works for people and which looks and engines to
improve. It is **on by default** and anonymous. The kit says so the first time it counts something.

**Turn it off** (any one of these):

```bash
npx reel-studio usage off
```

`REEL_STUDIO_USAGE=off` or `DO_NOT_TRACK=1` in the environment does the same. It is always off on CI.
`usage on` turns it back on, `usage status` shows which it is.

## What is sent

Four events: `init` (a new project), `update`, `first_render` (once per install), `export` (a video rendered into an `export/`
folder). Each one is exactly this, built in [`core/lib/usage.mjs`](../core/lib/usage.mjs):

```json
{
  "install": "a random ID made on your computer",
  "event": "export",
  "version": "0.2.8",
  "os": "darwin",
  "looks": ["neon-noir"],
  "engines": ["gsap", "three"],
  "formats": ["9x16"]
}
```

Looks, engines and formats are only ever names from the kit's own lists. **Never sent:** brand or product names, file names or paths,
text, websites, prompts, videos, error messages, account names.

## How it is stored

By the small server in this folder ([`server.py`](server.py)), run by the maintainer: its own service, system user and database, on a
machine in the EU. IP addresses are not stored or logged; the web server only holds them in memory to limit floods. Events are
deleted after 400 days. Nothing is shared or sold.

The random ID is in `~/.config/reel-studio/usage.json`. `usage off` deletes it. To have its events deleted, open an issue with the ID
(get it from `usage status` *before* turning it off).

## For the maintainer

The name `reelstudio.murathanyildirim.com` is baked into every released kit: don't retire it.

```bash
python3 usage/server.py serve                    # local, writes ./usage.db
python3 usage/server.py report --days 30         # needs USAGE_DB
REEL_STUDIO_USAGE_URL=http://127.0.0.1:8771/v1/event   # points a kit at it
```

Installing it on a server with Python 3, nginx and certbot (DNS for the name must point there first):

1. `server.py` → `/opt/reel-studio-usage/server.py`
2. `deploy/reel-studio-usage.service` → `/etc/systemd/system/`, then `systemctl enable --now reel-studio-usage`
3. `deploy/nginx.conf` → `/etc/nginx/sites-available/reel-studio-usage`, link it in `sites-enabled`, `nginx -t`, reload,
   `certbot --nginx -d reelstudio.murathanyildirim.com`

Report: `USAGE_DB=/var/lib/reel-studio-usage/usage.db python3 /opt/reel-studio-usage/server.py report`.
The numbers are a floor: people who turned it off, are offline or use a version before this one are not in them.
