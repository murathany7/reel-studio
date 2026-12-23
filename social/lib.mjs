// Shared by the social connectors: the brand's public settings, the private key store, HTTP, captions, video facts.
//   brands/<slug>/social.json                      which account each network uses, hashtags… (no secrets; goes in git)
//   ~/.config/reel-studio/social/<slug>.json       keys and tokens (0600, never in the project)
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export const NETWORKS = {
  instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", facebook: "Facebook", linkedin: "LinkedIn", x: "X",
  threads: "Threads", pinterest: "Pinterest", bluesky: "Bluesky", mastodon: "Mastodon",
};

/** An error whose message is safe and useful to show the person. `rejected`: the network said no, so nothing went out. */
export class SocialError extends Error {
  constructor(message, { rejected = false, status } = {}) { super(message); this.rejected = rejected; this.status = status; }
}

// ---- Files ----

const slugOk = (s) => /^[a-z0-9][a-z0-9-]*$/.test(s || "");
export function brandDir(root, brand) {
  if (!slugOk(brand)) throw new SocialError(`"${brand ?? ""}" is not a brand folder name (lowercase letters, digits, dashes).`);
  const dir = path.join(root, "brands", brand);
  if (!existsSync(dir)) throw new SocialError(`No brand "${brand}" here yet. Add the brand first.`);
  return dir;
}

function readJson(file, fallback) {
  if (!existsSync(file)) return fallback;
  try { return JSON.parse(readFileSync(file, "utf8")); } catch (e) { throw new SocialError(`${file} is not valid JSON: ${e.message}`); }
}
function writeJson(file, data, mode) {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", mode ? { mode } : undefined);
  renameSync(tmp, file); // whole file or nothing: a refresh token lost half-way would mean connecting again
}

export const loadSocial = (root, brand) => {
  const s = readJson(path.join(brandDir(root, brand), "social.json"), {});
  return { ...s, hashtags: s.hashtags || [], platforms: s.platforms || {} };
};
export const saveSocial = (root, brand, data) => writeJson(path.join(brandDir(root, brand), "social.json"), data);

const secretDir = () => path.join(process.env.REEL_STUDIO_HOME || path.join(homedir(), ".config", "reel-studio"), "social");
export function loadSecrets(brand) {
  if (!slugOk(brand)) throw new SocialError("bad brand name");
  return readJson(path.join(secretDir(), `${brand}.json`), {});
}
export function saveSecrets(brand, data) {
  if (!slugOk(brand)) throw new SocialError("bad brand name");
  mkdirSync(secretDir(), { recursive: true, mode: 0o700 });
  writeJson(path.join(secretDir(), `${brand}.json`), data, 0o600);
}

/** Every account the person signed in to on this computer, and whether this brand uses it. */
export function choices(root, brand, secrets) {
  const { platforms } = loadSocial(root, brand);
  return Object.entries(secrets).flatMap(([id, s]) => (s.accounts || []).map((a) => {
    const via = id === "buffer" ? "buffer" : "direct", cur = platforms[a.platform];
    return { platform: a.platform, label: NETWORKS[a.platform], account: a.account, name: a.name, problem: a.problem, via, on: cur?.account === a.account && cur?.via === via && cur.on !== false };
  }));
}
/** Set the brand's account for some networks (null turns one off). Other settings and networks stay. */
export function choose(root, brand, picks) {
  const social = loadSocial(root, brand);
  for (const [p, c] of Object.entries(picks)) {
    const { on, ...rest } = social.platforms[p] || {};
    if (c) social.platforms[p] = { ...rest, via: c.via, account: c.account, name: c.name };
    else if (rest.account) social.platforms[p] = { ...rest, on: false };
  }
  saveSocial(root, brand, social);
}
/** After a sign-in: use what is unambiguous, keep what the brand already uses, leave the rest to be asked. */
export function chooseClear(root, brand, secrets) {
  const all = choices(root, brand, secrets), { platforms } = loadSocial(root, brand), picks = {};
  for (const c of all) {
    if (!platforms[c.platform]?.account && !c.problem && all.filter((x) => x.platform === c.platform).length === 1) picks[c.platform] = c;
  }
  choose(root, brand, picks);
  return choices(root, brand, secrets);
}

export const readLog = (dir) => readJson(path.join(dir, "published.json"), []);
export const writeLog = (dir, log) => writeJson(path.join(dir, "published.json"), log);

