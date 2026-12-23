// Social connectors against stand-in networks: every request is answered here, nothing leaves the machine.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { test } from "node:test";
import { ROOT, tmp } from "./helpers.mjs";
import { captionFor, captionLength, saveSecrets } from "../social/lib.mjs";
import { serve } from "../social/connect.mjs";
import { begin, finish } from "../social/oauth.mjs";
import { parseWhen, plan, publish, refresh } from "../social/post.mjs";
import { escapeText } from "../social/platforms/linkedin.mjs";
import { chunks } from "../social/platforms/tiktok.mjs";

process.env.REEL_STUDIO_HOME = tmp("rs-social-home-");
const clip = path.join(tmp("rs-social-clip-"), "clip.mp4");
const made = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=navy:s=360x640:d=4:r=10", "-f", "lavfi", "-i", "sine=d=4", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-c:a", "aac", "-y", clip]);
assert.equal(made.status, 0, String(made.stderr));

function project({ platforms, secrets, post = {}, brand = "acme" }) {
  const root = tmp("rs-social-"), dir = path.join(root, "productions", brand, "REEL-001-test");
  mkdirSync(path.join(root, "brands", brand), { recursive: true });
  mkdirSync(path.join(dir, "export"), { recursive: true });
  writeFileSync(path.join(root, "brands", brand, "README.md"), "# Acme Bikes\n");
  writeFileSync(path.join(root, "brands", brand, "tokens.css"), ":root { --lamp: #ffc46e; --accent: var(--lamp); }");
  writeFileSync(path.join(root, "brands", brand, "social.json"), JSON.stringify({ hashtags: ["cycling"], platforms }));
  writeFileSync(path.join(dir, "export/v.mp4"), readFileSync(clip));
  writeFileSync(path.join(dir, "post.json"), JSON.stringify({ video: "export/v.mp4", title: "Ride data", caption: "Your ride, measured", aiGenerated: false, ...post }));
  if (secrets) saveSecrets(brand, secrets); else saveSecrets(brand, {});
  return { root, dir, rel: `productions/${brand}/REEL-001-test` };
}

/** fetch() with routes: [method, url prefix, answer(call) → body | Response]. Records every call. */
function net(routes) {
  const calls = [];
  const fetch = async (url, o = {}) => {
    const call = { url: String(url), method: o.method || "GET", headers: o.headers || {}, body: o.body };
    if (typeof o.body === "string") { try { call.json = JSON.parse(o.body); } catch { call.form = Object.fromEntries(new URLSearchParams(o.body)); } }
    calls.push(call);
    const r = routes.find(([m, u]) => m === call.method && call.url.startsWith(u));
    if (!r) throw new Error(`unexpected ${call.method} ${call.url}`);
    const a = await r[2](call);
    return a instanceof Response ? a : new Response(JSON.stringify(a), { status: 200 });
  };
  return { fetch, calls, sleep: async () => {} };
}
const bytes = (calls) => Buffer.concat(calls.map((c) => Buffer.from(c.body)));
const go = async (p, n, opts = {}) => { const pl = await plan(p.root, p.rel, opts); assert.deepEqual(pl.problems, []); return publish(pl, pl.code, n); };
const app = { clientId: "id", clientSecret: "secret", accessToken: "tok", refreshToken: "ref", expiresAt: Date.now() + 3600e3 };

const channels = [
  { id: "c-ig", name: "acme", service: "instagram", type: "business" }, { id: "c-tw", name: "acme", service: "twitter", type: "profile" },
  { id: "c-yt", name: "Acme", service: "youtube", type: "channel" }, { id: "c-gb", name: "Shop", service: "googlebusiness", type: "business" },
];
const bufferSecrets = { buffer: { key: "buf-key", accounts: [["instagram", "c-ig"], ["x", "c-tw"], ["youtube", "c-yt"]].map(([platform, account]) => ({ platform, account, org: "o1", type: "business", name: "@acme" })) } };
const bufferPlatforms = { instagram: { via: "buffer", account: "c-ig" }, x: { via: "buffer", account: "c-tw" }, youtube: { via: "buffer", account: "c-yt", category: "17" } };
const bufferNet = (create, status = { status: "sent", externalLink: "https://www.instagram.com/reel/1" }) => net([
  ["POST", "https://uploads.buffer.com/uploads", () => ({ id: "asset1", status: "ready" })],
  ["POST", "https://api.buffer.com", (c) => {
    if (c.json.query.includes("organizations")) return { data: { account: { organizations: [{ id: "o1", name: "Acme" }] } } };
    if (c.json.query.includes("channels(")) return { data: { channels } };
    if (c.json.query.includes("createPost")) return create(c.json.variables.input);
    return { data: { post: status } };
  }],
]);
const creates = (n) => n.calls.filter((c) => c.json?.query?.includes("createPost")).map((c) => c.json.variables.input);

