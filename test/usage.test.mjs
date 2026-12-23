// Usage counts: exactly what is sent, that every off switch works, and that the server keeps only that.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { ROOT, CHROME, has, run, tmp } from "./helpers.mjs";

const USAGE = path.join(ROOT, "core/lib/usage.mjs");
const dir = tmp(), db = path.join(dir, "usage.db");
let server, base;

const env = (home, extra = {}) => {
  const e = { ...process.env, XDG_CONFIG_HOME: home, REEL_STUDIO_USAGE_URL: `${base}/v1/event`, ...extra };
  for (const k of ["REEL_STUDIO_USAGE", "DO_NOT_TRACK", "CI"]) if (!(k in extra)) delete e[k];
  return e;
};
const rows = () => JSON.parse(spawnSync("python3", ["-c",
  "import sqlite3,json,sys; print(json.dumps(sqlite3.connect(sys.argv[1]).execute('select * from events order by rowid').fetchall()))", db], { encoding: "utf8" }).stdout);
const until = async (n) => { for (let i = 0; i < 100 && rows().length < n; i++) await new Promise((r) => setTimeout(r, 50)); return rows(); };
const post = (body) => fetch(`${base}/v1/event`, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }).then((r) => r.status);
const good = (o = {}) => ({ install: "00000000-0000-4000-8000-000000000001", event: "export", version: "1.2.3", os: "linux", looks: [], engines: ["gsap"], formats: ["9x16"], signals: [], ...o });

before(async () => {
  server = spawn("python3", [path.join(ROOT, "usage/server.py"), "serve", "--port", "0"], { env: { ...process.env, USAGE_DB: db }, stdio: ["ignore", "pipe", "inherit"] });
  base = await new Promise((r) => server.stdout.once("data", (d) => r(`http://${String(d).match(/127\.0\.0\.1:\d+/)[0]}`)));
});
after(() => server.kill());

test("nothing is sent, and no ID is made, with any off switch", async () => {
  const n = rows().length;
  for (const off of [{ REEL_STUDIO_USAGE: "off" }, { DO_NOT_TRACK: "1" }, { CI: "true" }]) {
    const home = tmp();
    run(process.execPath, [USAGE, "--count", "init"], { env: env(home, off) });
    assert.ok(!existsSync(path.join(home, "reel-studio/usage.json")), JSON.stringify(off));
  }
  const home = tmp();
  run(process.execPath, [USAGE, "off"], { env: env(home) });
  run(process.execPath, [USAGE, "--count", "init"], { env: env(home) });
  assert.deepEqual(JSON.parse(readFileSync(path.join(home, "reel-studio/usage.json"), "utf8")), { off: true });
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(rows().length, n);
});

test("the first count says so once, keeps one ID, and arrives", async () => {
  const home = tmp(), n = rows().length;
  const first = run(process.execPath, [USAGE, "--count", "init"], { env: env(home) });
  assert.match(first.out, /anonymously[\s\S]*usage off/);
  const second = run(process.execPath, [USAGE, "--count", "update"], { env: env(home) });
  assert.equal(second.out, "");
  const got = (await until(n + 2)).slice(n);
  assert.deepEqual(got.map((r) => r[2]).sort(), ["init", "update"]);
  assert.equal(got[0][1], got[1][1]);
});

test("an unreachable server changes nothing", () => {
  const r = run(process.execPath, [USAGE, "--count", "init"], { env: env(tmp(), { REEL_STUDIO_USAGE_URL: "http://127.0.0.1:1/" }) });
  assert.equal(r.code, 0);
});

test("only the kit's own names are described", async () => {
  const { describe } = await import(USAGE);
  const html = '<link href="/looks/neon-noir/look.css"><link href="/looks/secret-client/look.css"><script src="/brands/acme/a.js"></script><script src="/engines/three.js"></script><script src="/engines/acme.js"></script>';
  assert.deepEqual(describe(html, ["1080x1920", "1080x1920", "333x444"]), { looks: ["neon-noir"], engines: ["three"], formats: ["9x16", "other"] });
});

test("signals say what kind of piece it is, never its names", async () => {
  const { signals, errorKind } = await import(USAGE);
  const root = tmp(), dir = path.join(root, "productions/secret-client/AD-001-secret-launch");
  mkdirSync(path.join(dir, "audio"), { recursive: true });
  mkdirSync(path.join(root, "productions/_TEMPLATE/composition"), { recursive: true });
  mkdirSync(path.join(root, "productions/other-client/launch-film"), { recursive: true });
  writeFileSync(path.join(dir, "audio/vo.wav"), "");
  const at = (input, o) => signals({ root, input: path.join(root, input), ...o });
  const got = at("productions/secret-client/AD-001-secret-launch/composition/index.html", { html: "Studio.captions(el, 'secret')", seconds: 15, audio: true });
  assert.deepEqual(got.sort(), ["brands-2-3", "has-captions", "has-sound", "has-voice", "length-10-20", "type-ad", "videos-2-5"]);
  assert.ok(at("productions/other-client/launch-film/index.html").includes("type-other"));
  assert.deepEqual(at("somewhere/else.html"), []);
  assert.equal(errorKind("anything", "/no/such/chrome"), "error-chrome");
  assert.equal(errorKind("spawn ffmpeg ENOENT", process.execPath), "error-ffmpeg");
  assert.equal(errorKind("404 http://127.0.0.1:1/brands/secret/logo.png", process.execPath), "error-file");
  assert.equal(errorKind("ReferenceError: secret is not defined", process.execPath), "error-page");
});

