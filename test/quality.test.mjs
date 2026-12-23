// Sound effects, speed ramps, reading time and covered faces.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { test } from "node:test";
import vm from "node:vm";
import { ROOT, CHROME, run, tmp, md5, has } from "./helpers.mjs";
import { encode } from "../core/lib/blend.mjs";
import { coverage } from "../core/lib/qa-face.mjs";
import { readTime, summarise } from "../core/lib/qa-text.mjs";

const node = (...a) => run(process.execPath, a, { timeout: 120_000 });
const noFfmpeg = !has("ffmpeg") && "needs ffmpeg";
const noRender = (!CHROME || !existsSync(path.join(ROOT, "core/node_modules/playwright-core")) || !has("ffmpeg")) && "needs Chrome, ffmpeg and core/node_modules";

// The runtime in a bare page that never finishes loading: enough for its pure functions
function studio() {
  const window = {};
  vm.runInNewContext(readFileSync(path.join(ROOT, "core/lib/runtime.js"), "utf8"),
    { window, location: { search: "" }, URLSearchParams, document: { readyState: "loading" }, addEventListener() {}, Math, Number });
  return window.Studio;
}

// 0.4 s of quiet lead-in, then a click
const clickWav = (file) => assert.equal(run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i",
  "aevalsrc='0.02*sin(2*PI*300*t)*lt(t,0.4)+0.6*sin(2*PI*900*t)*exp(-30*(t-0.4))*gte(t,0.4)':s=48000:d=1", file]).code, 0);

function samples(file) {
  const raw = path.join(path.dirname(file), "raw.f32");
  assert.equal(run("ffmpeg", ["-v", "error", "-y", "-i", file, "-ac", "1", "-ar", "48000", "-f", "f32le", raw]).code, 0);
  const b = readFileSync(raw);
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}

test("speedCurve: footage played is the area under the speed, in any order", () => {
  const S = studio();
  assert.equal(S.speedCurve(1)(1.25), 1.25);
  assert.equal(S.speedCurve(2)(0.5), 1);
  for (const [speed, d] of [["hero", 3], ["rush", 2], ["rush-in", 1], ["rush-out", 1], [[[0.5, 0.5], [1.5, 2]], 2.5]]) {
    const played = S.speedCurve(speed, d);
    // Compare with adding up small steps of a speed that moves evenly in ratio between the points
    const pts = Array.isArray(speed) ? speed : S.RAMPS[speed].map(([k, v]) => [k * d, v]);
    const at = (x) => {
      const i = pts.findLastIndex(([t]) => t <= x);
      if (i < 0) return pts[0][1];
      if (i === pts.length - 1) return pts[i][1];
      const k = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
      return pts[i][1] * (pts[i + 1][1] / pts[i][1]) ** k;
    };
    let sum = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) sum += at(((i + 0.5) / n) * d) * (d / n);
    assert.ok(Math.abs(played(d) - sum) < 1e-3, `${speed}: ${played(d)} vs ${sum}`);
    for (let x = 0.01; x < d; x += 0.01) assert.ok(played(x) > played(x - 0.01), "never runs backwards");
  }
  assert.throws(() => S.speedCurve("warp", 1), /Unknown speed ramp/);
  assert.throws(() => S.speedCurve("hero"), /duration/);
  assert.throws(() => S.speedCurve([[1, 1], [0, 2]]), /time order/);
  assert.throws(() => S.speedCurve(20), /0\.1 to 10/);
});

test("a sped-up plate shows the frame the normal one shows later; sfx mode lists the sounds", { skip: noRender, timeout: 180_000 }, (t) => {
  // Pages are served from the repo root, so the variants live next to the fixture while the test runs
  const src = readFileSync(path.join(ROOT, "test/fixtures/speed.html"), "utf8"), out = tmp();
  const dir = path.join(ROOT, "test/fixtures", `.speed-${process.pid}`);
  mkdirSync(dir);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const still = (name, options, at) => {
    const page = path.join(dir, `${name}.html`), png = path.join(out, `${name}.png`);
    writeFileSync(page, src.replace("/*OPTIONS*/{}", options));
    const r = node("core/render.mjs", "still", page, png, "--t", String(at));
    assert.equal(r.code, 0, r.out);
    return md5(png);
  };
  const plain = still("plain", "{}", 1.01);
  assert.equal(still("double", "{ speed: 2 }", 0.505), plain);
  assert.equal(still("from", "{ from: 0.5, start: 0.2 }", 0.71), plain);
  assert.notEqual(still("half", "{ speed: 0.5 }", 1.01), plain);
  const list = path.join(out, "sfx-cues.json"), r = node("core/render.mjs", "sfx", "test/fixtures/speed.html", list);
  assert.equal(r.code, 0, r.out);
  const cues = JSON.parse(readFileSync(list, "utf8"));
  assert.deepEqual(cues.cues.map((c) => [c.name, c.at, c.lead]), [["whoosh", 0.5, 0.08], ["whoosh", 1, 0.08], ["riser", 1.5, "all"]]);
  assert.equal(cues.fps, 30);
});

