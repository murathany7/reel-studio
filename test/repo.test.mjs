// Static checks: every script parses, manifests agree, skills are well formed.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, readlinkSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ROOT, run, json } from "./helpers.mjs";

const tracked = run("git", ["ls-files"]).out.split("\n").filter(Boolean)
  .filter((f) => !/^(brands|productions)\/(?!_)/.test(f)); // brand and production work is not kit code
const ofType = (re) => tracked.filter((f) => re.test(f) && existsSync(path.join(ROOT, f)));

test("JavaScript files parse", () => {
  for (const f of ofType(/\.(mjs|js)$/)) {
    const r = run(process.execPath, ["--check", f]);
    assert.equal(r.code, 0, `${f}\n${r.out}`);
  }
});

test("shell scripts parse", () => {
  for (const f of ofType(/\.sh$/)) {
    const r = run("bash", ["-n", f]);
    assert.equal(r.code, 0, `${f}\n${r.out}`);
  }
});

test("Python files compile", () => {
  const files = ofType(/\.py$/);
  const r = run("python3", ["-c", "import ast,sys\nfor f in sys.argv[1:]: ast.parse(open(f).read(), f)", ...files]);
  assert.equal(r.code, 0, r.out);
});

test("JSON files are valid", () => {
  for (const f of ofType(/\.json$/)) assert.doesNotThrow(() => json(f), f);
});

const PLUGINS = [".claude-plugin/plugin.json", ".codex-plugin/plugin.json", ".github/plugin/plugin.json"];

test("versions match in package.json, the plugin manifests and pyproject.toml", () => {
  const v = json("package.json").version;
  assert.match(v, /^\d+\.\d+\.\d+$/);
  for (const f of PLUGINS) assert.equal(json(f).version, v, f);
  const py = readFileSync(path.join(ROOT, "python/pyproject.toml"), "utf8").match(/^version = "([^"]+)"/m)[1];
  assert.equal(py, v, "python/pyproject.toml");
  const usage = readFileSync(path.join(ROOT, "core/lib/usage.mjs"), "utf8").match(/^export const VERSION = "([^"]+)"/m)[1];
  assert.equal(usage, v, "core/lib/usage.mjs");
});

test("CHANGELOG.md has a section for this version (the GitHub Release notes start with it)", () => {
  const v = json("package.json").version;
  assert.match(readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8"), new RegExp(`^## ${v.replaceAll(".", "\\.")} \\(\\d{4}-\\d{2}-\\d{2}\\)$`, "m"),
    `add a "## ${v} (YYYY-MM-DD)" section to CHANGELOG.md`);
});

test("every skill has name and description frontmatter matching its folder", () => {
  const dir = path.join(ROOT, json(".claude-plugin/plugin.json").skills);
  const skills = readdirSync(dir);
  assert.ok(skills.length >= 7, `found ${skills.length} skills`);
  for (const s of skills) {
    const md = readFileSync(path.join(dir, s, "SKILL.md"), "utf8");
    const fm = md.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(fm, `${s}: no frontmatter`);
    assert.match(fm[1], new RegExp(`^name: ${s}$`, "m"), `${s}: name`);
    const desc = fm[1].match(/^description: (.+)$/m);
    assert.ok(desc && desc[1].length >= 40 && desc[1].length <= 1024, `${s}: description length`);
  }
});

test("one set of skills and instructions for every agent", () => {
  // Codex and Copilot read AGENTS.md and .agents/skills; Claude Code reads CLAUDE.md (which imports AGENTS.md)
  // and .claude/skills (a link to the same folder). Nothing is kept twice.
  for (const f of PLUGINS) {
    assert.equal(json(f).name, "reel-studio", f);
    assert.equal(json(f).skills, "./.agents/skills/", f);
  }
  assert.equal(readlinkSync(path.join(ROOT, ".claude/skills")), "../.agents/skills");
  for (const f of ["CLAUDE.md", "templates/project/CLAUDE.md"]) {
    assert.match(readFileSync(path.join(ROOT, f), "utf8"), /^@AGENTS\.md$/m, `${f} imports AGENTS.md`);
  }
  for (const f of ["AGENTS.md", "templates/project/AGENTS.md"]) {
    assert.doesNotMatch(readFileSync(path.join(ROOT, f), "utf8"), /\.claude\/skills\/\w/, `${f} points at .agents/skills`);
  }
});

test("marketplace lists the plugin from the repo root", () => {
  const m = json(".claude-plugin/marketplace.json");
  const p = m.plugins.find((x) => x.name === json(".claude-plugin/plugin.json").name);
  assert.ok(p, "plugin missing from marketplace.json");
  assert.equal(p.source, "./");
});

test("Codex and Copilot marketplaces list the plugin from the repo root", () => {
  const codex = json(".agents/plugins/marketplace.json").plugins.find((x) => x.name === "reel-studio");
  assert.ok(codex, "plugin missing from .agents/plugins/marketplace.json");
  // Codex skips a local source at the marketplace root, so it clones the repo instead (tested with codex-cli 0.133)
  assert.deepEqual(codex.source, { source: "url", url: "https://github.com/murathany7/reel-studio.git" });
  assert.ok(codex.policy?.installation && codex.policy?.authentication && codex.category, "Codex needs policy and category");
  const copilot = json(".github/plugin/marketplace.json");
  assert.ok(copilot.owner?.name, "Copilot needs owner.name");
  assert.equal(copilot.plugins.find((x) => x.name === "reel-studio")?.source, "./");
});

test("Homebrew formula installs this package's npm tarball", () => {
  const rb = readFileSync(path.join(ROOT, "packaging/homebrew/reel-studio.rb"), "utf8");
  assert.match(rb, /url "https:\/\/registry\.npmjs\.org\/reel-studio\/-\/reel-studio-\d+\.\d+\.\d+\.tgz"/);
  assert.match(rb, /depends_on "node"/);
  assert.match(rb, /depends_on "ffmpeg"/);
});

test("the Node and Python CLIs offer the same commands", () => {
  const node = readFileSync(path.join(ROOT, "bin/reel-studio.mjs"), "utf8");
  const py = readFileSync(path.join(ROOT, "python/src/reel_studio/cli.py"), "utf8");
  for (const src of [node, py]) {
    assert.match(src, /scripts\/init-project\.sh/);
    assert.match(src, /--with-skills/);
    assert.match(src, /init \[dir\] --update/);
  }
});
