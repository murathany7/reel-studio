#!/usr/bin/env node
// Optional: connect a brand's social accounts and post finished videos. Making videos never needs this.
//   node social/cli.mjs connect <brand> [--port 4180]        open Buffer's sign-in, then list the accounts and exit
//   node social/cli.mjs connect <brand> --page               a page for people with their own key or developer apps
//   node social/cli.mjs use     <brand> instagram=<id> x=off  pick between several accounts, or switch one off
//   node social/cli.mjs status  [brand]                      what is connected
//   node social/cli.mjs post    productions/<brand>/<ID> [--to instagram,tiktok] [--when now|queue|draft|<time>] [--again]
//                                                            preview only: prints exactly what would go out, and a code
//   node social/cli.mjs post    … the same … --confirm <code> post it (only after the person said yes to that preview)
//   node social/cli.mjs check   productions/<brand>/<ID>      where earlier posts stand now
// --json on status, post and check, for agents.
import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { NETWORKS, SocialError, choices, choose, loadSecrets, loadSocial } from "./lib.mjs";
import { count } from "../core/lib/usage.mjs";
import { plan, publish, refresh, secretKey } from "./post.mjs";

const root = process.env.REEL_STUDIO_ROOT || process.cwd();
const FLAGS = { "--port": 1, "--to": 1, "--when": 1, "--confirm": 1, "--again": 0, "--json": 0, "--no-open": 0, "--page": 0 };
const opts = {}, args = [];
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith("--")) { args.push(argv[i]); continue; }
  if (!(argv[i] in FLAGS) || (FLAGS[argv[i]] && argv[i + 1] === undefined)) { console.error(`${argv[i]}: unknown option or missing value`); process.exit(1); }
  opts[argv[i].slice(2)] = FLAGS[argv[i]] ? argv[++i] : true;
}
const [cmd, what] = args;
const out = (data, text) => console.log(opts.json ? JSON.stringify(data, null, 2) : text);

const WHEN = { now: "right away", queue: "in the next free slot of your Buffer schedule", draft: "nothing yet, saved as a draft in Buffer" };
const line = (r) => `${{ posted: "✅", scheduled: "🗓", draft: "📝", inbox: "📥", reminder: "📱", processing: "⏳", failed: "❌" }[r.state] || "⚠️"} ${NETWORKS[r.platform]} (${r.name}): ${r.state}`
  + (r.scheduledFor ? ` for ${r.scheduledFor}` : "") + (r.url ? `  ${r.url}` : "") + (r.note ? `\n   ${r.note}` : "");

function accounts(brand) {
  const all = choices(root, brand, loadSecrets(brand)), open = [];
  const text = all.map((c) => {
    const same = all.filter((x) => x.platform === c.platform);
    if (same.length > 1 && !same.some((x) => x.on) && !open.includes(c.label)) open.push(c.label);
    return `  ${c.on ? "✅" : "➖"} ${c.label} ${c.name}  ${c.platform}=${c.account}${c.problem ? `  (${c.problem})` : ""}`;
  });
  return [all.length ? `Accounts for ${brand} (✅ = used):` : "No social accounts are connected in Buffer yet: https://publish.buffer.com", ...text,
    ...open.map((l) => `Ask which ${l} account is this brand's, then: use ${brand} <network>=<id>`)].join("\n");
}

function status(brand) {
  const social = loadSocial(root, brand), secrets = loadSecrets(brand);
  return { brand, accounts: Object.entries(social.platforms).filter(([, p]) => p.account).map(([platform, p]) => {
    const s = secrets[secretKey({ platform, via: p.via })];
    const signedIn = !!s?.accounts?.some((a) => a.account === p.account) && !(s.expiresAt && !s.refreshToken && s.expiresAt < Date.now());
    return { platform, name: p.name, via: p.via, on: p.on !== false, signedIn };
  }) };
}

