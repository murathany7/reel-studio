// X with the person's own app (v2 chunked media upload, then the post). X bills the app's owner per post.
import { openSync, readSync, closeSync } from "node:fs";
import { SocialError, poll, request } from "../lib.mjs";
import { accessToken } from "../oauth.mjs";

const API = "https://api.x.com/2";
const PART = 4 * 1024 * 1024;

export const check = () => [];
export const notes = (t) => [`X charges your developer account for this post (listed at ${/https?:\/\//.test(t.caption) ? "$0.20, because the caption has a link" : "$0.015"} in December 2026).`];

export async function publish(ctx, t, post, video) {
  const headers = { Authorization: `Bearer ${await accessToken(ctx, "x")}` };
  const { data: { data: m } } = await request(ctx, `${API}/media/upload/initialize`, { method: "POST", headers,
    json: { media_type: "video/mp4", total_bytes: video.size, media_category: "tweet_video" } });
  const fd = openSync(video.file, "r");
  try {
    for (let i = 0; i * PART < video.size; i++) {
      const b = Buffer.alloc(Math.min(PART, video.size - i * PART));
      if (readSync(fd, b, 0, b.length, i * PART) !== b.length) throw new SocialError("The video changed while it was uploading.");
      const body = new FormData();
      body.set("segment_index", String(i));
      body.set("media", new Blob([b]), "part.mp4");
      await request(ctx, `${API}/media/upload/${m.id}/append`, { method: "POST", headers, body, timeout: 5 * 60_000 });
    }
  } finally { closeSync(fd); }
  let { data: { data: f } } = await request(ctx, `${API}/media/upload/${m.id}/finalize`, { method: "POST", headers });
  if (f?.processing_info) {
    const ready = await poll(ctx, async () => {
      const { data } = await request(ctx, `${API}/media/upload?command=STATUS&media_id=${m.id}`, { headers });
      const p = data.data?.processing_info;
      if (p?.state === "failed") throw new SocialError(`X could not process the video: ${p.error?.message || "no reason given"}`);
      return !p || p.state === "succeeded";
    });
    if (!ready) throw new SocialError("X is taking too long to process the video. Nothing was posted; try again later.");
  }
  ctx.commit();
  const { data } = await request(ctx, `${API}/tweets`, { method: "POST", headers, json: { text: t.caption, media: { media_ids: [m.id] } } });
  return { state: "posted", id: data.data.id, url: `https://x.com/i/status/${data.data.id}` };
}