test("captions: brand hashtags, per-network text, each network's own counting", () => {
  const social = { hashtags: ["cycling", "#Bikes"], platforms: { x: { hashtags: [] } } };
  assert.equal(captionFor("instagram", { caption: "Hi #cycling" }, social), "Hi #cycling\n\n#Bikes");
  assert.equal(captionFor("x", { caption: "Hi" }, social), "Hi");
  assert.equal(captionFor("x", { caption: "Hi", platforms: { x: { caption: "Yo" } } }, social), "Yo");
  assert.equal(captionLength("x", "see https://example.com/a/very/long/path 👨‍👩‍👧"), 4 + 23 + 1 + 2);
  assert.equal(captionLength("bluesky", "👨‍👩‍👧"), 1);
  assert.equal(captionLength("instagram", "a\nb"), 4);
});

test("when: needs a zone and some notice", () => {
  const now = Date.parse("2027-01-01T00:00:00Z");
  assert.equal(parseWhen("2027-01-01T12:00:00+01:00", now), "2027-01-01T11:00:00.000Z");
  assert.throws(() => parseWhen("2027-01-01T12:00", now), /zone/);
  assert.throws(() => parseWhen("2027-01-01T00:05:00Z", now), /10 minutes/);
});

test("Buffer: one upload, one post per network, then the live links", async () => {
  const p = project({ platforms: bufferPlatforms, secrets: bufferSecrets });
  const n = bufferNet(() => ({ data: { createPost: { post: { id: "p1" } } } }));
  const r = await go(p, n);
  assert.deepEqual(r.map((x) => x.state), ["posted", "posted", "posted"]);
  assert.equal(r[0].url, "https://www.instagram.com/reel/1");
  const up = n.calls.filter((c) => c.url.startsWith("https://uploads"));
  assert.equal(up.length, 1);
  assert.equal(up[0].headers["Upload-Length"], String(statSync(clip).size));
  assert.ok(bytes(up).equals(readFileSync(clip)));
  const [ig, x, yt] = creates(n);
  assert.deepEqual(ig, { channelId: "c-ig", text: "Your ride, measured\n\n#cycling", schedulingType: "automatic", mode: "shareNow", assets: [{ video: { id: "asset1" } }],
    metadata: { instagram: { type: "reel", shouldShareToFeed: true, isAiGenerated: false } } });
  assert.deepEqual(x.metadata, { twitter: { isAiGenerated: false } });
  assert.equal(yt.metadata.youtube.title, "Ride data");
  assert.equal(yt.metadata.youtube.categoryId, "17");
  assert.equal(yt.metadata.youtube.type, "short");
  // The same video doesn't go out twice
  assert.match((await plan(p.root, p.rel)).problems.join(), /already went to Instagram/);
  assert.deepEqual((await plan(p.root, p.rel, { again: true })).problems, []);
});

test("Buffer: schedule and draft; a scheduled post can be checked later", async () => {
  const p = project({ platforms: { instagram: bufferPlatforms.instagram }, secrets: bufferSecrets });
  const at = new Date(Date.now() + 86400e3).toISOString();
  const n = bufferNet(() => ({ data: { createPost: { post: { id: "p1", dueAt: at } } } }));
  const [r] = await go(p, n, { when: at });
  assert.deepEqual([r.state, r.scheduledFor], ["scheduled", at]);
  assert.deepEqual([creates(n)[0].mode, creates(n)[0].dueAt], ["customScheduled", at]);
  assert.equal((await refresh(p.root, p.rel, n))[0].state, "posted");
  const n2 = bufferNet(() => ({ data: { createPost: { post: { id: "p2" } } } }));
  assert.equal((await go(p, n2, { when: "draft", again: true }))[0].state, "draft");
  assert.equal(creates(n2)[0].saveToDraft, true);
});

