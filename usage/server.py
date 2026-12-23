#!/usr/bin/env python3
"""Reel Studio's usage counter: receives the kit's anonymous counts and prints a report. Standard library only.

  python3 server.py serve [--port 8771]    POST /v1/event, GET /healthz, on 127.0.0.1 (nginx in front)
  python3 server.py report [--days 30]     installs, how far people get, what they make, posting, errors
  python3 server.py report --json

The database is $USAGE_DB (default ./usage.db). IP addresses and user agents are never read or stored.
"""
import argparse
import json
import os
import re
import sqlite3
import sys
import threading
import time
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DB = os.environ.get("USAGE_DB", "usage.db")
EVENTS = ("init", "update", "first_still", "first_render", "export", "failed", "posted")
SYSTEMS = ("darwin", "linux", "docker", "win32", "freebsd", "openbsd", "android", "sunos", "aix")
UUID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
VERSION = re.compile(r"\d{1,3}\.\d{1,3}\.\d{1,3}")
NAME = re.compile(r"[a-z0-9][a-z0-9-]{0,23}")
LISTS = ("looks", "engines", "formats", "signals")
STEPS = {"started": "init", "made a picture": "first_still", "rendered a video": "first_render", "finished a video": "export", "posted": "posted"}
AUTOMATE = {"when-scheduled", "when-queue", "brands-2-3", "brands-4-plus", "videos-6-20", "videos-21-plus"}
MAX_BODY = 2048
MAX_PER_INSTALL_DAY = 100
MAX_PER_DAY = int(os.environ.get("USAGE_MAX_PER_DAY", 20000))  # someone flooding it can't fill the disk
KEEP_DAYS = 400
DAY = 86400

SCHEMA = """
CREATE TABLE IF NOT EXISTS events (
  ts INTEGER NOT NULL, install TEXT NOT NULL, event TEXT NOT NULL, version TEXT NOT NULL, os TEXT NOT NULL,
  looks TEXT NOT NULL, engines TEXT NOT NULL, formats TEXT NOT NULL, signals TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS events_ts ON events (ts);
CREATE INDEX IF NOT EXISTS events_install ON events (install, ts);
"""


def clean(data):
    """The row to store, or None when the message isn't exactly what the kit sends."""
    if isinstance(data, dict):
        data = {"signals": [], **data}  # kits from before signals
    if not isinstance(data, dict) or set(data) != {"install", "event", "version", "os", *LISTS}:
        return None
    if not all(isinstance(data[k], str) for k in ("install", "event", "version", "os")):
        return None
    if not (UUID.fullmatch(data["install"]) and data["event"] in EVENTS and VERSION.fullmatch(data["version"])
            and data["os"] in SYSTEMS):
        return None
    for k in LISTS:
        v = data[k]
        if not isinstance(v, list) or len(v) > 16 or not all(isinstance(x, str) and NAME.fullmatch(x) for x in v):
            return None
    return [data["install"], data["event"], data["version"], data["os"], *(",".join(sorted(set(data[k]))) for k in LISTS)]


class Store:
    def __init__(self, path):
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.executescript(SCHEMA)
        if "signals" not in [c[1] for c in self.db.execute("PRAGMA table_info(events)")]:
            self.db.execute("ALTER TABLE events ADD COLUMN signals TEXT NOT NULL DEFAULT ''")
        self.lock = threading.Lock()
        self.pruned = 0

    def add(self, row, now=None):
        now = int(now or time.time())
        with self.lock, self.db:
            if now - self.pruned > DAY:
                self.db.execute("DELETE FROM events WHERE ts < ?", (now - KEEP_DAYS * DAY,))
                self.pruned = now
            one = lambda sql, *a: self.db.execute(sql, a).fetchone()[0]
            if one("SELECT count(*) FROM events WHERE ts > ?", now - DAY) >= MAX_PER_DAY:
                return
            if one("SELECT count(*) FROM events WHERE install = ? AND ts > ?", row[0], now - DAY) >= MAX_PER_INSTALL_DAY:
                return
            self.db.execute("INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?)", (now, *row))


def handler(store):
    class Handler(BaseHTTPRequestHandler):
        timeout = 10
        server_version = "reel-studio"
        sys_version = ""

        def reply(self, code):
            self.send_response(code)
            self.send_header("Content-Length", "0")
            self.send_header("Connection", "close")
            self.end_headers()
            self.close_connection = True

        def do_GET(self):
            self.reply(200 if self.path == "/healthz" else 404)

        def do_POST(self):
            if self.path != "/v1/event":
                return self.reply(404)
            size = self.headers.get("Content-Length", "")
            if not (size.isascii() and size.isdigit()):
                return self.reply(411)
            if len(size) > 9 or int(size) > MAX_BODY:
                return self.reply(413)
            try:
                row = clean(json.loads(self.rfile.read(int(size))))
            except (ValueError, RecursionError):
                row = None
            if not row:
                return self.reply(400)
            store.add(row)
            self.reply(204)

        def log_message(self, *args):  # no request log, so no IPs
            pass

    return Handler


