// From post.json to the networks: check everything, show exactly what would go out, and only send that.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import * as buffer from "./platforms/buffer.mjs";
import * as linkedin from "./platforms/linkedin.mjs";
import * as meta from "./platforms/meta.mjs";
import * as tiktok from "./platforms/tiktok.mjs";
import * as x from "./platforms/x.mjs";
import * as youtube from "./platforms/youtube.mjs";
import { NETWORKS, SocialError, brandDir, captionFor, captionLength, captionLimit, loadSecrets, loadSocial, probe, readLog, sha256File, writeLog } from "./lib.mjs";

const DIRECT = { instagram: meta, facebook: meta, tiktok, youtube, linkedin, x };
export const connector = (t) => {
  const c = t.via === "buffer" ? buffer : t.via === "direct" ? DIRECT[t.platform] : null;
  if (!c) throw new SocialError(`${NETWORKS[t.platform] || t.platform} can't be posted to that way (via: ${t.via}). Connect it again.`);
  return c;
};
export const secretKey = (t) => t.via === "buffer" ? "buffer" : ["instagram", "facebook"].includes(t.platform) ? "meta" : t.platform;

export function makeContext(root, brand, { fetch = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  brandDir(root, brand);
  return { root, brand, fetch, sleep, secrets: loadSecrets(brand), commit() {} };
}

/** "now", "queue", "draft" or a time with its zone, at least 10 minutes ahead. */
export function parseWhen(v, now = Date.now()) {
  if (["now", "queue", "draft"].includes(v)) return v;
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(v || "") || Number.isNaN(Date.parse(v))) {
    throw new SocialError(`When? Use now, queue, draft or a time with its zone, like 2027-01-15T18:00:00+01:00 (got "${v}").`);
  }
  if (Date.parse(v) < now + 10 * 60_000) throw new SocialError("The scheduled time must be at least 10 minutes from now.");
  return new Date(v).toISOString();
}

/** productions/<brand>/<ID> → everything that would be sent, with a code that changes if any of it does. */
export async function plan(root, production, { to, when = "now", again = false } = {}) {
  const base = realpathSync(path.join(root, "productions"));
  const wanted = path.resolve(root, production);
  if (!existsSync(wanted)) throw new SocialError(`No production at ${production}.`);
  const dir = realpathSync(wanted);
  const [brand, id, ...more] = path.relative(base, dir).split(path.sep);
  if (!id || brand === ".." || more.length) throw new SocialError("Give a production folder: productions/<brand>/<ID>.");

  const file = path.join(dir, "post.json");
  if (!existsSync(file)) throw new SocialError(`${production} has no post.json yet (video, caption, aiGenerated).`);
  let post;
  try { post = JSON.parse(readFileSync(file, "utf8")); } catch (e) { throw new SocialError(`post.json is not valid JSON: ${e.message}`); }
  if (typeof post.video !== "string" || !post.video) throw new SocialError("post.json needs the video file (video).");
  const videoPath = path.resolve(dir, post.video);
  if (!existsSync(videoPath)) throw new SocialError(`The video is not there: ${post.video}`);
  const videoFile = realpathSync(videoPath);
  if (path.relative(dir, videoFile).startsWith("..")) throw new SocialError("The video must be inside its production folder.");
  if (!/\.mp4$/i.test(videoFile)) throw new SocialError("The video must be an .mp4.");
  if (typeof post.aiGenerated !== "boolean") throw new SocialError("post.json must say if the video has realistic AI-made footage or voices (aiGenerated: true or false). Networks require it to be disclosed.");
  if (post.coverSecond != null && !(post.coverSecond >= 0)) throw new SocialError("coverSecond must be a time in seconds.");

  const social = loadSocial(root, brand);
  const names = to?.length ? [...new Set(to)] : Object.keys(social.platforms).filter((p) => social.platforms[p].account && social.platforms[p].on !== false);
  if (!names.length) throw new SocialError(`No accounts are connected for ${brand} yet.`);

  const video = { file: videoFile, ...probe(videoFile) };
  const sha = await sha256File(videoFile);
  const send = { ...post, when: parseWhen(when) };
  const log = readLog(dir), secrets = loadSecrets(brand);
  const problems = [], warnings = [];
  if (!video.audio) warnings.push("The video has no sound.");
  if (video.codec !== "h264") problems.push(`The video is ${video.codec}; networks want H.264.`);
  if (video.size > 1e9) problems.push("The video is over 1 GB.");
  if (post.coverSecond > video.duration) problems.push("coverSecond is after the end of the video.");
  if (!existsSync(path.join(dir, "qa", "report.md"))) warnings.push("This video has no quality report yet.");

  const targets = names.map((platform) => {
    const settings = social.platforms[platform];
    if (!NETWORKS[platform]) throw new SocialError(`"${platform}" is not a network I know (${Object.keys(NETWORKS).join(", ")}).`);
    const label = NETWORKS[platform];
    if (!settings?.account) { problems.push(`${label} isn't connected for ${brand}.`); return null; }
    const own = post.platforms?.[platform] || {};
    const known = secrets[secretKey({ platform, via: settings.via })]?.accounts?.find((a) => a.platform === platform && a.account === settings.account);
    const t = { platform, via: settings.via, account: settings.account, name: known?.name || settings.name, org: known?.org, type: known?.type, problem: known?.problem,
      settings, title: (own.title ?? post.title ?? "").trim(), caption: captionFor(platform, post, social) };
    const c = connector(t);
    if (!known) problems.push(`${label} (${t.name}) isn't signed in on this computer. Sign in again.`);
    if (!t.caption) problems.push(`${label} has no caption.`);
    const length = captionLength(platform, t.caption), limit = captionLimit(platform, settings);
    if (length > limit) problems.push(`The ${label} caption is ${length} characters; the limit is ${limit}.`);
    if (platform === "youtube") {
      if (!t.title) problems.push("YouTube needs a title.");
      if (t.title.length > 100) problems.push("The YouTube title is over 100 characters.");
      if (/[<>]/.test(t.title + t.caption)) problems.push("YouTube doesn't allow < or > in titles and descriptions.");
    }
    if (platform === "linkedin" && !t.title) t.title = id;
    if (t.via === "direct" && send.when !== "now") problems.push(`${label} is connected directly, which can only post now. Scheduling needs Buffer.`);
    if (["linkedin", "threads", "bluesky", "mastodon", "pinterest"].includes(platform) && post.aiGenerated) warnings.push(`${label} has no AI label here: say it in the caption.`);
    if (platform === "x" && t.via === "direct" && post.aiGenerated) warnings.push("X gets no AI label this way: say it in the caption.");
    problems.push(...c.check(t, send, video, secrets));
    const before = log.filter((l) => l.platform === platform && l.account === t.account && l.video === sha && l.state !== "failed").at(-1);
    if (before && !again) {
      problems.push(["unknown", "sending"].includes(before.state)
        ? `An earlier try to post this on ${label} was cut off, so it may be live. Look at the account first.`
        : `This video already went to ${label} (${before.state}, ${before.at.slice(0, 10)}).`);
    }
    return { ...t, notes: c.notes(t, send, video) };
  }).filter(Boolean);

  const code = createHash("sha256").update(JSON.stringify([brand, id, sha, send.when, send.aiGenerated, send.coverSecond ?? null, again,
    targets.map((t) => [t.platform, t.via, t.account, t.title, t.caption, t.settings])])).digest("hex").slice(0, 8);
  return { root, dir, brand, id, post: send, video, sha, targets, problems: [...new Set(problems)], warnings: [...new Set(warnings)], code };
}

