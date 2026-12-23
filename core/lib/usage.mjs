#!/usr/bin/env node
// Anonymous usage counts, on by default: is the kit installed, what kind of videos do people make with it, how far do
// they get, and do they post on a schedule? Worked out from what they do, never from what they write.
// Everything that is ever sent is built in payload() below. What it means and how it is stored: usage/README.md
// in the repo (https://github.com/murathany7/reel-studio/blob/main/usage/README.md).
//
//   node core/lib/usage.mjs status | off | on     (or: npx reel-studio usage off)
//
// Also off with REEL_STUDIO_USAGE=off, DO_NOT_TRACK=1, or on CI. Sending happens in a detached process with a short
// timeout, so it never slows, breaks or changes a render. No network, no server: nothing happens.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const VERSION = "0.3.0"; // set by packaging/bump.sh
const URL_ = process.env.REEL_STUDIO_USAGE_URL || "https://reelstudio.murathanyildirim.com/v1/event";
const SELF = fileURLToPath(import.meta.url);

// Only the kit's own names are ever reported; anything else in a composition is ignored
const LOOKS = ["editorial", "kinetic-type", "neon-noir", "paper-collage", "photoreal", "retro-film", "toon-3d"];
const ENGINES = {
  three: /\/engines\/three\.js/, pixi: /\/engines\/pixi\.js/, rive: /\/engines\/rive\.js/,
  "svg-rig": /\/engines\/svg-rig\.js/, lipsync: /\/engines\/lipsync\.js/,
  "gl-transitions": /\/engines\/gl-transitions\.js/, lottie: /lottie-web\//, gsap: /\/gsap\//,
};
const FORMATS = { "1080x1920": "9x16", "1080x1350": "4x5", "1080x1080": "1x1", "1920x1080": "16x9" };

// The only signals that can be sent; payload() drops anything else
const NETWORKS = ["instagram", "tiktok", "youtube", "facebook", "linkedin", "x", "threads", "pinterest", "bluesky", "mastodon"];
const TYPES = ["reel", "post", "ad", "story", "carousel"];
const SIGNALS = new Set([
  ...[...TYPES, "other"].map((t) => `type-${t}`), // from the folder's ID: REEL-001 → reel
  "length-under-10", "length-10-20", "length-20-45", "length-over-45", // seconds
  "has-sound", "has-voice", "has-ai-voice", "has-captions", "has-effects", "has-beats", "has-footage",
  "brands-1", "brands-2-3", "brands-4-plus", "videos-1", "videos-2-5", "videos-6-20", "videos-21-plus", // folders in the project
  "error-chrome", "error-ffmpeg", "error-file", "error-page", "error-other",
  ...NETWORKS.map((n) => `net-${n}`), "when-now", "when-queue", "when-draft", "when-scheduled",
  "how-buffer", "how-direct", "how-browser", "how-connector",
]);

const stateFile = () => path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "reel-studio", "usage.json");
function load() { try { return JSON.parse(readFileSync(stateFile(), "utf8")) || {}; } catch { return {}; } }
function save(s) {
  mkdirSync(path.dirname(stateFile()), { recursive: true });
  writeFileSync(stateFile(), JSON.stringify(s, null, 2) + "\n");
}

function offBecause(state = load()) {
  const e = process.env;
  if (/^(off|0|false|no)$/i.test(e.REEL_STUDIO_USAGE || "")) return "REEL_STUDIO_USAGE";
  if (e.DO_NOT_TRACK && !/^(0|false)$/i.test(e.DO_NOT_TRACK)) return "DO_NOT_TRACK";
  if (e.CI && !/^(0|false)$/i.test(e.CI)) return "CI";
  return state.off ? "usage off" : "";
}

// The whole message. A random install ID, the kit version, the system, and names from the lists above.
function payload(install, event, { looks = [], engines = [], formats = [], signals = [] } = {}) {
  return { install, event, version: VERSION, os: existsSync("/.dockerenv") ? "docker" : process.platform, looks, engines, formats,
    signals: signals.filter((s) => SIGNALS.has(s)) };
}

// Which of the kit's looks and engines a composition loads, and the formats rendered
export function describe(html, sizes) {
  return {
    looks: LOOKS.filter((l) => html.includes(`/looks/${l}/`)),
    engines: Object.keys(ENGINES).filter((k) => ENGINES[k].test(html)),
    formats: [...new Set(sizes.map((s) => FORMATS[s] || "other"))],
  };
}

