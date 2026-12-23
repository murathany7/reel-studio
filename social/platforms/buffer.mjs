// Buffer: one sign-in, every network the person connected there. https://developers.buffer.com
// Two ways to talk to it: signed in (its MCP server, made for AI tools) or with a key the person made (its API).
import { openSync, readSync, closeSync } from "node:fs";
import path from "node:path";
import { NETWORKS, SocialError, poll, request } from "../lib.mjs";
import { APPS, accessToken } from "../oauth.mjs";

const API = "https://api.buffer.com", UPLOADS = "https://uploads.buffer.com/uploads";
const ONE_REQUEST = 95 * 1024 * 1024, PART = 48 * 1024 * 1024; // Buffer takes at most 100 MB per request
const SERVICE = { twitter: "x" }; // Buffer still calls X "twitter"

async function gql(ctx, key, query, variables = {}) {
  const { data } = await request(ctx, API, { method: "POST", headers: { Authorization: `Bearer ${key}` }, json: { query, variables } });
  if (data.errors?.length) {
    const e = data.errors[0], code = e.extensions?.code;
    if (code === "UNAUTHORIZED") throw new SocialError("Buffer doesn't recognise that key. Make a new one and paste it again.", { rejected: true });
    throw new SocialError(`Buffer: ${e.message}`, { rejected: !!code && code !== "UNEXPECTED" });
  }
  return data.data;
}

// ---- Signed in: the tools of Buffer's MCP server ----

/** The answer to our request out of a JSON or an event-stream reply. */
export function rpcReply(data, id) {
  const all = typeof data === "string"
    ? data.split(/\r?\n\r?\n/).map((ev) => ev.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n")).filter(Boolean)
      .map((d) => { try { return JSON.parse(d); } catch { return null; } })
    : [data].flat();
  return all.find((m) => m?.id === id);
}

async function rpc(ctx, method, params, notify = false) {
  const m = ctx.mcp, id = notify ? undefined : ++m.id;
  const r = await request(ctx, APPS.buffer.resource, { method: "POST", json: { jsonrpc: "2.0", id, method, params }, headers: {
    Authorization: `Bearer ${await accessToken(ctx, "buffer")}`, Accept: "application/json, text/event-stream",
    ...(m.session && { "Mcp-Session-Id": m.session }), ...(m.version && { "MCP-Protocol-Version": m.version }) } });
  if (r.headers.get("mcp-session-id")) m.session = r.headers.get("mcp-session-id");
  if (notify) return;
  const reply = rpcReply(r.data, id);
  if (!reply) throw new SocialError("Buffer's answer was cut off.");
  if (reply.error) throw new SocialError(`Buffer: ${reply.error.message}`, { rejected: true });
  return reply.result;
}

async function tool(ctx, name, args = {}) {
  if (!ctx.mcp?.ready) {
    ctx.mcp = { id: 0 };
    ctx.mcp.version = (await rpc(ctx, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "reel-studio", version: "1" } })).protocolVersion;
    await rpc(ctx, "notifications/initialized", undefined, true);
    ctx.mcp.ready = true;
  }
  const r = await rpc(ctx, "tools/call", { name, arguments: args });
  const text = (r.content || []).filter((c) => c.type === "text").map((c) => c.text);
  if (r.isError) throw new SocialError(`Buffer: ${text.join(" ").slice(0, 400) || "no reason given"}`, { rejected: true });
  if (r.structuredContent) return r.structuredContent;
  for (const t of text) { try { return JSON.parse(t); } catch { /* a note for people */ } }
  throw new SocialError(`Buffer answered ${name} in a way I don't understand.`);
}
/** The first value under `key`, wherever the answer keeps it. */
const dig = (o, key) => {
  if (!o || typeof o !== "object") return;
  if (!Array.isArray(o) && o[key] != null) return o[key];
  for (const v of Object.values(o)) { const f = dig(v, key); if (f != null) return f; }
};
const list = (o, key) => { const v = dig(o, key); return (Array.isArray(v) ? v : v?.edges || (Array.isArray(o) ? o : dig(o, "edges")) || []).map((e) => e.node || e); };

