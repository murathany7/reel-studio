#!/usr/bin/env node
// npx reel-studio init [dir] [--update]: copy the Reel Studio kit and its agent skills into a project.
// npx reel-studio desk [--port 4100]: open the review desk of the project in this folder.
// npx reel-studio social <connect|status|post|check>: optional, connect accounts and post finished videos.
// npx reel-studio lint <composition|folder>... [--json]: catch hidden clocks and render breakers before rendering.
// npx reel-studio usage <status|off|on>: the anonymous usage counts.
// npx reel-studio doctor: check Node, Chrome, ffmpeg and the optional tools.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [cmd, ...rest] = process.argv.slice(2);

if (cmd === "init") {
  if (process.platform === "win32") {
    console.error("reel-studio init needs bash and rsync (macOS, Linux or WSL).");
    process.exit(1);
  }
  const r = spawnSync("bash", [path.join(KIT, "scripts/init-project.sh"), KIT, ...rest, "--with-skills"], { stdio: "inherit" });
  if (r.status === 0) {
    console.log(`
Ready. Open this folder in Claude Code, Codex or GitHub Copilot (agent mode) and just say what you need, like:
  "Here's my website: https://… Make me a reel."`);
  }
  process.exit(r.status ?? 1);
}

if (cmd === "lint") {
  process.exit(spawnSync(process.execPath, [path.join(KIT, "scripts/lint.mjs"), ...rest], { stdio: "inherit" }).status ?? 1);
}

if (cmd === "usage") {
  process.exit(spawnSync(process.execPath, [path.join(KIT, "core/lib/usage.mjs"), ...rest], { stdio: "inherit" }).status ?? 1);
}

if (cmd === "doctor") {
  if (process.platform === "win32") {
    console.error("reel-studio doctor needs bash (macOS, Linux or WSL).");
    process.exit(1);
  }
  process.exit(spawnSync("bash", [path.join(KIT, "scripts/doctor.sh"), ...rest], { stdio: "inherit" }).status ?? 1);
}

if (cmd === "desk") {
  // The project's own copy, so the desk serves the project (its brands, productions and kit version)
  const server = path.resolve("desk/server.mjs");
  if (!existsSync(server)) {
    console.error("No desk/ here. Run `npx reel-studio init` in this folder first (or `--update` an older project).");
    process.exit(1);
  }
  process.exit(spawnSync(process.execPath, [server, ...rest], { stdio: "inherit" }).status ?? 1);
}

if (cmd === "social") {
  const cli = path.resolve("social/cli.mjs"); // the project's own copy, like the desk
  if (!existsSync(cli)) {
    console.error("No social/ here. Run `npx reel-studio init` in this folder first (or `--update` an older project).");
    process.exit(1);
  }
  process.exit(spawnSync(process.execPath, [cli, ...rest], { stdio: "inherit" }).status ?? 1);
}

console.log(`Reel Studio: say what you want to promote, get a finished reel. Made by your AI assistant (Claude Code, Codex, Copilot).

  npx reel-studio init [dir]           copy the kit and skills into dir (default: here) and install it
  npx reel-studio init [dir] --update  refresh core/, engines/, looks/, scripts/, desk/, social/ and skills from this version
  npx reel-studio desk [--port 4100]   optional review page: play, pin notes, send them to your agent, approve
  npx reel-studio social               optional: connect Instagram, TikTok, YouTube, X… and post finished videos
  npx reel-studio lint <page|folder>   check compositions for hidden clocks, randomness and render breakers
  npx reel-studio doctor               check Node, Chrome, ffmpeg and the optional tools
  npx reel-studio usage off            stop the anonymous usage counts (status, on)

Claude Code plugin instead:  /plugin marketplace add murathany7/reel-studio
More: https://github.com/murathany7/reel-studio`);
process.exit(cmd && cmd !== "help" && cmd !== "--help" ? 1 : 0);