test("Buffer: a file over 95 MB goes up in parts", async () => {
  const p = project({ platforms: { instagram: bufferPlatforms.instagram }, secrets: bufferSecrets });
  truncateSync(path.join(p.dir, "export/v.mp4"), 100 * 1024 * 1024);
  const n = bufferNet(() => ({ data: { createPost: { post: { id: "p1" } } } }));
  const part = net([["POST", "https://uploads.buffer.com/uploads", () => new Response("", { status: 201, headers: { location: "/uploads/u1" } })],
    ["PATCH", "https://uploads.buffer.com/uploads/u1", (c) => Number(c.headers["Upload-Offset"]) + c.body.length < 100 * 1024 * 1024 ? new Response(null, { status: 204 }) : { id: "asset1" }],
    ["POST", "https://api.buffer.com", (c) => n.fetch(c.url, c).then((r) => r.json())]]);
  assert.equal((await go(p, part))[0].state, "posted");
  assert.deepEqual(part.calls.filter((c) => c.method === "PATCH").map((c) => c.headers["Upload-Offset"]), ["0", "50331648", "100663296"]);
});

const S1 = "https://mcp.buffer.com/mcp";
const signedIn = { buffer: { accessToken: "at", refreshToken: "rt", expiresAt: Date.now() + 3600e3, clientId: "c", accounts: bufferSecrets.buffer.accounts } };
/** Buffer's MCP server: one tool answers as an event stream, the rest as JSON. */
const mcpNet = (seen, list = channels) => [["POST", S1, (c) => {
  const { id, method, params } = c.json;
  assert.match(c.headers.Authorization, /^Bearer at/);
  if (method === "initialize") return new Response(JSON.stringify({ jsonrpc: "2.0", id, result: { protocolVersion: "2025-06-18" } }), { headers: { "mcp-session-id": "s1" } });
  assert.equal(c.headers["Mcp-Session-Id"], "s1");
  if (method === "notifications/initialized") return new Response(null, { status: 202 });
  seen.push([params.name, params.arguments]);
  const out = { get_account: { account: { organizations: [{ id: "o1" }] } }, list_channels: { channels: list }, get_post: { id: "p1", status: "sent", externalLink: "https://x.com/1" },
    upload_asset: { assetId: "a1", uploadUrl: "https://uploads.buffer.com/put/1?s=2" }, create_post: { post: { id: "p1" } } }[params.name];
  const reply = { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(out) }] } };
  return params.name === "list_channels" ? new Response(`event: message\ndata: ${JSON.stringify(reply)}\n\n`, { headers: { "content-type": "text/event-stream" } }) : reply;
}]];

test("Buffer, signed in: upload once, post, follow", async () => {
  const p = project({ platforms: bufferPlatforms, secrets: signedIn }), seen = [];
  const n = net([...mcpNet(seen), ["PUT", "https://uploads.buffer.com/put/1", () => ({ id: "a1", status: "ready" })]]);
  const r = await go(p, n);
  assert.deepEqual(r.map((x) => [x.state, x.url]), Array(3).fill(["posted", "https://x.com/1"]));
  assert.deepEqual(seen.map(([t]) => t), ["upload_asset", "create_post", "get_post", "create_post", "get_post", "create_post", "get_post"]);
  assert.deepEqual(seen[1][1].assets, [{ video: { id: "a1" } }]);
  assert.ok(bytes(n.calls.filter((c) => c.method === "PUT")).equals(readFileSync(clip)));
});