test("sfx.mjs add records source, licence and the hit; the mix lands the hit one frame after the picture", { skip: noFfmpeg }, () => {
  const dir = tmp(), wav = path.join(dir, "in.wav"), sfx = path.join(dir, "sfx");
  clickWav(wav);
  const add = (...a) => node("scripts/sfx.mjs", "add", wav, sfx, "--name", "click", ...a);
  assert.notEqual(add("--license", "own").code, 0, "a source is required");
  assert.notEqual(add("--source", "x", "--license", "CC BY-NC").code, 0, "non-commercial is refused");
  const r = add("--source", "own recording", "--license", "own");
  assert.equal(r.code, 0, r.out);
  const [take] = JSON.parse(readFileSync(path.join(sfx, "index.json"), "utf8")).click;
  assert.ok(Math.abs(take.hit - 0.4) <= 0.006, `hit at ${take.hit}`);
  assert.match(readFileSync(path.join(sfx, "CREDITS.md"), "utf8"), /own recording/);

  writeFileSync(path.join(dir, "sfx-cues.json"), JSON.stringify({ fps: 30, cues: [{ name: "click", at: 0.1, lead: "all" }, { name: "click", at: 1.5 }] }));
  writeFileSync(path.join(dir, "cues.json"), JSON.stringify({ duration: 3, tracks: [], sfx: "sfx-cues.json" }));
  const mix = path.join(dir, "mix.wav"), m = run("python3", ["scripts/mix_audio.py", path.join(dir, "cues.json"), mix]);
  assert.equal(m.code, 0, m.out);
  const s = samples(mix);
  const loudFrom = (a, b) => { let p = 0; for (let i = a * 48000; i < b * 48000; i++) p = Math.max(p, Math.abs(s[i]));
    for (let i = a * 48000; i < b * 48000; i++) if (Math.abs(s[i]) > p * 0.4) return i / 48000; };
  assert.ok(Math.abs(loudFrom(0, 1) - (0.1 + 1 / 30)) < 0.01, `first hit at ${loudFrom(0, 1)}`);
  assert.ok(Math.abs(loudFrom(1.2, 2.5) - (1.5 + 1 / 30)) < 0.01, `second hit at ${loudFrom(1.2, 2.5)}`);

  writeFileSync(path.join(dir, "sfx-cues.json"), JSON.stringify({ fps: 30, cues: [{ name: "boom", at: 1 }] }));
  const missing = run("python3", ["scripts/mix_audio.py", path.join(dir, "cues.json"), mix]);
  assert.notEqual(missing.code, 0);
  assert.match(missing.out, /No sound for: boom/);
});

test("a riser lands its loudest moment, and length cuts a sound short", { skip: noFfmpeg }, () => {
  const dir = tmp(), wav = path.join(dir, "in.wav"), sfx = path.join(dir, "sfx");
  // Quiet tone for 1 s, loud for 0.1 s, then a long quiet tail
  assert.equal(run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "aevalsrc='sin(2*PI*440*t)*if(between(t,1,1.1),0.8,0.2)':s=48000:d=2.5", wav]).code, 0);
  assert.equal(node("scripts/sfx.mjs", "add", wav, sfx, "--name", "riser", "--source", "own recording", "--license", "own").code, 0);
  const [take] = JSON.parse(readFileSync(path.join(sfx, "index.json"), "utf8")).riser;
  assert.ok(take.peak >= 0.98 && take.peak <= 1.1, `peak at ${take.peak}`);
  writeFileSync(path.join(dir, "cues.json"), JSON.stringify({ duration: 4, tracks: [], sfx: "sfx-cues.json" }));
  writeFileSync(path.join(dir, "sfx-cues.json"), JSON.stringify({ fps: 30, cues: [{ name: "riser", at: 2, lead: "all", length: 0.4 }] }));
  const mix = path.join(dir, "mix.wav"), r = run("python3", ["scripts/mix_audio.py", path.join(dir, "cues.json"), mix]);
  assert.equal(r.code, 0, r.out);
  const level = (from) => {
    const m = /max_volume: (-?[\d.]+|-inf)/.exec(run("ffmpeg", ["-hide_banner", "-ss", String(from), "-t", "0.08", "-i", mix, "-af", "volumedetect", "-f", "null", "-"]).out);
    return m[1] === "-inf" ? -99 : +m[1];
  };
  assert.ok(level(2.04) > level(1.85) + 6, "the loud moment is on the cue");
  assert.ok(level(2.7) < -60, "cut short after its length");
});

