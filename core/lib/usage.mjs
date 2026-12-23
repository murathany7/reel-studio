#!/usr/bin/env node
// Anonymous usage counts, on by default: is the kit installed, and do people finish videos with it?
// Everything that is ever sent is built in payload() below. What it means and how it is stored: usage/README.md
// in the repo (https://github.com/murathany7/reel-studio/blob/main/usage/README.md).
//
//   node core/lib/usage.mjs status | off | on     (or: npx reel-studio usage off)
//
// Also off with REEL_STUDIO_USAGE=off, DO_NOT_TRACK=1, or on CI. Sending happens in a detached process with a short
// timeout, so it never slows, breaks or changes a render. No network, no server: nothing happens.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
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
function payload(install, event, { looks = [], engines = [], formats = [] } = {}) {
  return { install, event, version: VERSION, os: existsSync("/.dockerenv") ? "docker" : process.platform, looks, engines, formats };
}

// Which of the kit's looks and engines a composition loads, and the formats rendered
export function describe(html, sizes) {
  return {
    looks: LOOKS.filter((l) => html.includes(`/looks/${l}/`)),
    engines: Object.keys(ENGINES).filter((k) => ENGINES[k].test(html)),
    formats: [...new Set(sizes.map((s) => FORMATS[s] || "other"))],
  };
}

// event: init | update | first_render (once per install) | export
export function count(event, details) {
  try {
    const state = load();
    if (offBecause(state)) return;
    if (event === "first_render" && state.rendered) return;
    if (!state.install) {
      state.install = randomUUID();
      console.error("\nReel Studio counts installs and finished videos anonymously, to see what gets used. Never your brand, files,"
        + "\ntext or videos. Turn it off: npx reel-studio usage off   Details: https://github.com/murathany7/reel-studio/blob/main/usage/README.md\n");
    }
    if (event === "first_render") state.rendered = true;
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
