// `reel-studio lint` (scripts/lint.mjs) and `reel-studio doctor` (scripts/doctor.sh).
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ROOT, run, tmp } from "./helpers.mjs";

const cli = (...a) => run(process.execPath, [path.join(ROOT, "bin/reel-studio.mjs"), ...a]);

test("every composition in the repo lints clean", () => {
  const r = cli("lint", "examples", "looks", "productions");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, / 0 errors, 0 warnings/);
});

test("lint finds hidden clocks, randomness, CSS motion and autoplay, and honours lint-ignore", () => {
  const r = cli("lint", "test/fixtures/lint-bad", "--json");
  assert.equal(r.code, 1, r.out);
  const { problems } = JSON.parse(r.out);
  const got = problems.map((p) => `${path.basename(p.file)}:${p.line} ${p.rule}`).sort();
  assert.deepEqual(got, [
    "clock.js:1 clock", "index.html:12 timer", "index.html:3 css-animation", "index.html:4 autoplay",
    "index.html:4 remote", "index.html:9 random",
  ].sort());
  assert.equal(problems.find((p) => p.rule === "remote").level, "warn");
});

test("lint flags a page without the Studio clock, and bad arguments", () => {
  const page = path.join(tmp(), "plain.html");
  writeFileSync(page, "<!doctype html><p>hi</p>\n");
  const r = cli("lint", page, "--json");
  assert.equal(r.code, 1, r.out);
  assert.deepEqual(JSON.parse(r.out).problems.map((p) => p.rule), ["no-setup", "no-runtime", "no-stage"]);
  assert.equal(cli("lint").code, 2);
  assert.equal(cli("lint", "no/such/file.html").code, 2);
});

test("doctor lists the tools", { skip: process.platform === "win32" }, () => {
  const r = cli("doctor");
  assert.ok(r.code === 0 || r.code === 1, r.out);
  assert.match(r.out, /Tools:/);
  assert.match(r.out, /ffmpeg/);
  assert.match(r.out, /Chrome/);
});
