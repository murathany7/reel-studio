// YouTube with the person's own Google app (resumable upload).
import { readFileSync } from "node:fs";
import { SocialError, request } from "../lib.mjs";
import { accessToken } from "../oauth.mjs";

export const check = () => [];
export const notes = () => ["Until Google has audited your app, it keeps these uploads private."];

export async function publish(ctx, t, post, video) {
  const token = await accessToken(ctx, "youtube"), s = t.settings;
  const wanted = s.privacy || "public";
  const r = await request(ctx, "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", { method: "POST",
    headers: { Authorization: `Bearer ${token}`, "X-Upload-Content-Length": String(video.size), "X-Upload-Content-Type": "video/mp4" },
    json: { snippet: { title: t.title, description: t.caption, categoryId: String(s.category || "22") },
      status: { privacyStatus: wanted, selfDeclaredMadeForKids: s.madeForKids === true, containsSyntheticMedia: post.aiGenerated } } });
  const to = new URL(r.headers.get("location") || "https://invalid.invalid");
  if (to.protocol !== "https:" || !to.host.endsWith(".googleapis.com")) throw new SocialError("YouTube sent the upload somewhere unexpected; stopped.");
  ctx.commit();
  const { data } = await request(ctx, to.href, { method: "PUT", body: readFileSync(video.file), timeout: 10 * 60_000, headers: { Authorization: `Bearer ${token}`, "Content-Type": "video/mp4" } });
  const got = data.status?.privacyStatus;
  return { state: "posted", id: data.id, url: `https://youtu.be/${data.id}`,
    ...(got && got !== wanted && { note: `YouTube made it ${got}, not ${wanted} (your Google app isn't audited yet).` }) };
}
