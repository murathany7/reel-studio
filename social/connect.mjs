// The connect page: a page on this computer where the person signs in or pastes a key, so secrets never pass
// through the chat. Only this computer can open it, and only with the one-time address printed at the start.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SocialError, brandDir, choices, choose, chooseClear, loadSocial, saveSecrets } from "./lib.mjs";
import { APPS, begin, finish, redirectFor, register } from "./oauth.mjs";
import * as buffer from "./platforms/buffer.mjs";
import { makeContext } from "./post.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

function look(root, brand) {
  const dir = brandDir(root, brand);
  const readme = path.join(dir, "README.md"), tokens = path.join(dir, "tokens.css");
  const title = existsSync(readme) && readFileSync(readme, "utf8").match(/^# (.+)$/m)?.[1];
  const css = existsSync(tokens) ? readFileSync(tokens, "utf8") : "";
  const value = (name, depth = 0) => { // --accent may point at another token
    const v = css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
    const ref = v?.match(/^var\(--([\w-]+)\)$/)?.[1];
    return ref && depth < 4 ? value(ref, depth + 1) : v;
  };
  const accent = value("accent");
  return { name: title && !title.startsWith("<") ? title : brand, accent: /^#[0-9a-f]{3,8}$/i.test(accent || "") ? accent : null };
}

const page = (title, text) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>
<style>:root{color-scheme:light dark}body{font:18px/1.5 system-ui,sans-serif;max-width:32em;margin:18vh auto;padding:0 24px}h1{font-size:30px;margin:0 0 8px}</style><h1>${title}</h1><p>${text}</p></html>`;

export async function serve(root, brand, { port = 4180, ...io } = {}) {
  const ctx = makeContext(root, brand, io);
  const key = randomBytes(18).toString("base64url");
  const waiting = new Map(); // state → sign-in in progress
  let origin;

  const state = () => {
    return { brand: look(root, brand), buffer: !!ctx.secrets.buffer, choices: choices(root, brand, ctx.secrets),
      apps: Object.entries(APPS).filter(([, a]) => !a.builtIn).map(([id, a]) => ({ id, label: a.label, note: a.note, portal: a.portal, idLabel: a.idLabel || "Client ID", secret: a.secret,
        redirect: redirectFor(id, port), connected: !!ctx.secrets[id]?.accessToken })) };
  };

  const wait = (id, app, chat = false) => {
    const b = begin(id, app, port);
    waiting.set(b.state, { ...b.pending, app, chat, until: Date.now() + 10 * 60_000 });
    return b.url;
  };
  /** The short way: straight to Buffer's sign-in, and from there back to the chat. */
  const signIn = async () => wait("buffer", await register(ctx, "buffer", port), true);

  const actions = {
    async buffer({ key: k }) {
      if (typeof k !== "string" || !k.trim()) throw new SocialError("Paste the key first.");
      const accounts = await buffer.accounts({ ...ctx, secrets: { buffer: { key: k.trim() } } });
      if (!accounts.length) throw new SocialError("The key works, but no accounts are connected in Buffer yet. Connect them there, then try again.");
      ctx.secrets.buffer = { key: k.trim(), accounts };
      saveSecrets(brand, ctx.secrets);
      return state();
    },
    async refresh() {
      if (ctx.secrets.buffer) { ctx.secrets.buffer.accounts = await buffer.accounts(ctx); saveSecrets(brand, ctx.secrets); }
      return state();
    },
    async signin({ id, clientId, clientSecret }) {
      if (id === "buffer") return { url: wait("buffer", await register(ctx, "buffer", port)) };
      const a = Object.hasOwn(APPS, id) && APPS[id];
      if (!a) throw new SocialError("Unknown network.");
      let app = { clientId: String(clientId || "").trim(), clientSecret: String(clientSecret || "").trim() };
      const old = ctx.secrets[id];
      if (!app.clientId && !app.clientSecret && old?.clientId) app = { clientId: old.clientId, clientSecret: old.clientSecret }; // signing in again
      if (!app.clientId || (a.secret === "required" && !app.clientSecret)) throw new SocialError("Fill in both boxes first.");
      return { url: wait(id, app) };
    },
    async save({ picks }) {
      const all = state().choices, chosen = new Map();
      for (const p of picks || []) {
        const c = all.find((x) => x.platform === p.platform && x.account === p.account && x.via === p.via);
        if (!c) throw new SocialError("That account is no longer in the list. Reload the page.");
        if (chosen.has(c.platform)) throw new SocialError(`Pick one ${c.label} account for this brand.`);
        chosen.set(c.platform, c);
      }
      const off = Object.keys(loadSocial(root, brand).platforms).filter((p) => !chosen.has(p)).map((p) => [p, null]);
      choose(root, brand, Object.fromEntries([...off, ...chosen]));
      return { saved: [...chosen.values()].map((c) => `${c.label} (${c.name})`) };
    },
    async forget() { // signs this computer out; the brand's choices stay
      ctx.secrets = {};
      saveSecrets(brand, ctx.secrets);
      return state();
    },
  };

  const server = http.createServer(async (req, res) => {
    const reply = (code, body, type = "application/json") => {
      res.writeHead(code, { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'" });
      res.end(type === "application/json" ? JSON.stringify(body) : body);
    };
    try {
      // Only this computer's own names: stops a website from reaching the page through a DNS trick
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) return reply(403, { error: "Open this page on this computer." });
      const url = new URL(req.url, origin);
      if (req.method === "GET" && url.pathname === "/") return reply(200, readFileSync(path.join(HERE, "connect.html"), "utf8"), "text/html");
      if (req.method === "GET" && url.pathname === "/callback") {
        const w = waiting.get(url.searchParams.get("state"));
        waiting.delete(url.searchParams.get("state"));
        const back = (msg) => {
          if (w.chat) { // nothing left to do in the browser
            reply(msg.error ? 400 : 200, page(msg.error ? "That didn't work" : "You're connected", msg.error ? "Nothing was changed. Go back to the chat to try again." : "You can close this tab and go back to the chat."), "text/html");
            return void server.emit("signed-in", msg);
          }
          res.writeHead(302, { Location: `${origin}/#${new URLSearchParams({ k: key, ...msg })}`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }); res.end(); };
        if (!w || w.until < Date.now()) return reply(400, "This sign-in is too old. Go back to the connect page and try again.", "text/plain");
        const code = url.searchParams.get("code");
        if (!code) return back({ error: `${APPS[w.id].label} sign-in was cancelled.` });
        try { ctx.secrets[w.id] = await finish(ctx, w, code, w.app); } catch (e) {
          if (!(e instanceof SocialError)) throw e;
          return back({ error: e.message });
        }
        saveSecrets(brand, ctx.secrets);
        if (w.chat) chooseClear(root, brand, ctx.secrets);
        return back({ ok: APPS[w.id].label });
      }
      if (!url.pathname.startsWith("/api/") || !same(req.headers["x-connect-key"] || "", key)) return reply(403, { error: "This page has expired. Ask for a new link." });
      const name = url.pathname.slice(5);
      if (req.method === "GET" && name === "state") return reply(200, state());
      if (req.method !== "POST" || !Object.hasOwn(actions, name)) return reply(404, { error: "Not found" });
      let raw = "";
      for await (const d of req) if ((raw += d).length > 20_000) return reply(413, { error: "Too long" });
      const out = await actions[name](JSON.parse(raw || "{}"));
      reply(200, out);
      if (name === "save") server.emit("saved", out.saved);
    } catch (e) {
      const known = e instanceof SocialError;
      if (!known) console.error(`connect page: ${e.message}`);
      reply(known ? 400 : 500, { error: known ? e.message : "Something went wrong here. Try again." });
    }
  });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", resolve); });
  port = server.address().port;
  origin = `http://127.0.0.1:${port}`;
  return { server, signIn, url: `${origin}/#k=${key}`, origin, key };
}