export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = createHash("sha256");
    createReadStream(file).on("data", (d) => h.update(d)).on("end", () => resolve(h.digest("hex"))).on("error", reject);
  });
}

// ---- HTTP ----

const messageOf = (b) => {
  if (typeof b === "string") return b.slice(0, 300);
  const e = b?.error;
  return e?.error_user_msg || e?.message || b?.error_description || b?.detail || b?.message || b?.errors?.[0]?.message
    || (typeof e === "string" ? e : "") || "";
};

/** fetch + JSON. Throws SocialError; `rejected` is set for a clear "no" (4xx), not for timeouts and 5xx. */
export async function request(ctx, url, { method = "GET", headers = {}, json, form, body, okStatus = [], timeout = 60_000 } = {}) {
  const h = { ...headers };
  if (json !== undefined) { h["Content-Type"] = "application/json; charset=UTF-8"; body = JSON.stringify(json); }
  if (form) { h["Content-Type"] = "application/x-www-form-urlencoded"; body = new URLSearchParams(form).toString(); }
  const host = new URL(url).host;
  let r;
  try {
    r = await ctx.fetch(url, { method, headers: h, body, signal: AbortSignal.timeout(timeout) });
  } catch (e) {
    throw new SocialError(`No answer from ${host} (${e.name === "TimeoutError" ? "it took too long" : e.cause?.code || e.message}).`);
  }
  const text = await r.text();
  let data = text;
  try { data = text ? JSON.parse(text) : {}; } catch { /* some upload hosts answer in plain text */ }
  if (!r.ok && !okStatus.includes(r.status)) {
    const why = messageOf(data);
    throw new SocialError(`${host} said no (${r.status})${why ? `: ${why}` : ""}`, { rejected: r.status < 500 && r.status !== 408, status: r.status });
  }
  return { status: r.status, headers: r.headers, data };
}

/** Poll until `check` returns something truthy; undefined when time runs out. */
export async function poll(ctx, check, { every = 5000, tries = 60 } = {}) {
  for (let i = 0; i < tries; i++) {
    const v = await check();
    if (v) return v;
    if (i < tries - 1) await ctx.sleep(every);
  }
}

// ---- Captions ----

const LIMITS = {
  instagram: 2200, tiktok: 2200, youtube: 5000, facebook: 5000, linkedin: 3000, x: 280, threads: 500, pinterest: 500, bluesky: 300, mastodon: 500,
};
const graphemes = (s) => [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s)].map((g) => g.segment);
const URLS = /https?:\/\/\S+/g;

/** Length the way each network counts it. */
export function captionLength(network, text) {
  if (network === "x") {
    const light = (c) => c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247);
    const rest = text.replace(URLS, "");
    const urls = (text.match(URLS) || []).length * 23;
    return urls + graphemes(rest).reduce((n, g) => n + (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g) ? 2
      : [...g].reduce((m, ch) => m + (light(ch.codePointAt(0)) ? 1 : 2), 0)), 0);
  }
  if (network === "bluesky") return graphemes(text).length;
  if (network === "threads") return [...text].length;
  if (network === "instagram") return text.length + (text.match(/\n/g) || []).length;
  return text.length;
}
export const captionLimit = (network, settings = {}) => settings.maxLength || LIMITS[network];

/** The post's own caption (or its per-network one) + hashtags: the post's, else the network's, else the brand's. */
export function captionFor(network, post, social) {
  const own = post.platforms?.[network] || {};
  const text = (own.caption ?? post.caption ?? "").trim();
  const tags = (own.hashtags ?? post.hashtags ?? social.platforms[network]?.hashtags ?? social.hashtags)
    .map((t) => "#" + String(t).replace(/^#+/, "").trim()).filter((t) => t.length > 1 && !text.toLowerCase().split(/\s+/).includes(t.toLowerCase()));
  return [text, tags.join(" ")].filter(Boolean).join("\n\n");
}

// ---- Video ----

export function probe(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height:format=duration", "-of", "json", file], { encoding: "utf8" });
  if (r.status !== 0) throw new SocialError(r.error ? "ffprobe is missing (it comes with ffmpeg)." : `${path.basename(file)} is not a video I can read.`);
  const j = JSON.parse(r.stdout);
  const v = j.streams.find((s) => s.codec_type === "video");
  if (!v) throw new SocialError(`${path.basename(file)} has no picture.`);
  return { width: v.width, height: v.height, codec: v.codec_name, audio: j.streams.some((s) => s.codec_type === "audio"),
    duration: Number(j.format.duration), size: statSync(file).size };
}
