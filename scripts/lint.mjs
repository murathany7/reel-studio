#!/usr/bin/env node
// Lint a composition before rendering: catches what makes two renders of a frame differ (rule 5 in AGENTS.md,
// engines/README.md "Determinism") and what breaks a render outright, without opening Chrome.
//   node scripts/lint.mjs <composition.html | folder>... [--json]
// A folder lints every page under it that loads core/lib/runtime.js. Checks the page's inline scripts and styles, and the local
// scripts it loads (not the kit's own /core/ and /engines/, which are tested). Exit 1 on any error.
// Silence one line with a comment containing `lint-ignore` (say why on the same line).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const RULES = [
  // [id, level, applies to, regex, message]
  ["clock", "error", "js", /\b(?:Date\.now|performance\.now)\s*\(|\bnew Date\s*\(\s*\)/, "reads the wall clock: derive it from t (Studio.onSeek(t => …))"],
  ["random", "error", "js", /\bMath\.random\s*\(|\bgsap\.utils\.random\s*\(/, "unseeded randomness: use Studio.random(seed)"],
  ["timer", "error", "js", /\b(?:setTimeout|setInterval|requestAnimationFrame)\s*\(/, "a hidden clock: put the motion on Studio.tl or Studio.onSeek"],
  ["mixer-delta", "error", "js", /\.update\s*\(\s*(?:delta|dt|clock\.getDelta\(\))\s*\)/, "advances by elapsed time: seek to t (mixer.setTime(t))"],
  ["video-play", "error", "js", /\.play\s*\(\s*\)/, "plays media in real time: let the runtime seek it (Studio.video / plates)"],
  ["css-animation", "error", "css", /(?:^|[;{\s])animation(?:-name)?\s*:\s*(?!\s|none\b)/, "a CSS animation runs on its own clock: animate with GSAP on Studio.tl"],
  ["css-transition", "error", "css", /(?:^|[;{\s])transition\s*:\s*(?!\s|none\b)/, "a CSS transition runs on its own clock: animate with GSAP on Studio.tl"],
  ["autoplay", "error", "html", /<(?:video|audio)\b[^>]*\bautoplay\b/i, "autoplay plays in real time: the runtime seeks media itself"],
  ["remote", "warn", "html", /\b(?:src|href)\s*=\s*["']https?:\/\/|url\(\s*["']?https?:\/\//i, "loads from the network at render time: download it into the production (refs/ or composition/)"],
];

const lineOf = (text, i) => text.slice(0, i).split("\n").length;

function lintText(text, kind, file, offsetLine, out) {
  const lines = text.split("\n");
  lines.forEach((line, n) => {
    if (/lint-ignore/.test(line)) return;
    const code = kind === "js" ? line.replace(/\/\/.*$/, "") : line;
    for (const [id, level, applies, re, msg] of RULES) {
      if (applies !== kind) continue;
      if (re.test(code)) out.push({ file, line: offsetLine + n, level, rule: id, message: msg });
    }
  });
}

function lintPage(file) {
  const out = [];
  const html = readFileSync(file, "utf8");
  const dir = path.dirname(file);
  lintText(html, "html", file, 1, out);

  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const [, attrs, body] = m;
    if (/type\s*=\s*["'](?:importmap|application\/(?:ld\+)?json)["']/i.test(attrs)) continue;
    const src = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
    if (src) {
      if (/^(?:https?:)?\/\//.test(src) || /^\/(?:core|engines|looks)\//.test(src)) continue;
      const local = src.startsWith("/") ? null : path.resolve(dir, src.split(/[?#]/)[0]);
      if (local && existsSync(local)) lintText(readFileSync(local, "utf8"), "js", local, 1, out);
    } else {
      lintText(body, "js", file, lineOf(html, m.index + m[0].indexOf(">") + 1), out);
    }
  }
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    lintText(m[1], "css", file, lineOf(html, m.index + m[0].indexOf(">") + 1), out);
  }
  for (const m of html.matchAll(/\bstyle\s*=\s*"([^"]*)"/gi)) lintText(m[1], "css", file, lineOf(html, m.index), out);

  if (!/\bStudio\.setup\s*\(/.test(html)) {
    out.push({ file, line: 1, level: "error", rule: "no-setup", message: "never calls Studio.setup({ width, height, fps, duration }): the renderer cannot time it" });
  }
  if (!/<script[^>]+src\s*=\s*["'][^"']*core\/lib\/runtime\.js/i.test(html)) {
    out.push({ file, line: 1, level: "error", rule: "no-runtime", message: "does not load /core/lib/runtime.js (the Studio clock)" });
  }
  if (!/\bid\s*=\s*["']stage["']/.test(html)) {
    out.push({ file, line: 1, level: "error", rule: "no-stage", message: 'has no #stage element (Studio.setup sizes it)' });
  }
  return out;
}

function pages(arg) {
  if (!existsSync(arg)) throw new Error(`${arg}: not found`);
  if (statSync(arg).isFile()) return [arg];
  const found = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".html") && /core\/lib\/runtime\.js/.test(readFileSync(p, "utf8"))) found.push(p);
    }
  };
  walk(arg);
  return found;
}

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const targets = args.filter((a) => !a.startsWith("--"));
if (!targets.length) {
  console.error("usage: reel-studio lint <composition.html | folder>... [--json]");
  process.exit(2);
}

let files;
try { files = targets.flatMap(pages); } catch (e) { console.error(e.message); process.exit(2); }
if (!files.length) { console.error("No composition (a page loading core/lib/runtime.js) found."); process.exit(2); }

const problems = files.flatMap(lintPage).sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
const errors = problems.filter((p) => p.level === "error").length;
if (asJson) {
  console.log(JSON.stringify({ files, errors, warnings: problems.length - errors, problems }, null, 2));
} else {
  for (const p of problems) console.log(`${path.relative(process.cwd(), p.file)}:${p.line}  ${p.level}  ${p.rule}  ${p.message}`);
  console.log(`${files.length} composition${files.length === 1 ? "" : "s"}: ${errors} error${errors === 1 ? "" : "s"}, ${problems.length - errors} warning${problems.length - errors === 1 ? "" : "s"}`);
}
process.exit(errors ? 1 : 0);