async function toolUpload(ctx, org, video) {
  const a = await tool(ctx, "upload_asset", { organizationId: org, file: { name: path.basename(video.file), size: video.size } });
  const text = JSON.stringify(a), url = text.match(/https:\/\/uploads\.buffer\.com\/[^"\\\s]+/)?.[0];
  if (!url) throw new SocialError("Buffer gave no place to send the video.");
  const [[, body]] = parts(video.file, video.size, video.size);
  const { data } = await request(ctx, url, { method: "PUT", body, timeout: 10 * 60_000, headers: { "Content-Type": "video/mp4" } });
  const id = data?.id || dig(a, "assetId") || dig(a, "id");
  if (!id) throw new SocialError("Buffer took the video but gave no id for it.");
  return id;
}

/** The same four jobs, whichever way the person connected. */
function desk(ctx) {
  const s = ctx.secrets.buffer;
  if (s?.key) return {
    orgs: async () => (await gql(ctx, s.key, "query { account { organizations { id name } } }")).account.organizations,
    channels: async (o) => (await gql(ctx, s.key, "query($o: OrganizationId!) { channels(input: { organizationId: $o }) { id name displayName service type isDisconnected isLocked } }", { o })).channels,
    upload: (org, video) => upload(ctx, s.key, org, video),
    create: async (input) => {
      const { createPost: r } = await gql(ctx, s.key,
        "mutation($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { id dueAt } } ... on MutationError { message } } }", { input });
      if (!r?.post) throw new SocialError(r?.message || "Buffer refused the post", { rejected: true });
      return r.post;
    },
    post: async (id) => (await gql(ctx, s.key, "query($id: PostId!) { post(input: { id: $id }) { status externalLink dueAt error { message } } }", { id })).post,
  };
  if (s?.accessToken) return {
    orgs: async () => list(await tool(ctx, "get_account"), "organizations"),
    channels: async (o) => list(await tool(ctx, "list_channels", { organizationId: o }), "channels"),
    upload: (org, video) => toolUpload(ctx, org, video),
    create: async (input) => {
      const r = await tool(ctx, "create_post", input), p = r.post || r;
      if (!p.id) throw new SocialError("Buffer took the post but gave no id for it.");
      return p;
    },
    post: async (id) => { const r = await tool(ctx, "get_post", { postId: id }); return r.post || r; },
  };
  throw new SocialError("Buffer isn't connected on this computer.", { rejected: true });
}

export async function accounts(ctx) {
  const d = desk(ctx);
  const found = [];
  for (const org of await d.orgs()) {
    for (const c of await d.channels(org.id)) {
      const platform = SERVICE[c.service] || c.service;
      if (!NETWORKS[platform]) continue; // Google Business and Start Page take no video
      found.push({ platform, account: c.id, org: org.id, type: c.type, name: c.displayName || c.name,
        ...((c.isDisconnected || c.isLocked) && { problem: c.isLocked ? "locked in Buffer (plan limit)" : "needs reconnecting in Buffer" }) });
    }
  }
  return found;
}

function* parts(file, size, step) {
  const fd = openSync(file, "r");
  try {
    for (let at = 0; at < size; at += step) {
      const b = Buffer.alloc(Math.min(step, size - at));
      let got = 0;
      while (got < b.length) got += readSync(fd, b, got, b.length - got, at + got) || (() => { throw new SocialError("The video changed while it was uploading."); })();
      yield [at, b];
    }
  } finally { closeSync(fd); }
}

async function upload(ctx, key, org, video) {
  const b64 = (s) => Buffer.from(s).toString("base64");
  const tus = { Authorization: `Bearer ${key}`, "Tus-Resumable": "1.0.0" };
  const start = { ...tus, "Upload-Length": String(video.size), "Upload-Metadata": `filename ${b64(path.basename(video.file))},organizationId ${b64(org)}` };
  const bytes = { "Content-Type": "application/offset+octet-stream" }, timeout = 10 * 60_000;
  let asset;
  try {
    if (video.size <= ONE_REQUEST) {
      const [[, body]] = parts(video.file, video.size, ONE_REQUEST);
      asset = (await request(ctx, UPLOADS, { method: "POST", headers: { ...start, ...bytes }, body, timeout })).data;
    } else {
      const r = await request(ctx, UPLOADS, { method: "POST", headers: start });
      const to = new URL(r.headers.get("location") || "", UPLOADS);
      if (to.host !== new URL(UPLOADS).host) throw new SocialError("Buffer sent the upload somewhere unexpected; stopped.");
      for (const [at, body] of parts(video.file, video.size, PART)) {
        asset = (await request(ctx, to.href, { method: "PATCH", headers: { ...tus, ...bytes, "Upload-Offset": String(at) }, body, timeout })).data;
      }
    }
  } catch (e) {
    if (e.status === 403) throw new SocialError("This Buffer key can't upload videos. Make a new key with every permission ticked and connect again.", { rejected: true });
    throw e;
  }
  if (!asset?.id) throw new SocialError("Buffer took the video but gave no id for it.");
  return asset.id;
}

const reminder = (t) => (t.platform === "instagram" && t.type === "profile") || (t.platform === "facebook" && t.type === "group");

/** What each network needs besides the caption. */
export function metadata(t, post, video) {
  const ai = post.aiGenerated, s = t.settings;
  const vertical = video.height > video.width;
  switch (t.platform) {
    case "instagram": return { instagram: { type: "reel", shouldShareToFeed: true, isAiGenerated: ai } };
    case "facebook": return { facebook: { type: vertical && video.duration >= 3 && video.duration <= 90 ? "reel" : "post" } };
    case "tiktok": return { tiktok: { isAiGenerated: ai, isBrandOrganic: s.promotesOwnBusiness !== false } };
    case "youtube": return { youtube: { title: t.title, categoryId: String(s.category || "22"), privacy: s.privacy || "public", madeForKids: s.madeForKids === true,
      isAiGenerated: ai, type: video.height >= video.width && video.duration <= 180 ? "short" : "regularVideo" } };
    case "x": return { twitter: { isAiGenerated: ai } };
    case "pinterest": return { pinterest: { boardServiceId: s.board } };
  }
}

export function check(t, post, video, secrets) {
  const out = [];
  if (video.size > 100 * 1024 * 1024 && !secrets.buffer?.key) out.push("Buffer takes videos up to 100 MB this way. Make a smaller one, or a shorter cut.");
  if (t.platform === "pinterest" && !t.settings.board) out.push("Pinterest needs a board id (platforms.pinterest.board in social.json).");
  if (t.problem) out.push(`${NETWORKS[t.platform]} ${t.problem}.`);
  return out;
}
export const notes = (t) => [
  ...(reminder(t) ? ["Buffer's phone app will remind you to post it by hand: this account type can't be automated."] : []),
  ...(t.platform === "tiktok" && t.settings.promotesOwnBusiness !== false ? ['TikTok will show the "Promotional content" label.'] : []),
];

export async function publish(ctx, t, post, video) {
  const d = desk(ctx);
  // One upload serves every channel of the same Buffer organisation
  const id = await (ctx.uploads[t.org] ||= d.upload(t.org, video));
  const thumb = post.coverSecond != null && ["instagram", "tiktok", "pinterest"].includes(t.platform) ? { metadata: { thumbnailOffset: Math.round(post.coverSecond * 1000) } } : {};
  const when = post.when === "now" ? { mode: "shareNow" } : post.when === "queue" ? { mode: "addToQueue" }
    : post.when === "draft" ? { mode: "addToQueue", saveToDraft: true } : { mode: "customScheduled", dueAt: post.when };
  const input = { channelId: t.account, text: t.caption, schedulingType: reminder(t) ? "notification" : "automatic", ...when,
    assets: [{ video: { id, ...thumb } }], ...(metadata(t, post, video) && { metadata: metadata(t, post, video) }) };
  ctx.commit();
  const r = await d.create(input);
  if (post.when === "draft") return { state: "draft", id: r.id, note: "Saved as a draft in Buffer." };
  if (post.when !== "now") return { state: "scheduled", id: r.id, at: r.dueAt };
  if (reminder(t)) return { state: "reminder", id: r.id, note: "Check your phone: Buffer will ask you to post it." };
  return follow(ctx, r.id);
}

/** Buffer says yes before the network does: wait for the network's answer. */
export async function follow(ctx, id, tries = 24) {
  let done;
  try {
    done = await poll(ctx, async () => {
      const post = await desk(ctx).post(id);
      return ["sent", "error", "draft"].includes(post.status) || (tries === 1 && post) ? post : null;
    }, { every: 5000, tries });
  } catch { /* the post is with Buffer either way; status can be asked again later */ }
  if (done?.status === "error") return { state: "failed", id, note: done.error?.message || "The network refused it." };
  if (done?.status === "sent") return { state: "posted", id, url: done.externalLink || undefined };
  if (done?.status === "scheduled") return { state: "scheduled", id, at: done.dueAt };
  if (done?.status === "draft") return { state: "draft", id };
  return { state: "processing", id, note: "Buffer is still sending it." };
}
