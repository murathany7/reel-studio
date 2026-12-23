// "Sign in with…" for people who use their own developer app: one description per network, one flow for all.
// The browser goes to the network, the network sends it back to the local connect page with a one-time code.
import { createHash, randomBytes } from "node:crypto";
import { request, saveSecrets, SocialError } from "./lib.mjs";

export const META = "v27.0"; // Graph API version

const basic = (id, secret) => "Basic " + Buffer.from(`${encodeURIComponent(id)}:${encodeURIComponent(secret)}`).toString("base64");

const MCP = "https://mcp.buffer.com/mcp";
export const APPS = {
  buffer: { // Buffer's door for AI tools: no key, no app of your own, the person only signs in and approves
    label: "Buffer", host: "localhost", builtIn: true, note: "Connect your social accounts in Buffer, then sign in again.",
    authorize: "https://auth.buffer.com/auth", token: "https://auth.buffer.com/token", register: "https://auth.buffer.com/reg", pkce: "base64url",
    scope: "account:read posts:read posts:write assets:read assets:write offline_access", extra: { prompt: "consent", resource: MCP }, resource: MCP,
    accounts: async (ctx, s) => (await import("./platforms/buffer.mjs")).accounts({ ...ctx, secrets: { buffer: s } }),
  },
  meta: {
    label: "Instagram and Facebook", portal: "https://developers.facebook.com/apps", secret: "required", host: "localhost",
    note: "Needs an Instagram business or creator account linked to a Facebook Page, and a Meta app of your own.",
    authorize: `https://www.facebook.com/${META}/dialog/oauth`,
    scope: "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement,pages_manage_posts",
    async exchange(ctx, app, q) {
      const url = `https://graph.facebook.com/${META}/oauth/access_token`;
      const short = (await request(ctx, url, { method: "POST", form: { client_id: app.clientId, client_secret: app.clientSecret, redirect_uri: q.redirect, code: q.code } })).data;
      return (await request(ctx, url, { method: "POST", form: { grant_type: "fb_exchange_token", client_id: app.clientId, client_secret: app.clientSecret, fb_exchange_token: short.access_token } })).data;
    },
    async accounts(ctx, s) {
      const list = [];
      s.pages = {};
      let url = `https://graph.facebook.com/${META}/me/accounts?limit=100&fields=id,name,access_token,instagram_business_account{id,username}`;
      while (url) {
        const { data } = await request(ctx, url, { headers: { Authorization: `Bearer ${s.accessToken}` } });
        for (const p of data.data || []) {
          s.pages[p.id] = { token: p.access_token };
          list.push({ platform: "facebook", account: p.id, name: p.name });
          const ig = p.instagram_business_account;
          if (ig) { s.pages[ig.id] = { token: p.access_token }; list.push({ platform: "instagram", account: ig.id, name: "@" + ig.username }); }
        }
        url = data.paging?.next && new URL(data.paging.next).host === "graph.facebook.com" ? data.paging.next : null;
      }
      return list;
    },
  },
  tiktok: {
    label: "TikTok", portal: "https://developers.tiktok.com/apps", secret: "required", host: "127.0.0.1", idParam: "client_key", idLabel: "Client key",
    note: "Sends the video to your TikTok inbox; you add the caption and press Post in the app.",
    authorize: "https://www.tiktok.com/v2/auth/authorize/", scope: "user.info.basic,video.upload", pkce: "hex",
    token: "https://open.tiktokapis.com/v2/oauth/token/",
    async accounts(ctx, s) {
      const { data } = await request(ctx, "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", { headers: { Authorization: `Bearer ${s.accessToken}` } });
      const u = data.data?.user;
      if (!u?.open_id) throw new SocialError("TikTok signed in but did not say which account.");
      return [{ platform: "tiktok", account: u.open_id, name: u.display_name || "TikTok" }];
    },
  },
  youtube: {
    label: "YouTube", portal: "https://console.cloud.google.com/apis/credentials", secret: "required", host: "127.0.0.1",
    note: "Google keeps uploads private until it has audited your app.",
    authorize: "https://accounts.google.com/o/oauth2/v2/auth", pkce: "base64url", extra: { access_type: "offline", prompt: "consent" },
    scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly",
    token: "https://oauth2.googleapis.com/token",
    async accounts(ctx, s) {
      const { data } = await request(ctx, "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: `Bearer ${s.accessToken}` } });
      return (data.items || []).map((c) => ({ platform: "youtube", account: c.id, name: c.snippet.title }));
    },
  },
  linkedin: {
    label: "LinkedIn", portal: "https://www.linkedin.com/developers/apps", secret: "required", host: "localhost",
    note: "Posts to your own profile. Company pages go through Buffer. LinkedIn asks you to sign in again about every 60 days.",
    authorize: "https://www.linkedin.com/oauth/v2/authorization", scope: "openid profile w_member_social",
    token: "https://www.linkedin.com/oauth/v2/accessToken",
    async accounts(ctx, s) {
      const { data } = await request(ctx, "https://api.linkedin.com/v2/userinfo", { headers: { Authorization: `Bearer ${s.accessToken}` } });
      return [{ platform: "linkedin", account: `urn:li:person:${data.sub}`, name: data.name }];
    },
  },
  x: {
    label: "X", portal: "https://console.x.com", secret: "optional", host: "127.0.0.1",
    note: "X charges your developer account for each post.",
    authorize: "https://x.com/i/oauth2/authorize", scope: "tweet.read tweet.write users.read media offline.access", pkce: "base64url",
    token: "https://api.x.com/2/oauth2/token", basicAuth: true,
    async accounts(ctx, s) {
      const { data } = await request(ctx, "https://api.x.com/2/users/me", { headers: { Authorization: `Bearer ${s.accessToken}` } });
      return [{ platform: "x", account: data.data.id, name: "@" + data.data.username }];
    },
  },
};

export const redirectFor = (id, port) => `http://${APPS[id].host}:${port}/callback`;

/** The sign-in address, and what the callback needs to finish. */
export function begin(id, app, port) {
  const a = APPS[id];
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const redirect = redirectFor(id, port);
  const q = new URLSearchParams({ [a.idParam || "client_id"]: app.clientId, redirect_uri: redirect, response_type: "code", scope: a.scope, state, ...a.extra });
  if (a.pkce) { // TikTok wants the hash in hex, everyone else in base64url
    q.set("code_challenge", createHash("sha256").update(verifier).digest(a.pkce));
    q.set("code_challenge_method", "S256");
  }
  return { url: `${a.authorize}?${q}`, state, pending: { id, verifier, redirect } };
}

/** Buffer gives each installation its own id on request; no secret is involved. */
export async function register(ctx, id, port) {
  const redirect = redirectFor(id, port), old = ctx.secrets[id];
  if (old?.clientId && old.redirect === redirect) return { clientId: old.clientId, redirect };
  const { data } = await request(ctx, APPS[id].register, { method: "POST", json: { client_name: "Reel Studio", application_type: "native", redirect_uris: [redirect],
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: APPS[id].scope } });
  if (!data.client_id) throw new SocialError(`${APPS[id].label} did not let this computer sign in.`, { rejected: true });
  return { clientId: data.client_id, redirect };
}

const keep = (s, t) => ({ ...s, accessToken: t.access_token, refreshToken: t.refresh_token || s.refreshToken,
  expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : null });

async function tokenCall(ctx, id, app, form) {
  const a = APPS[id];
  const headers = a.basicAuth && app.clientSecret ? { Authorization: basic(app.clientId, app.clientSecret) } : {};
  const body = { ...form, [a.idParam || "client_id"]: app.clientId };
  if (a.resource) body.resource = a.resource;
  if (app.clientSecret && !a.basicAuth) body.client_secret = app.clientSecret;
  const { data } = await request(ctx, a.token, { method: "POST", headers, form: body });
  if (!data.access_token) throw new SocialError(`${a.label} did not accept the sign-in${data.error_description ? `: ${data.error_description}` : ""}.`, { rejected: true });
  return data;
}

/** Code → tokens + the accounts they can post to. */
export async function finish(ctx, pending, code, app) {
  const a = APPS[pending.id];
  const t = a.exchange ? await a.exchange(ctx, app, { code, redirect: pending.redirect })
    : await tokenCall(ctx, pending.id, app, { grant_type: "authorization_code", code, redirect_uri: pending.redirect, ...(a.pkce && { code_verifier: pending.verifier }) });
  const s = keep({ ...app }, t);
  s.accounts = await a.accounts(ctx, s);
  if (s.pages) s.expiresAt = null; // Page tokens made from a long-lived sign-in don't run out
  if (!s.accounts.length && !a.builtIn) throw new SocialError(`Signed in to ${a.label}, but found no account it can post to. ${a.note}`);
  return s;
}

/** A working access token, refreshed (and saved, because refresh tokens are often single-use) when it is about to end. */
export async function accessToken(ctx, id) {
  const s = ctx.secrets[id];
  const again = () => new SocialError(`${APPS[id].label} needs you to sign in again.`, { rejected: true });
  if (!s?.accessToken) throw again();
  if (!s.expiresAt || s.expiresAt - Date.now() > 5 * 60_000) return s.accessToken;
  if (!s.refreshToken || !APPS[id].token) throw again();
  let t;
  try { t = await tokenCall(ctx, id, s, { grant_type: "refresh_token", refresh_token: s.refreshToken }); }
  catch (e) { throw e.rejected ? again() : e; }
  ctx.secrets[id] = keep(s, t);
  saveSecrets(ctx.brand, ctx.secrets);
  return ctx.secrets[id].accessToken;
}
