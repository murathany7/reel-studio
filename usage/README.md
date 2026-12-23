# Usage counts

Reel Studio counts how it is used, so we know whether it works for people, what they make with it and what to improve:
installs, the kind of videos, posting and errors. It is **on by default** and anonymous. The kit says so the first time it
counts something. It works this out from what you do and never asks you anything.

**Turn it off** (any one of these):

```bash
npx reel-studio usage off
```

`REEL_STUDIO_USAGE=off` or `DO_NOT_TRACK=1` in the environment does the same. It is always off on CI.
`usage on` turns it back on, `usage status` shows which it is.

## What is sent

| Event | When |
|---|---|
| `init`, `update` | A new project, or a newer version of the kit in it |
| `first_still`, `first_render` | The first picture and the first video, once per install |
| `export` | A video rendered into an `export/` folder |
| `failed` | A picture or video that couldn't be rendered |
| `posted` | A video posted or scheduled with the kit's help |

Each one is exactly this, built in [`core/lib/usage.mjs`](../core/lib/usage.mjs):

```json
{
  "install": "a random ID made on your computer",
  "event": "export",
  "version": "0.3.0",
  "os": "darwin",
  "looks": ["neon-noir"],
  "engines": ["gsap", "three"],
  "formats": ["9x16"],
  "signals": ["length-10-20", "has-sound", "has-captions", "type-reel", "brands-1", "videos-2-5"]
}
```

Every name comes from the kit's own fixed lists. The signals are:

| Signal | What it says |
|---|---|
| `type-` | reel, post, ad, story, carousel or other, from the ID that starts the production's folder name (`REEL-001`) |
| `length-` | Under 10, 10-20, 20-45 or over 45 seconds |
| `has-` | Uses sound, a voice, the kit's AI voice, captions, sound effects, beat cuts or footage |
| `brands-`, `videos-` | How many brands and productions the project has, as a range |
| `error-` | What kind of problem it was: Chrome, ffmpeg, a missing file, the page, or other |
| `net-`, `when-`, `how-` | For `posted`: which network, now or scheduled, and with Buffer, directly, in the browser or with a connector |

**Never sent:** brand or product names, file or folder names, paths, text, captions, websites, prompts, videos, error messages,
social account names.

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