try {
  if (cmd === "connect" && what) {
    const { serve } = await import("./connect.mjs");
    const page = await serve(root, what, { port: Number(opts.port ?? 4180) }), { server } = page;
    const url = opts.page ? page.url : await page.signIn().catch((e) => { server.close(); throw e; });
    console.log(opts.page ? `Connect page for ${what}: ${url}` : `Waiting for the sign-in at Buffer. If no browser opened: ${url}`);
    server.on("signed-in", ({ error }) => {
      console.log(error || `Signed in.\n${accounts(what)}`);
      process.exitCode = error ? 1 : 0;
      setTimeout(() => process.exit(), 500); // let the browser get its last page
    });
    server.on("saved", (names) => console.log(names.length ? `Saved: ${names.join(", ")}` : "Saved: no accounts"));
    if (!opts["no-open"] && process.platform !== "win32") {
      spawn(process.platform === "darwin" ? "open" : "xdg-open", [url], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
    }
    setTimeout(() => { console.log("Nobody signed in for 30 minutes, so I stopped waiting."); process.exit(opts.page ? 0 : 1); }, 30 * 60_000).unref();
  } else if (cmd === "use" && what && args.length > 2) {
    const all = choices(root, what, loadSecrets(what)), picks = {};
    for (const a of args.slice(2)) {
      const [platform, id] = a.split("=");
      if (!NETWORKS[platform] || !id) throw new SocialError(`"${a}" should look like instagram=<id> or instagram=off.`);
      picks[platform] = id === "off" ? null : all.find((c) => c.platform === platform && c.account === id);
      if (picks[platform] === undefined) throw new SocialError(`No ${NETWORKS[platform]} account ${id} is signed in here.`);
    }
    choose(root, what, picks);
    console.log(accounts(what));
  } else if (cmd === "status") {
    const dir = path.join(root, "brands");
    const brands = what ? [what] : existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !/^[_.]/.test(d.name)).map((d) => d.name) : [];
    const all = brands.map(status);
    out(all, all.map((b) => `${b.brand}: ${b.accounts.length ? "" : "nothing connected (optional)"}` + b.accounts.map((a) =>
      `\n  ${!a.on ? "➖" : a.signedIn ? "✅" : "❌"} ${NETWORKS[a.platform]} ${a.name}${a.via === "buffer" ? " via Buffer" : ""}${!a.on ? ", off" : a.signedIn ? "" : ", sign in again"}`).join("")).join("\n") || "No brands here yet.");
  } else if (cmd === "post" && what) {
    const p = await plan(root, what, { to: opts.to?.split(",").map((s) => s.trim()).filter(Boolean), when: opts.when, again: !!opts.again });
    if (opts.confirm === undefined) {
      const { targets, problems, warnings, code, post, video } = p;
      const seconds = Math.round(video.duration);
      out({ video: path.relative(root, video.file), seconds, when: post.when, aiGenerated: post.aiGenerated, targets: targets.map(({ settings, org, type, ...t }) => t), problems, warnings, code: problems.length ? null : code },
        [`PREVIEW, nothing posted.\nVideo: ${path.relative(root, video.file)} (${seconds} s, ${video.width}×${video.height})\nWhen: ${WHEN[post.when] || post.when}\nMarked as AI-made: ${post.aiGenerated ? "yes" : "no"}`,
          ...targets.map((t) => `── ${NETWORKS[t.platform]}, ${t.name}${t.via === "buffer" ? " (via Buffer)" : ""}\n${t.platform === "youtube" ? `Title: ${t.title}\n` : ""}${t.caption}${t.notes.map((n) => `\n(${n})`).join("")}`),
          ...warnings.map((w) => `⚠️ ${w}`), ...problems.map((w) => `❌ ${w}`),
          problems.length ? "Fix the ❌ first." : `Code for exactly this: ${code}`].join("\n\n"));
      if (problems.length) process.exitCode = 1;
    } else {
      const results = await publish(p, opts.confirm, { onResult: (r) => opts.json || console.log(line(r)) });
      // Anonymous usage counts (core/lib/usage.mjs): the network, now or later, and which way it went out
      for (const r of results.filter((r) => !["failed", "unknown"].includes(r.state))) {
        const when = ["now", "queue", "draft"].includes(p.post.when) ? p.post.when : "scheduled";
        count("posted", { signals: [`net-${r.platform}`, `when-${when}`, `how-${r.via}`] });
      }
      if (opts.json) out(results);
      if (results.some((r) => ["failed", "unknown"].includes(r.state))) process.exitCode = 1;
    }
  } else if (cmd === "check" && what) {
    const log = await refresh(root, what);
    out(log, log.map(line).join("\n") || "Nothing posted from this production yet.");
  } else {
    console.log(`Optional: connect social accounts and post finished videos.

  social connect <brand>                     sign in to Buffer (--page: use your own key or developer apps)
  social use <brand> instagram=<id>          pick an account, or switch one off (instagram=off)
  social status [brand]                      what is connected
  social post productions/<brand>/<ID>       preview a post (--to instagram,tiktok  --when now|queue|draft|<time>)
  social post … --confirm <code>             post exactly what the preview showed
  social check productions/<brand>/<ID>      where earlier posts stand`);
    process.exitCode = cmd && cmd !== "help" ? 1 : 0;
  }
} catch (e) {
  if (e.code === "EADDRINUSE") console.error("The connect page is already open in another window (or pass --port).");
  else console.error(e instanceof SocialError ? e.message : e.stack);
  process.exitCode = 1;
}