test("Buffer sign-in: no key, straight back to the chat; only clear accounts are picked", async (t) => {
  const p = project({ platforms: {} }), seen = [];
  const two = [...channels, { id: "c-yt2", name: "Other", service: "youtube", type: "channel" }];
  const n = net([...mcpNet(seen, two), ["POST", "https://auth.buffer.com/reg", () => ({ client_id: "cid" })],
    ["POST", "https://auth.buffer.com/token", () => ({ access_token: "at", refresh_token: "rt", expires_in: 3600 })]]);
  const c = await serve(p.root, "acme", { port: 0, fetch: n.fetch });
  t.after(() => c.server.close());
  const url = new URL(await c.signIn());
  assert.equal(url.origin + url.pathname, "https://auth.buffer.com/auth");
  assert.equal(url.searchParams.get("redirect_uri"), n.calls[0].json.redirect_uris[0]);
  const done = new Promise((ok) => c.server.on("signed-in", ok));
  const r = await fetch(`${c.origin}/callback?code=1&state=${url.searchParams.get("state")}`);
  assert.match(await r.text(), /You're connected/);
  assert.deepEqual(await done, { ok: "Buffer" });
  const cli = (...a) => spawnSync(process.execPath, [path.join(ROOT, "social/cli.mjs"), ...a], { cwd: p.root, encoding: "utf8" });
  const used = () => JSON.parse(readFileSync(path.join(p.root, "brands/acme/social.json"), "utf8")).platforms;
  assert.deepEqual(Object.keys(used()), ["instagram", "x"]); // two YouTube channels: ask
  const picked = cli("use", "acme", "youtube=c-yt2", "x=off");
  assert.match(picked.stdout, /✅ YouTube Other[\s\S]*/, picked.stderr);
  assert.equal(used().youtube.account, "c-yt2");
  assert.equal(used().x.on, false);
  assert.equal(cli("use", "acme", "youtube=nope").status, 1);
  const cancelled = new URL(await c.signIn());
  assert.match(await (await fetch(`${c.origin}/callback?error=access_denied&state=${cancelled.searchParams.get("state")}`)).text(), /didn't work/);
});

test("one network refusing doesn't stop the others, and can be tried again", async () => {
  const p = project({ platforms: bufferPlatforms, secrets: bufferSecrets });
  const r = await go(p, bufferNet((i) => ({ data: { createPost: i.channelId === "c-ig" ? { message: "Too short" } : { post: { id: "p" } } } })));
  assert.deepEqual(r.map((x) => x.state), ["failed", "posted", "posted"]);
  assert.match(r[0].note, /Too short/);
  assert.deepEqual((await plan(p.root, p.rel, { to: ["instagram"] })).problems, []);
});

test("a connection lost while posting is never retried blindly", async () => {
  const p = project({ platforms: { instagram: bufferPlatforms.instagram }, secrets: bufferSecrets });
  const [r] = await go(p, bufferNet(() => { throw new TypeError("socket closed"); }));
  assert.equal(r.state, "unknown");
  assert.match((await plan(p.root, p.rel)).problems.join(), /may be live/);
});

test("only the approved preview can be posted", async () => {
  const p = project({ platforms: { instagram: bufferPlatforms.instagram }, secrets: bufferSecrets });
  const first = await plan(p.root, p.rel);
  const n = bufferNet(() => assert.fail("must not post"));
  await assert.rejects(publish(first, undefined, n), /not what was approved/);
  const file = path.join(p.dir, "post.json");
  writeFileSync(file, readFileSync(file, "utf8").replace("measured", "changed"));
  await assert.rejects(publish(await plan(p.root, p.rel), first.code, n), /not what was approved/);
  assert.notEqual((await plan(p.root, p.rel, { when: "queue" })).code, (await plan(p.root, p.rel)).code);
  const ok = await plan(p.root, p.rel);
  writeFileSync(ok.video.file, "another video"); // swapped after the yes
  assert.equal((await publish(ok, ok.code, n))[0].state, "failed");
  assert.equal(n.calls.length, 0);
});

test("preview says what is missing", async () => {
  const x = project({ platforms: { x: bufferPlatforms.x, youtube: bufferPlatforms.youtube }, secrets: {}, post: { caption: "a".repeat(281), title: "" } });
  const text = (await plan(x.root, x.rel)).problems.join("\n");
  for (const re of [/limit is 280/, /needs a title/, /isn't signed in/]) assert.match(text, re);
  const ai = project({ platforms: {}, post: { aiGenerated: null } });
  await assert.rejects(plan(ai.root, ai.rel), /aiGenerated/);
  const out = project({ platforms: {}, post: { video: "../../../../etc/hosts" } });
  await assert.rejects(plan(out.root, out.rel), /inside its production|not there/);
  await assert.rejects(plan(out.root, "brands/acme"), /production folder/);
  const direct = project({ platforms: { youtube: { via: "direct", account: "UC1" } }, secrets: { youtube: { ...app, accounts: [{ platform: "youtube", account: "UC1", name: "A" }] } } });
  assert.match((await plan(direct.root, direct.rel, { when: "queue" })).problems.join(), /only post now/);
});

const direct = (platform, key, account, extra = {}) => project({ platforms: { [platform]: { via: "direct", account } },
  secrets: { [key]: { ...app, ...extra, accounts: [{ platform, account, name: "Acme" }] } }, post: { aiGenerated: true } });
const pages = { pages: { ig1: { token: "page" }, pg1: { token: "page" } } };

test("Instagram, direct: container, upload, wait, publish", async () => {
  let looks = 0;
  const n = net([
    ["POST", "https://graph.facebook.com/v27.0/ig1/media_publish", () => ({ id: "m1" })],
    ["POST", "https://graph.facebook.com/v27.0/ig1/media", () => ({ id: "k1", uri: "https://rupload.facebook.com/ig-api-upload/v27.0/k1" })],
    ["POST", "https://rupload.facebook.com/ig-api-upload/v27.0/k1", () => ({ success: true })],
    ["GET", "https://graph.facebook.com/v27.0/k1", () => ({ status_code: ++looks < 2 ? "IN_PROGRESS" : "FINISHED" })],
    ["GET", "https://graph.facebook.com/v27.0/m1", () => ({ permalink: "https://www.instagram.com/reel/abc/" })],
  ]);
  const [r] = await go(direct("instagram", "meta", "ig1", pages), n);
  assert.deepEqual([r.state, r.url], ["posted", "https://www.instagram.com/reel/abc/"]);
  assert.equal(n.calls[0].json.is_ai_generated, true);
  assert.equal(n.calls[1].headers.Authorization, "OAuth page");
  assert.ok(bytes([n.calls[1]]).equals(readFileSync(clip)));
});

test("Facebook, direct: start, upload, finish, live", async () => {
  const n = net([
    ["POST", "https://graph.facebook.com/v27.0/pg1/video_reels", (c) => c.json.upload_phase === "start" ? { video_id: "v1", upload_url: "https://rupload.facebook.com/video-upload/v27.0/v1" } : { success: true }],
    ["POST", "https://rupload.facebook.com/video-upload/", () => ({ success: true })],
    ["GET", "https://graph.facebook.com/v27.0/v1", () => ({ permalink_url: "/reel/1", status: { publishing_phase: { status: "complete" } } })],
  ]);
  const [r] = await go(direct("facebook", "meta", "pg1", pages), n);
  assert.deepEqual([r.state, r.url], ["posted", "https://www.facebook.com/reel/1"]);
});

test("TikTok, direct: goes to the inbox; chunks follow TikTok's rule", async () => {
  assert.deepEqual(chunks(50_000_123), { chunk: 10_000_000, count: 5, ranges: [[0, 1e7], [1e7, 2e7], [2e7, 3e7], [3e7, 4e7], [4e7, 50_000_123]] });
  assert.deepEqual(chunks(4_194_304), { chunk: 4_194_304, count: 1, ranges: [[0, 4_194_304]] });
  const n = net([
    ["POST", "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/", () => ({ data: { publish_id: "t1", upload_url: "https://open-upload.tiktokapis.com/video/?u=1" }, error: { code: "ok" } })],
    ["PUT", "https://open-upload.tiktokapis.com/video/", () => new Response("", { status: 201 })],
    ["POST", "https://open.tiktokapis.com/v2/post/publish/status/fetch/", () => ({ data: { status: "SEND_TO_USER_INBOX" }, error: { code: "ok" } })],
  ]);
  const [r] = await go(direct("tiktok", "tiktok", "u1"), n);
  assert.equal(r.state, "inbox");
  const size = statSync(clip).size;
  assert.equal(n.calls[1].headers["Content-Range"], `bytes 0-${size - 1}/${size}`);
});

test("YouTube, direct: reports it when Google keeps the video private; an old token is renewed and kept", async () => {
  const n = net([
    ["POST", "https://oauth2.googleapis.com/token", () => ({ access_token: "new", refresh_token: "ref2", expires_in: 3600 })],
    ["POST", "https://www.googleapis.com/upload/youtube/v3/videos", () => new Response("{}", { headers: { location: "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=1" } })],
    ["PUT", "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=1", () => ({ id: "yt1", status: { privacyStatus: "private" } })],
  ]);
  const [r] = await go(direct("youtube", "youtube", "UC1", { expiresAt: Date.now() - 1 }), n);
  assert.deepEqual([r.state, r.url], ["posted", "https://youtu.be/yt1"]);
  assert.match(r.note, /private, not public/);
  assert.equal(n.calls[1].headers.Authorization, "Bearer new");
  assert.equal(n.calls[1].json.status.containsSyntheticMedia, true);
  const kept = JSON.parse(readFileSync(path.join(process.env.REEL_STUDIO_HOME, "social/acme.json"), "utf8"));
  assert.equal(kept.youtube.refreshToken, "ref2");
});

test("LinkedIn, direct: parts, finalize, wait, post", async () => {
  assert.equal(escapeText("a (b) #tag @x_y"), "a \\(b\\) #tag \\@x\\_y");
  const size = statSync(clip).size;
  const n = net([
    ["POST", "https://api.linkedin.com/rest/videos?action=initializeUpload", () => ({ value: { video: "urn:li:video:1", uploadToken: "", uploadInstructions: [
      { uploadUrl: "https://www.linkedin.com/dms-uploads/1", firstByte: 0, lastByte: 999 }, { uploadUrl: "https://www.linkedin.com/dms-uploads/2", firstByte: 1000, lastByte: size - 1 }] } })],
    ["PUT", "https://www.linkedin.com/dms-uploads/", (c) => new Response("", { headers: { etag: `"e${c.url.at(-1)}"` } })],
    ["POST", "https://api.linkedin.com/rest/videos?action=finalizeUpload", () => ({})],
    ["GET", "https://api.linkedin.com/rest/videos/urn%3Ali%3Avideo%3A1", () => ({ status: "AVAILABLE" })],
    ["POST", "https://api.linkedin.com/rest/posts", () => new Response("", { status: 201, headers: { "x-restli-id": "urn:li:share:9" } })],
  ]);
  const [r] = await go(direct("linkedin", "linkedin", "urn:li:person:a"), n);
  assert.equal(r.url, "https://www.linkedin.com/feed/update/urn:li:share:9/");
  assert.ok(bytes(n.calls.filter((c) => c.method === "PUT")).equals(readFileSync(clip)));
  assert.deepEqual(n.calls.find((c) => c.url.includes("finalize")).json.finalizeUploadRequest.uploadedPartIds, ["e1", "e2"]);
});

test("X, direct: chunks, finalize, wait, post", async () => {
  const n = net([
    ["POST", "https://api.x.com/2/media/upload/initialize", () => ({ data: { id: "9" } })],
    ["POST", "https://api.x.com/2/media/upload/9/append", () => ({})],
    ["POST", "https://api.x.com/2/media/upload/9/finalize", () => ({ data: { id: "9", processing_info: { state: "pending" } } })],
    ["GET", "https://api.x.com/2/media/upload?command=STATUS&media_id=9", () => ({ data: { processing_info: { state: "succeeded" } } })],
    ["POST", "https://api.x.com/2/tweets", () => ({ data: { id: "77" } })],
  ]);
  const [r] = await go(direct("x", "x", "5"), n);
  assert.equal(r.url, "https://x.com/i/status/77");
  assert.equal(n.calls[1].body.get("media").size, statSync(clip).size);
  assert.deepEqual(n.calls.at(-1).json.media, { media_ids: ["9"] });
});

test("sign-in: each network's flavour, and Meta's Pages become accounts", async () => {
  const tt = new URL(begin("tiktok", app, 4180).url), x = begin("x", app, 4180);
  assert.match(tt.searchParams.get("code_challenge"), /^[0-9a-f]{64}$/); // TikTok wants hex
  assert.equal(tt.searchParams.get("client_key"), "id");
  assert.match(new URL(x.url).searchParams.get("code_challenge"), /^[\w-]{43}$/);
  const n = net([
    ["POST", "https://graph.facebook.com/v27.0/oauth/access_token", (c) => ({ access_token: c.form.grant_type ? "long" : "short", expires_in: 5e6 })],
    ["GET", "https://graph.facebook.com/v27.0/me/accounts", () => ({ data: [{ id: "pg1", name: "Acme", access_token: "page", instagram_business_account: { id: "ig1", username: "acme" } }] })],
  ]);
  const s = await finish(n, begin("meta", app, 4180).pending, "code", app);
  assert.deepEqual(s.accounts.map((a) => `${a.platform} ${a.name}`), ["facebook Acme", "instagram @acme"]);
  assert.equal(s.pages.ig1.token, "page");
  assert.equal(n.calls.at(-1).headers.Authorization, "Bearer long");
});

test("connect page: key in, accounts out, nothing secret in the project or the page", async (t) => {
  const p = project({ platforms: { instagram: { via: "buffer", account: "old", hashtags: ["keep"] } } });
  const n = net([...bufferRoutes(), ["POST", "https://api.x.com/2/oauth2/token", () => ({ access_token: "x-token", refresh_token: "r", expires_in: 7200 })],
    ["GET", "https://api.x.com/2/users/me", () => ({ data: { id: "5", username: "acme" } })]]);
  const c = await serve(p.root, "acme", { port: 0, fetch: n.fetch });
  t.after(() => c.server.close());
  const api = async (name, body, headers = { "x-connect-key": c.key }) => {
    const r = await fetch(`${c.origin}/api/${name}`, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) });
    return { status: r.status, text: await r.text(), get json() { return JSON.parse(this.text); } };
  };
  assert.equal((await api("state", undefined, {})).status, 403);
  assert.equal(await new Promise((ok) => http.get(c.origin + "/", { headers: { host: "evil.example" } }, (r) => { r.resume(); ok(r.statusCode); })), 403);
  assert.deepEqual((await api("state")).json.brand, { name: "Acme Bikes", accent: "#ffc46e" });

  const s = await api("buffer", { key: "buf-secret-123" });
  assert.deepEqual(s.json.choices.map((x) => x.platform), ["instagram", "x", "youtube"]); // no Google Business: it takes no video
  assert.ok(!s.text.includes("buf-secret-123"));
  assert.equal((await api("save", { picks: [{ platform: "instagram", account: "c-ig", via: "buffer" }] })).status, 200);
  const social = readFileSync(path.join(p.root, "brands/acme/social.json"), "utf8");
  assert.deepEqual(JSON.parse(social).platforms.instagram, { via: "buffer", account: "c-ig", hashtags: ["keep"], name: "acme" });
  assert.ok(!social.includes("buf-secret-123"));
  assert.equal(statSync(path.join(process.env.REEL_STUDIO_HOME, "social/acme.json")).mode & 0o777, 0o600);
  assert.equal((await api("save", { picks: [{ platform: "instagram", account: "someone-else", via: "buffer" }] })).status, 400);

  // Sign in with X: a forged callback is refused, the real one works once
  const { url } = (await api("signin", { id: "x", clientId: "cid", clientSecret: "x-secret" })).json;
  const state = new URL(url).searchParams.get("state");
  const back = (q) => fetch(`${c.origin}/callback?${q}`, { redirect: "manual" });
  assert.equal((await back("state=forged&code=1")).status, 400);
  assert.match((await back(`state=${state}&code=1`)).headers.get("location"), /ok=X/);
  assert.equal((await back(`state=${state}&code=1`)).status, 400);
  const after = await api("state");
  assert.ok(after.json.choices.some((x) => x.platform === "x" && x.via === "direct" && x.name === "@acme"));
  assert.ok(!/x-token|x-secret/.test(after.text));
});
function bufferRoutes() { const n = bufferNet(() => assert.fail("must not post")); return ["https://uploads.buffer.com", "https://api.buffer.com"].map((u) => ["POST", u, async (c) => (await n.fetch(c.url, c)).json()]); }

test("command: preview never posts and hands out no code while something is wrong", () => {
  const p = project({ platforms: { instagram: bufferPlatforms.instagram }, secrets: bufferSecrets });
  const cli = (...a) => spawnSync(process.execPath, [path.join(ROOT, "social/cli.mjs"), ...a], { cwd: p.root, encoding: "utf8" });
  const ok = cli("post", p.rel);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /PREVIEW, nothing posted[\s\S]*#cycling[\s\S]*Code for exactly this: [0-9a-f]{8}/);
  assert.equal(cli("post", p.rel, "--confirm", "00000000").status, 1);
  assert.match(cli("status").stdout, /✅ Instagram/);
  rmSync(path.join(process.env.REEL_STUDIO_HOME, "social/acme.json"));
  const bad = cli("post", p.rel);
  assert.equal(bad.status, 1);
  assert.doesNotMatch(bad.stdout, /Code for/);
  assert.match(cli("status").stdout, /sign in again/);
});
