// Instagram and Facebook Pages with the person's own Meta app (Reels publishing + local file upload).
import { readFileSync } from "node:fs";
import { SocialError, poll, request } from "../lib.mjs";
import { META } from "../oauth.mjs";

const G = `https://graph.facebook.com/${META}`;
const pageToken = (ctx, t) => {
  const token = ctx.secrets.meta?.pages?.[t.account]?.token;
  if (!token) throw new SocialError("Instagram and Facebook need you to sign in again.", { rejected: true });
  return token;
};
async function send(ctx, url, token, video) {
  if (new URL(url).host !== "rupload.facebook.com") throw new SocialError("Meta sent the upload somewhere unexpected; stopped.");
  const { data } = await request(ctx, url, { method: "POST", timeout: 10 * 60_000, body: readFileSync(video.file),
    headers: { Authorization: `OAuth ${token}`, offset: "0", file_size: String(video.size), "Content-Type": "application/octet-stream" } });
  if (!data.success) throw new SocialError(`Meta could not read the video: ${data.debug_info?.message || "no reason given"}`);
}

export const check = (t, post, video) => t.platform !== "facebook" ? []
  : video.duration < 3 || video.duration > 90 || video.height <= video.width ? ["Facebook Reels must be vertical and 3 to 90 seconds long."] : [];
export const notes = () => [];

export async function publish(ctx, t, post, video) {
  const token = pageToken(ctx, t), auth = { Authorization: `Bearer ${token}` };
  return t.platform === "instagram" ? instagram(ctx, t, post, video, token, auth) : facebook(ctx, t, post, video, token, auth);
}

async function instagram(ctx, t, post, video, token, auth) {
  const { data: c } = await request(ctx, `${G}/${t.account}/media`, { method: "POST", headers: auth, json: {
    media_type: "REELS", upload_type: "resumable", caption: t.caption, is_ai_generated: post.aiGenerated,
    ...(post.coverSecond != null && { thumb_offset: Math.round(post.coverSecond * 1000) }) } });
  await send(ctx, c.uri || `https://rupload.facebook.com/ig-api-upload/${META}/${c.id}`, token, video);
  const ready = await poll(ctx, async () => {
    const { data } = await request(ctx, `${G}/${c.id}?fields=status,status_code`, { headers: auth });
    if (["ERROR", "EXPIRED"].includes(data.status_code)) throw new SocialError(`Instagram could not process the video: ${data.status || data.status_code}`);
    return data.status_code === "FINISHED";
  });
  if (!ready) throw new SocialError("Instagram is taking too long to process the video. Nothing was posted; try again later.");
  ctx.commit();
  const { data: m } = await request(ctx, `${G}/${t.account}/media_publish`, { method: "POST", headers: auth, json: { creation_id: c.id } });
  const link = await request(ctx, `${G}/${m.id}?fields=permalink`, { headers: auth }).catch(() => null);
  return { state: "posted", id: m.id, url: link?.data.permalink };
}

async function facebook(ctx, t, post, video, token, auth) {
  const { data: s } = await request(ctx, `${G}/${t.account}/video_reels`, { method: "POST", headers: auth, json: { upload_phase: "start" } });
  await send(ctx, s.upload_url || `https://rupload.facebook.com/video-upload/${META}/${s.video_id}`, token, video);
  ctx.commit();
  await request(ctx, `${G}/${t.account}/video_reels`, { method: "POST", headers: auth, json: {
    upload_phase: "finish", video_id: s.video_id, video_state: "PUBLISHED", description: t.caption, is_ai_generated: post.aiGenerated } });
  return follow(ctx, t, s.video_id);
}

export async function follow(ctx, t, id, tries = 24) {
  const auth = { Authorization: `Bearer ${pageToken(ctx, t)}` };
  let out;
  try {
    out = await poll(ctx, async () => {
      const { data } = await request(ctx, `${G}/${id}?fields=status,permalink_url`, { headers: auth });
      const st = data.status || {};
      const err = st.processing_phase?.error?.message || st.publishing_phase?.error?.message;
      if (err || st.video_status === "error") return { state: "failed", id, note: err || "Facebook could not process the video." };
      if (/^complete/.test(st.publishing_phase?.status || "")) return { state: "posted", id, url: data.permalink_url && new URL(data.permalink_url, "https://www.facebook.com").href };
    }, { tries });
  } catch { /* accepted already; only the check failed */ }
  return out || { state: "processing", id, note: "Facebook is still processing it." };
}