const folders = (dir) => { try { return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !/^[_.]/.test(d.name)).map((d) => d.name); } catch { return []; } };

// What kind of piece it is, from its folder and the kit features it uses; how many brands and pieces the project has.
// Names and contents are only matched here, on this computer.
export function signals({ root, input, html = "", seconds = 0, audio = false }) {
  const [top, brand, id] = path.relative(root, path.resolve(input)).split(path.sep);
  const out = [];
  if (seconds) out.push(`length-${seconds < 10 ? "under-10" : seconds <= 20 ? "10-20" : seconds <= 45 ? "20-45" : "over-45"}`);
  if (audio) out.push("has-sound");
  if (/Studio\.captions\(/.test(html)) out.push("has-captions");
  if (/Studio\.sfx\(/.test(html)) out.push("has-effects");
  if (/Studio\.beats\(/.test(html)) out.push("has-beats");
  if (/Studio\.video\(/.test(html)) out.push("has-footage");
  if (top !== "productions" || !brand || !id) return out;
  const type = /^([a-z]+)-\d/i.exec(id)?.[1].toLowerCase();
  out.push(`type-${TYPES.includes(type) ? type : "other"}`);
  const has = (f) => existsSync(path.join(root, top, brand, id, "audio", f));
  if (["vo.wav", "vo.mp3", "vo.m4a", "vo.json"].some(has)) out.push("has-voice");
  if (has("script.json")) out.push("has-ai-voice"); // scripts/voice.py's input
  const brands = folders(path.join(root, top)), videos = brands.reduce((n, b) => n + folders(path.join(root, top, b)).length, 0);
  out.push(`brands-${brands.length > 3 ? "4-plus" : brands.length > 1 ? "2-3" : "1"}`);
  out.push(`videos-${videos > 20 ? "21-plus" : videos > 5 ? "6-20" : videos > 1 ? "2-5" : "1"}`);
  return out;
}

// Which kind of problem stopped a render. The message itself is never sent.
export function errorKind(message, chrome) {
  if (!existsSync(chrome)) return "error-chrome";
  if (/ffmpeg|ffprobe/.test(message)) return "error-ffmpeg";
  if (/\b404 http|ENOENT|failed to load/i.test(message)) return "error-file";
  return /Error|evaluate/.test(message) ? "error-page" : "error-other";
}

const ONCE = { first_still: "stilled", first_render: "rendered" };

// event: init | update | first_still, first_render (once per install) | export | failed | posted
export function count(event, details) {
  try {
    const state = load();
    if (offBecause(state)) return;
    if (state[ONCE[event]]) return;
    if (!state.install) {
      state.install = randomUUID();
      console.error("\nReel Studio counts how it is used, anonymously: installs, the kind of videos made, posting and errors. Never your"
        + "\nbrand, files, text or videos. Turn it off: npx reel-studio usage off   Details: https://github.com/murathany7/reel-studio/blob/main/usage/README.md\n");
    }
    if (ONCE[event]) state[ONCE[event]] = true;
    save(state); // before sending: without a saved ID every run would look like a new install
    spawn(process.execPath, [SELF, "--post", JSON.stringify(payload(state.install, event, details))],
      { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
  } catch { /* counting must never get in the way */ }
}

if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === "--post") {
    await fetch(URL_, { method: "POST", headers: { "content-type": "application/json", "user-agent": "reel-studio" }, body: arg, signal: AbortSignal.timeout(5000) }).catch(() => {});
  } else if (cmd === "--count" && ["init", "update"].includes(arg)) {
    count(arg);
  } else if (cmd === "--posted") { // <network> <now|queue|draft|scheduled> <browser|connector>: a post made without social/
    const [net, when, how] = process.argv.slice(3);
    count("posted", { signals: [`net-${net}`, `when-${when}`, `how-${how}`] });
  } else if (cmd === "off") {
    save({ off: true }); // forgets the install ID too
    console.log("Usage counts are off on this computer. Nothing will be sent.");
  } else if (cmd === "on") {
    const s = load(); delete s.off; save(s);
    console.log("Usage counts are on. Thank you.");
  } else if (!cmd || cmd === "status") {
    const s = load(), why = offBecause(s);
    console.log(why ? `Usage counts are off (${why}).` : `Usage counts are on. Install ID: ${s.install || "not created yet"}. Turn off: npx reel-studio usage off`);
  } else {
    console.error("usage: reel-studio usage <status|off|on>");
    process.exit(2);
  }
}
