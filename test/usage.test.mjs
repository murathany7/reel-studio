// Usage counts: exactly what is sent, that every off switch works, and that the server keeps only that.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
const good = (o = {}) => ({ install: "00000000-0000-4000-8000-000000000001", event: "export", version: "1.2.3", os: "linux", looks: [], engines: ["gsap"], formats: ["9x16"], ...o });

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

test("the server refuses anything else", async () => {
  const n = rows().length;
  for (const bad of ["", "nope", "[]", "[".repeat(1500), good({ event: "x" }), good({ install: "me@example.com" }), good({ os: "TempleOS" }), good({ brand: "acme" }),
    good({ looks: ["Has Spaces"] }), good({ looks: "neon-noir" }), good({ version: "1.2.3; drop" }), good({ install: 5 })]) {
    assert.equal(await post(bad), 400, JSON.stringify(bad).slice(0, 80));
  }
  assert.equal(await post("x".repeat(3000)), 413);
  assert.equal((await fetch(`${base}/v1/event`)).status, 404);
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
  assert.equal(rows().length, n);
});

test("one install can't flood it, and the report counts installs", async () => {
  const id = "00000000-0000-4000-8000-0000000000ff";
  for (let i = 0; i < 105; i++) assert.equal(await post(good({ install: id, looks: ["toon-3d"] })), 204);
  assert.equal(rows().filter((r) => r[1] === id).length, 100);
  const r = JSON.parse(run("python3", [path.join(ROOT, "usage/server.py"), "report", "--json"], { env: { ...process.env, USAGE_DB: db } }).out);
  assert.equal(r.looks["toon-3d"], 1);
  assert.equal(r.finished_a_video, 1);
  assert.equal(r.exports, 100);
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
  assert.deepEqual(got[0].slice(5), ["", "gsap", "9x16"]);
});
