#!/usr/bin/env node
/* Sound effects for a production: find free ones, keep where each came from, and know where each one hits.
 *
 *   node scripts/sfx.mjs search "camera shutter" [--by] [--json]
 *   node scripts/sfx.mjs get    "camera shutter" <production>/audio/sfx --name shutter [--takes 2] [--by]
 *   node scripts/sfx.mjs get    --id <openverse id> <production>/audio/sfx --name shutter
 *   node scripts/sfx.mjs add    <file> <production>/audio/sfx --name click --source "own recording" --license own
 *   node scripts/sfx.mjs list   <production>/audio/sfx
 *
 * Search uses Openverse (free, no account; most sounds come from Freesound). Only CC0 sounds by default, which need no
 * credit; --by also allows CC BY, which must be credited wherever the video is published (CREDITS.md lists them).
 * NonCommercial, ShareAlike and NoDerivatives are never used: ads are commercial.
 *
 * Each sound is saved as a 48 kHz WAV with its peak at -3 dB, so `volume` means the same for every file. index.json
 * records its source and licence, and `hit`: the second of its first strong transient. scripts/mix_audio.py uses it to
 * land the hit on the picture (`peak`, its loudest moment, for a riser) (Studio.sfx in the composition → render.mjs sfx → "sfx" in cues.json).
 * Several takes under one name are rotated, so a repeated sound doesn't repeat exactly.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const API = process.env.OPENVERSE_API || "https://api.openverse.org/v1/audio/";
const HEADERS = { "user-agent": "reel-studio-sfx" };
const MAX_SECONDS = 15, MAX_BYTES = 20e6;

const [cmd, ...rest] = process.argv.slice(2);
const opt = {}, pos = [];
const FLAGS = new Set(["by", "json"]);
for (let i = 0; i < rest.length; i++) {
  if (!rest[i].startsWith("--")) { pos.push(rest[i]); continue; }
  const k = rest[i].slice(2);
  if (FLAGS.has(k)) opt[k] = true;
  else if (rest[i + 1] === undefined) die(`--${k} needs a value`);
  else opt[k] = rest[++i];
}

function die(msg) { console.error(msg); process.exit(1); }
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function get(url) {
  const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30_000) });
  if (r.status === 429) die("Openverse is rate limited right now (20 searches a minute, 200 a day): try again later.");
  if (!r.ok) die(`${new URL(url).host} answered ${r.status}`);
  return r;
}

const allowed = (license) => license === "cc0" || (opt.by && license === "by");
const pick = (s) => ({
  id: s.id, title: s.title, creator: s.creator || "unknown", license: s.license, licenseUrl: s.license_url,
  page: s.foreign_landing_url, url: s.url, seconds: s.duration ? s.duration / 1000 : null,
  attribution: s.attribution,
});

async function search(query) {
  const u = new URL(API);
  u.search = new URLSearchParams({ q: query, license: opt.by ? "cc0,by" : "cc0", page_size: "20" });
  const { results = [] } = await (await get(u)).json();
  // Openverse's relevance order, checked again for licence; short sounds first (an effect is rarely over 4 s)
  const ok = results.filter((s) => allowed(s.license) && !(s.duration > MAX_SECONDS * 1000)).map(pick);
  return [...ok.filter((s) => (s.seconds ?? 0) <= 4), ...ok.filter((s) => s.seconds > 4)];
}

function ffmpeg(args, encoding) {
  const r = spawnSync("ffmpeg", ["-hide_banner", ...args], { encoding, maxBuffer: 1 << 28 });
  if (r.error) die(`ffmpeg: ${r.error.message}`);
  if (r.status !== 0) die(`ffmpeg could not read the sound: ${String(r.stderr).trim().split("\n").pop()}`);
  return r;
}

/** Second of the first strong transient: the first 5 ms window where the level climbs by at least half of the
 *  steepest climb in the file. The loudest moment is not used: in a long boom it comes well after the hit. */
export function findHit(samples, rate) {
  const w = Math.round(rate * 0.005), n = Math.floor(samples.length / w);
  if (n < 2) return 0;
  const env = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i * w; j < (i + 1) * w; j++) s += samples[j] * samples[j];
    env[i] = Math.sqrt(s / w);
  }
  let steepest = 0;
  const climb = env.map((e, i) => {
    const before = Math.min(env[i - 1] ?? 0, env[i - 2] ?? 0, env[i - 3] ?? 0);
    const c = Math.max(0, e - before);
    steepest = Math.max(steepest, c);
    return c;
  });
  if (!steepest) return 0;
  const first = climb.findIndex((c) => c >= steepest * 0.5);
  return +((first * w) / rate).toFixed(3);
}

/** Second of the loudest 20 ms: where a riser arrives. */
export function findPeak(samples, rate) {
  const w = Math.round(rate * 0.02);
  let best = -1, at = 0;
  for (let i = 0; i + w <= samples.length; i += w) {
    let s = 0;
    for (let j = i; j < i + w; j++) s += samples[j] * samples[j];
    if (s > best) { best = s; at = i; }
  }
  return +(at / rate).toFixed(3);
}