/** Send a plan. Each network is on its own: one failing doesn't stop the rest. Every step is written to published.json. */
export async function publish(p, confirm, { onResult = () => {}, ...io } = {}) {
  if (p.problems.length) throw new SocialError(p.problems.join("\n"));
  if (confirm !== p.code) throw new SocialError("What would be posted is not what was approved. Show the new preview and ask again.");
  const shared = makeContext(p.root, p.brand, io);
  shared.uploads = {}; // Buffer: one upload for all its channels
  const results = [];
  for (const t of p.targets) {
    const log = readLog(p.dir);
    const entry = { platform: t.platform, name: t.name, account: t.account, via: t.via, video: p.sha, at: new Date().toISOString(), state: "starting" };
    let sent = false;
    const save = () => writeLog(p.dir, [...log, entry]);
    // Written before the call that can't be undone, so a crash in the middle never turns into a second post.
    const commit = () => { sent = true; entry.state = "sending"; save(); };
    try {
      if ((await sha256File(p.video.file)) !== p.sha) throw new SocialError("The video changed after it was approved.");
      const ctx = Object.assign(Object.create(shared), { commit });
      const { at, ...r } = await connector(t).publish(ctx, t, p.post, p.video);
      Object.assign(entry, r, at && { scheduledFor: at });
    } catch (e) {
      Object.assign(entry, sent && !e.rejected
        ? { state: "unknown", note: `${e.message} It may still have been posted: look at the account before trying again.` }
        : { state: "failed", note: e.message });
    }
    save();
    results.push(entry);
    onResult(entry);
  }
  return results;
}

/** Ask the networks again about posts that weren't finished. */
export async function refresh(root, production, io) {
  const dir = path.resolve(root, production);
  const brand = path.relative(path.join(root, "productions"), dir).split(path.sep)[0];
  const ctx = makeContext(root, brand, io), log = readLog(dir);
  for (const e of log) {
    if (!["processing", "scheduled", "inbox"].includes(e.state) || !e.id) continue;
    const c = connector(e);
    if (!c.follow) continue;
    const { at, ...r } = e.via === "buffer" ? await c.follow(ctx, e.id, 1) : await c.follow(ctx, e, e.id, 1);
    if (r.state === "processing" && e.state !== "processing") continue;
    delete e.note;
    Object.assign(e, r, at && { scheduledFor: at });
  }
  if (log.length) writeLog(dir, log);
  return log;
}
