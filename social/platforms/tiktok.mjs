// TikTok with the person's own app: the video lands in their TikTok inbox and they press Post there.
// Posting straight to the profile needs TikTok's audit (unaudited apps can only make private posts), so it is not offered.
import { openSync, readSync, closeSync } from "node:fs";
import { SocialError, poll, request } from "../lib.mjs";
import { accessToken } from "../oauth.mjs";

const API = "https://open.tiktokapis.com/v2/post/publish";
const CHUNK = 10_000_000;

/** TikTok's rule: whole file under 5 MB, else equal chunks with the remainder added to the last one. */
export function chunks(size) {
  const count = Math.max(1, Math.floor(size / CHUNK));
  const chunk = count === 1 ? size : CHUNK;
  return { chunk, count, ranges: Array.from({ length: count }, (_, i) => [i * chunk, i === count - 1 ? size : (i + 1) * chunk]) };
}

async function call(ctx, token, where, json) {
  const { data } = await request(ctx, `${API}/${where}/`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, json });
  if (data.error?.code && data.error.code !== "ok") throw new SocialError(`TikTok: ${data.error.message || data.error.code}`, { rejected: true });
  return data.data;
}

export const check = () => [];
export const notes = () => ["Goes to your TikTok inbox: open the notification, paste the caption and press Post."];

export async function publish(ctx, t, post, video) {
  const token = await accessToken(ctx, "tiktok");
  const { chunk, count, ranges } = chunks(video.size);
  const init = await call(ctx, token, "inbox/video/init", { source_info: { source: "FILE_UPLOAD", video_size: video.size, chunk_size: chunk, total_chunk_count: count } });
  const to = new URL(init.upload_url);
  if (to.protocol !== "https:" || !to.host.endsWith(".tiktokapis.com")) throw new SocialError("TikTok sent the upload somewhere unexpected; stopped.");
  const fd = openSync(video.file, "r");
  try {
    for (const [i, [from, end]] of ranges.entries()) {
      const body = Buffer.alloc(end - from);
      if (readSync(fd, body, 0, body.length, from) !== body.length) throw new SocialError("The video changed while it was uploading.");
      if (i === count - 1) ctx.commit();
      await request(ctx, to.href, { method: "PUT", body, timeout: 10 * 60_000, headers: { "Content-Type": "video/mp4", "Content-Range": `bytes ${from}-${end - 1}/${video.size}` } });
    }
  } finally { closeSync(fd); }
  return follow(ctx, t, init.publish_id);
}

export async function follow(ctx, t, id, tries = 24) {
  let out;
  try {
    const token = await accessToken(ctx, "tiktok");
    out = await poll(ctx, async () => {
      const s = await call(ctx, token, "status/fetch", { publish_id: id });
      if (s.status === "FAILED") return { state: "failed", id, note: `TikTok: ${s.fail_reason}` };
      if (s.status === "SEND_TO_USER_INBOX") return { state: "inbox", id, note: "Waiting in your TikTok inbox." };
      if (s.status === "PUBLISH_COMPLETE") return { state: "posted", id };
    }, { tries });
  } catch { /* uploaded already; only the check failed */ }
  return out || { state: "processing", id, note: "TikTok is still processing it." };
}