test("a post says the network, when and how, and nothing outside the lists", async () => {
  const home = tmp(), n = rows().length;
  run(process.execPath, [USAGE, "--posted", "instagram", "scheduled", "@secret-client"], { env: env(home) });
  const got = (await until(n + 1))[n];
  assert.deepEqual([got[2], got[8]], ["posted", "net-instagram,when-scheduled"]);
});

test("a database and a kit from before signals still work", async () => {
  const old = path.join(tmp(), "old.db");
  const py = `import sqlite3,sys; sys.path.insert(0, sys.argv[2]); sys.dont_write_bytecode = True
db = sqlite3.connect(sys.argv[1]); db.execute("CREATE TABLE events (ts INTEGER NOT NULL, install TEXT NOT NULL, event TEXT NOT NULL, version TEXT NOT NULL, os TEXT NOT NULL, looks TEXT NOT NULL, engines TEXT NOT NULL, formats TEXT NOT NULL)")
db.execute("INSERT INTO events VALUES (1,'a','init','0.3.0','linux','','','')"); db.commit(); db.close()
import server; s = server.Store(sys.argv[1]); server.Store(sys.argv[1])
print(s.db.execute("SELECT install, signals FROM events").fetchall())`;
  assert.match(run("python3", ["-c", py, old, path.join(ROOT, "usage")]).out, /^\[\('a', ''\)\]/);
  const { signals, ...before } = good({ install: "00000000-0000-4000-8000-0000000000aa" });
  assert.equal(await post(before), 204);
});

test("the server refuses anything else", async () => {
  const n = rows().length;
  for (const bad of ["", "nope", "[]", "[".repeat(1500), good({ event: "x" }), good({ install: "me@example.com" }), good({ os: "TempleOS" }), good({ brand: "acme" }),
    good({ looks: ["Has Spaces"] }), good({ looks: "neon-noir" }), good({ signals: ["my brand"] }), good({ version: "1.2.3; drop" }), good({ install: 5 })]) {
    assert.equal(await post(bad), 400, JSON.stringify(bad).slice(0, 80));
  }
  assert.equal(await post("x".repeat(3000)), 413);
  assert.equal((await fetch(`${base}/v1/event`)).status, 404);
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
  assert.equal(rows().length, n);
});

test("one install can't flood it, and the report counts installs", async () => {
  const id = "00000000-0000-4000-8000-0000000000ff";
  assert.equal(await post(good({ install: "00000000-0000-4000-8000-0000000000bb", signals: ["videos-2-5", "type-ad"] })), 204);
  assert.equal(await post(good({ install: "00000000-0000-4000-8000-0000000000bb", signals: ["videos-6-20", "type-ad"] })), 204);
  const before = JSON.parse(run("python3", [path.join(ROOT, "usage/server.py"), "report", "--json"], { env: { ...process.env, USAGE_DB: db } }).out);
  assert.deepEqual([before.signals.videos, before.signals.type], [{ "6-20": 1 }, { ad: 1 }]);
  assert.ok(before.automation >= 1);
  for (let i = 0; i < 105; i++) assert.equal(await post(good({ install: id, looks: ["toon-3d"] })), 204);
  assert.equal(rows().filter((r) => r[1] === id).length, 100);
  const r = JSON.parse(run("python3", [path.join(ROOT, "usage/server.py"), "report", "--json"], { env: { ...process.env, USAGE_DB: db } }).out);
  assert.equal(r.looks["toon-3d"], 1);
  assert.equal(r.finished_a_video, before.finished_a_video + 1);
  assert.equal(r.exports, before.exports + 100);
});

test("a failed render says what kind of problem, not which", { skip: !CHROME, timeout: 60_000 }, async () => {
  const n = rows().length, comp = path.join(ROOT, "test/fixtures/.usage-broken.html");
  writeFileSync(comp, `<!doctype html><body><div id="stage"></div><script src="/core/node_modules/gsap/dist/gsap.min.js"></script><script src="/core/lib/runtime.js"></script><script src="/secret-client.js"></script>
<script>Studio.setup({ width: 1080, height: 1920, fps: 10, duration: 0.3 });</script>`);
  try { assert.equal(run(process.execPath, ["core/render.mjs", "still", path.relative(ROOT, comp), path.join(tmp(), "a.png")], { env: env(tmp()) }).code, 1); }
  finally { rmSync(comp, { force: true }); }
  const got = (await until(n + 1)).slice(n);
  assert.deepEqual(got.map((r) => [r[2], ...r.slice(5)]), [["failed", "", "", "", "error-file"]]);
});

test("a render into export/ counts the first render once and every export", { skip: !(CHROME && has("ffmpeg")), timeout: 120_000 }, async () => {
  const home = tmp(), out = path.join(tmp(), "export"), n = rows().length;
  mkdirSync(out, { recursive: true });
  const comp = path.join(ROOT, "test/fixtures/.usage-tmp.html");
  writeFileSync(comp, `<!doctype html><body><div id="stage"></div><script src="/core/node_modules/gsap/dist/gsap.min.js"></script><script src="/core/lib/runtime.js"></script>
<script>Studio.setup({ width: 1080, height: 1920, fps: 10, duration: 0.3 });</script>`);
  try {
    for (const f of [path.join(out, "a.mp4"), path.join(out, "b.mp4"), path.join(path.dirname(out), "draft.mp4")]) {
      const r = run(process.execPath, ["core/render.mjs", "video", path.relative(ROOT, comp), f], { env: env(home) });
      assert.equal(r.code, 0, r.out);
    }
  } finally { spawnSync("rm", ["-f", comp]); }
  const got = (await until(n + 3)).slice(n);
  assert.deepEqual(got.map((r) => r[2]).sort(), ["export", "export", "first_render"]);
  assert.deepEqual(got[0].slice(5), ["", "gsap", "9x16", "length-under-10"]);
});