function store(src, dir, name, record) {
  mkdirSync(dir, { recursive: true });
  const indexFile = path.join(dir, "index.json");
  const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, "utf8")) : {};
  const takes = (index[name] ??= []);
  if (takes.some((t) => t.source === record.source && t.sha1 === record.sha1)) { console.log(`${name}: already here`); return; }
  let n = 1;
  while (existsSync(path.join(dir, `${name}-${n}.wav`)) || takes.some((t) => t.file === `${name}-${n}.wav`)) n++;
  const file = `${name}-${n}.wav`;
  const probe = String(ffmpeg(["-i", src, "-af", "volumedetect", "-f", "null", "-"], "utf8").stderr);
  const peak = parseFloat(/max_volume: (-?[\d.]+) dB/.exec(probe)?.[1] ?? "NaN");
  if (!Number.isFinite(peak) || peak < -60) die(`${name}: the file is silent`);
  ffmpeg(["-loglevel", "error", "-y", "-i", src, "-map", "0:a:0", "-af", `volume=${(-3 - peak).toFixed(2)}dB`, "-ar", "48000", "-ac", "2",
    "-map_metadata", "-1", "-fflags", "+bitexact", path.join(dir, file)]);
  const raw = ffmpeg(["-loglevel", "error", "-i", path.join(dir, file), "-ac", "1", "-f", "f32le", "-"]).stdout;
  const samples = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3)));
  takes.push({ file, seconds: +(samples.length / 48000).toFixed(3), hit: findHit(samples, 48000), peak: findPeak(samples, 48000), ...record });
  writeFileSync(indexFile, JSON.stringify(index, null, 2) + "\n");
  writeCredits(dir, index);
  console.log(`${path.join(dir, file)}  (${takes.at(-1).seconds}s, hits at ${takes.at(-1).hit}s, ${record.license})`);
}

function writeCredits(dir, index) {
  const all = Object.entries(index).flatMap(([name, takes]) => takes.map((t) => ({ name, ...t })));
  const must = all.filter((t) => t.license === "by");
  writeFileSync(path.join(dir, "CREDITS.md"), ["# Sound effects: where they came from", "",
    must.length ? "**Must be credited wherever the video is published:**\n\n" + must.map((t) => `- ${t.attribution || `"${t.title}" by ${t.creator}, CC BY, ${t.source}`}`).join("\n")
      : "Nothing here has to be credited.",
    "", "| File | Sound | By | Licence | Source |", "|---|---|---|---|---|",
    ...all.map((t) => `| ${[t.file, t.title || t.name, t.creator || "", t.license, t.source].map((c) => String(c).replaceAll("|", "\\|").replace(/\s+/g, " ")).join(" | ")} |`), ""].join("\n"));
}

const sha1 = (b) => createHash("sha1").update(b).digest("hex").slice(0, 16);

async function main() {
  if (cmd === "search" && pos[0]) {
    const found = await search(pos.join(" "));
    if (opt.json) return console.log(JSON.stringify(found, null, 2));
    if (!found.length) die(`Nothing free for "${pos.join(" ")}". Name the thing itself: "glass shatter", not "dramatic sound".`);
    for (const s of found) console.log(`${s.id}  ${s.seconds?.toFixed(1) ?? "?"}s  ${s.license}  ${s.title} (${s.creator})\n    ${s.page}`);
  } else if (cmd === "get" && (opt.id ? pos.length === 1 : pos.length === 2)) {
    const dir = pos.at(-1), name = slug(opt.name || pos[0]);
    if (opt.id && !opt.name) die("--id needs --name");
    if (opt.id && !/^[0-9a-f-]{36}$/i.test(opt.id)) die("--id is not an Openverse id");
    let found = opt.id ? [pick(await (await get(new URL(`${opt.id}/`, API))).json())] : await search(pos[0]);
    const refused = opt.id && !allowed(found[0].license) && found[0].license;
    if (refused) die(`That sound is ${refused}${refused === "by" ? ": pass --by to use it, and credit it when you publish" : ", which can't be used in an ad"}.`);
    found = found.slice(0, Math.max(1, parseInt(opt.takes ?? 1, 10) || 1));
    if (!found.length) die(`Nothing free for "${pos[0]}". Try another word, --by, or record it.`);
    for (const s of found) {
      const bytes = Buffer.from(await (await get(s.url)).arrayBuffer());
      if (bytes.length > MAX_BYTES) die(`${s.title}: over ${MAX_BYTES / 1e6} MB`);
      const tmp = mkdtempSync(path.join(tmpdir(), "sfx-"));
      try {
        writeFileSync(path.join(tmp, "in"), bytes);
        store(path.join(tmp, "in"), dir, name, { title: s.title, creator: s.creator, license: s.license, source: s.page,
          download: s.url, attribution: s.attribution, sha1: sha1(bytes) });
      } finally { rmSync(tmp, { recursive: true, force: true }); }
    }
  } else if (cmd === "add" && pos.length === 2) {
    if (!opt.name || !opt.source || !opt.license) die("add needs --name, --source (where it came from) and --license (own, cc0, by…)");
    if (/\b(nc|sa|nd)\b/i.test(opt.license)) die(`${opt.license} sounds can't be used in an ad`);
    if (!existsSync(pos[0])) die(`${pos[0]}: not found`);
    store(pos[0], pos[1], slug(opt.name), { title: opt.title || path.basename(pos[0]), creator: opt.creator || "", license: opt.license.toLowerCase().replace(/^cc[ -]by$/, "by"),
      source: opt.source, sha1: sha1(readFileSync(pos[0])) });
  } else if (cmd === "list" && pos[0]) {
    const f = path.join(pos[0], "index.json");
    if (!existsSync(f)) die(`${pos[0]} has no sounds yet`);
    for (const [name, takes] of Object.entries(JSON.parse(readFileSync(f, "utf8")))) {
      for (const t of takes) console.log(`${name}  ${t.file}  ${t.seconds}s, hits at ${t.hit}s  ${t.license}  ${t.source}`);
    }
  } else die("usage: sfx.mjs search <what> | get <what> <dir> --name n [--takes 2] [--by] | add <file> <dir> --name n --source s --license l | list <dir>");
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) await main();