def report(path, days, now=None):
    now = int(now or time.time())
    db = sqlite3.connect(f"file:{os.path.abspath(path)}?mode=ro", uri=True)
    since = now - days * DAY
    one = lambda sql, *a: db.execute(sql, a).fetchone()[0]
    out = {
        "days": days,
        "installs_total": one("SELECT count(DISTINCT install) FROM events"),
        "installs_new": one("SELECT count(*) FROM (SELECT min(ts) t FROM events GROUP BY install) WHERE t > ?", since),
        "installs_active": one("SELECT count(DISTINCT install) FROM events WHERE ts > ?", since),
        "rendered": one("SELECT count(DISTINCT install) FROM events WHERE event IN ('first_render','export')"),
        "finished_a_video": one("SELECT count(DISTINCT install) FROM events WHERE event = 'export'"),
        "finished_on_2_or_more_days": one("SELECT count(*) FROM (SELECT install FROM events WHERE event = 'export' "
                                          "GROUP BY install HAVING count(DISTINCT ts / 86400) > 1)"),
        "exports": one("SELECT count(*) FROM events WHERE event = 'export' AND ts > ?", since),
    }
    # Per install, so one busy person doesn't look like a trend
    for col in LISTS[:3]:
        rows = db.execute(f"SELECT DISTINCT install, {col} FROM events WHERE event = 'export' AND ts > ?", (since,))
        pairs = {(i, name) for i, names in rows for name in names.split(",") if name}
        out[col] = dict(Counter(name for _, name in pairs).most_common())
    out["steps"] = {k: one("SELECT count(DISTINCT install) FROM events WHERE event = ?", e) for k, e in STEPS.items()}
    # type-reel → {"type": {"reel": installs}}. How many brands and videos: only the latest answer of each install
    seen, latest = set(), {}
    for i, names in db.execute("SELECT install, signals FROM events WHERE ts > ? AND signals != '' ORDER BY ts, rowid", (since,)):
        for s in names.split(","):
            group = s.split("-")[0]
            if group in ("brands", "videos"):
                latest[i, group] = s
            else:
                seen.add((i, s))
    seen |= {(i, s) for (i, _), s in latest.items()}
    out["signals"] = {}
    for s, n in Counter(s for _, s in seen).most_common():
        group, _, name = s.partition("-")
        out["signals"].setdefault(group, {})[name] = n
    out["automation"] = len({i for i, s in seen if s in AUTOMATE})
    for col in ("version", "os"):  # the latest one each active install reported (SQLite: bare column of max())
        rows = db.execute(f"SELECT {col}, max(ts) FROM events WHERE ts > ? GROUP BY install", (since,))
        out[col] = dict(Counter(r[0] for r in rows).most_common())
    return out


def show(r):
    d = r["days"]
    print(f"Reel Studio usage\n\nAll time\n  installs                     {r['installs_total']}")
    print(f"  rendered a video             {r['rendered']}\n  finished a video (export/)   {r['finished_a_video']}")
    print(f"  finished on 2+ days          {r['finished_on_2_or_more_days']}")
    print(f"\nLast {d} days\n  new installs                 {r['installs_new']}\n  active installs              {r['installs_active']}")
    print(f"  final renders                {r['exports']}")
    print(f"  signs of wanting automation  {r['automation']}  (schedules posts, several brands, or 6+ videos)")
    print("\nHow far they get (all time, installs)\n  " + " > ".join(f"{k} {n}" for k, n in r["steps"].items()))
    print(f"\nWhat they make and do (last {d} days, installs)")
    for k, label in (("type", "kind"), ("length", "length in seconds"), ("has", "uses"), ("brands", "brands"), ("videos", "videos in the project"),
                     ("net", "posted to"), ("when", "posted when"), ("how", "posted with"), ("error", "problems")):
        print(f"  {label:<28} " + (", ".join(f"{n} {c}" for n, c in r["signals"].get(k, {}).items()) or "none"))
    print()
    for k in ("looks", "engines", "formats", "version", "os"):
        print(f"  {k:<28} " + (", ".join(f"{n} {c}" for n, c in r[k].items()) or "none") + ("" if k in ("version", "os") else "  (installs)"))


def main():
    p = argparse.ArgumentParser(description="Reel Studio usage counter")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve"); s.add_argument("--port", type=int, default=8771)
    r = sub.add_parser("report"); r.add_argument("--days", type=int, default=30); r.add_argument("--json", action="store_true")
    a = p.parse_args()
    if a.cmd == "serve":
        srv = ThreadingHTTPServer(("127.0.0.1", a.port), handler(Store(DB)))
        srv.daemon_threads = True
        print(f"listening on 127.0.0.1:{srv.server_address[1]}", flush=True)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
    else:
        if not os.path.exists(DB):
            sys.exit(f"No database at {DB} (set USAGE_DB)")
        data = report(DB, a.days)
        print(json.dumps(data, indent=2)) if a.json else show(data)


if __name__ == "__main__":
    main()