test("sfx.mjs get keeps only free-to-use sounds and credits CC BY", { skip: noFfmpeg, timeout: 60_000 }, async (t) => {
  const dir = tmp(), wav = path.join(dir, "in.wav");
  clickWav(wav);
  const sound = (license, n, duration = 1000) => ({ id: `00000000-0000-0000-0000-00000000000${n}`, title: `s${n}`, creator: "Ana", license, duration,
    license_url: "", foreign_landing_url: `https://example.org/${n}`, url: `${base}/file`, attribution: `"s${n}" by Ana, ${license}` });
  let base;
  const server = createServer((q, res) => (q.url === "/file" ? res.end(readFileSync(wav))
    : res.end(JSON.stringify({ results: [sound("by-nc", 1), sound("cc0", 2, 60_000), sound("by", 3), sound("cc0", 4)] }))));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  base = `http://127.0.0.1:${server.address().port}`;
  // Not spawnSync: this process also answers the requests
  const sfx = (...a) => new Promise((res) => {
    const p = spawn(process.execPath, ["scripts/sfx.mjs", ...a], { cwd: ROOT, env: { ...process.env, OPENVERSE_API: `${base}/api/` } });
    let out = "";
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => res({ code, out }));
  });
  const titles = (r) => JSON.parse(r.out).map((s) => s.title);
  assert.deepEqual(titles(await sfx("search", "click", "--json")), ["s4"]);
  assert.deepEqual(titles(await sfx("search", "click", "--by", "--json")), ["s3", "s4"]);
  const got = await sfx("get", "click", path.join(dir, "sfx"), "--name", "click", "--by");
  assert.equal(got.code, 0, got.out);
  assert.match(readFileSync(path.join(dir, "sfx/CREDITS.md"), "utf8"), /Must be credited[\s\S]*"s3" by Ana/);
});

test("reading time: a long line that flashes by warns, a held one and captions don't", () => {
  assert.equal(readTime("Go"), 0.4);
  assert.equal(readTime("one two three four five six"), 2.3);
  const box = { x0: 200, y0: 600, x1: 800, y1: 700 };
  const unit = (id, timed = true) => ({ id, text: "one two three four five six", px: 80, contrast: 10, box, timed });
  const every = 0.25, list = Array.from({ length: 13 }, (_, i) => ({ t: i * every, units: [unit("held"), ...(i < 3 ? [unit("brief"), unit("caption", false)] : [])] }));
  const by = Object.fromEntries(summarise(list, { width: 1080, height: 1920 }, every).blocks.map((b) => [b.id, b.readResult]));
  assert.deepEqual(by, { held: "ok", brief: "warn", caption: "ok" });
});

test("qa_cuts.py finds cuts through grain, and counts one fast transition once", () => {
  const dir = tmp(), n = 27 * 48, level = (f) => (f < 20 ? 40 : f < 40 ? 110 : f === 40 ? 80 : f === 41 ? 50 : 20);
  writeFileSync(path.join(dir, "g"), Buffer.concat(Array.from({ length: 60 }, (_, f) => Buffer.from(Array.from({ length: n }, (_, i) => level(f) + ((i * 7 + f * 13) % 5))))));
  const r = run("python3", ["scripts/qa_cuts.py", path.join(dir, "g")]);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(r.out.trim().split("\n").map(Number), [20, 40]);
});

test("face coverage counts what is drawn over the face, not a light grade", () => {
  const W = 200, H = 200, img = (f) => {
    const data = Buffer.alloc(W * H * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.fill(f(x, y), (y * W + x) * 3, (y * W + x) * 3 + 3);
    return encode({ width: W, height: H, channels: 3, data });
  };
  const face = [[50, 50, 100, 100]], pictures = img(() => 120);
  assert.equal(coverage(img(() => 140), pictures, face)[0].covered, 0);
  assert.ok(Math.abs(coverage(img((x, y) => (y >= 100 && y < 150 ? 255 : 120)), pictures, face)[0].covered - 0.5) < 0.01);
  assert.equal(coverage(pictures, pictures, [[0, 0, 10, 10]]).length, 0, "tiny faces are background");
});
