// LinkedIn, the signed-in person's own profile, with their own app. Company pages need LinkedIn's approval: use Buffer.
import { openSync, readSync, closeSync } from "node:fs";
import { SocialError, poll, request } from "../lib.mjs";
import { accessToken } from "../oauth.mjs";

const API = "https://api.linkedin.com/rest";
const VERSION = "202611"; // each version lives at least a year: move it on before then

/** LinkedIn's "little text" reads these as markup unless escaped. # stays, so hashtags work. */
export const escapeText = (s) => s.replace(/[\\|{}@[\]()<>*_~]/g, "\\$&");

export const check = (t, post, video) => [
  ...(video.duration < 3 || video.duration > 1800 ? ["LinkedIn videos must be 3 seconds to 30 minutes long."] : []),
  ...(video.size > 500e6 ? ["LinkedIn takes videos up to 500 MB."] : []),
];
export const notes = () => [];

export async function publish(ctx, t, post, video) {
  const token = await accessToken(ctx, "linkedin");
  const headers = { Authorization: `Bearer ${token}`, "Linkedin-Version": VERSION, "X-Restli-Protocol-Version": "2.0.0" };
  const { data: { value: up } } = await request(ctx, `${API}/videos?action=initializeUpload`, { method: "POST", headers,
    json: { initializeUploadRequest: { owner: t.account, fileSizeBytes: video.size, uploadCaptions: false, uploadThumbnail: false } } });
  const ids = [];
  const fd = openSync(video.file, "r");
  try {
    for (const { uploadUrl, firstByte, lastByte } of up.uploadInstructions) {
      const to = new URL(uploadUrl);
      if (to.protocol !== "https:" || !to.host.endsWith(".linkedin.com")) throw new SocialError("LinkedIn sent the upload somewhere unexpected; stopped.");
      const body = Buffer.alloc(lastByte - firstByte + 1);
      if (readSync(fd, body, 0, body.length, firstByte) !== body.length) throw new SocialError("The video changed while it was uploading.");
      const r = await request(ctx, to.href, { method: "PUT", body, timeout: 10 * 60_000, headers: { "Content-Type": "application/octet-stream" } });
      ids.push((r.headers.get("etag") || "").replace(/^"|"$/g, ""));
    }
  } finally { closeSync(fd); }
  await request(ctx, `${API}/videos?action=finalizeUpload`, { method: "POST", headers,
    json: { finalizeUploadRequest: { video: up.video, uploadToken: up.uploadToken || "", uploadedPartIds: ids } } });
  const ready = await poll(ctx, async () => {
    const { data } = await request(ctx, `${API}/videos/${encodeURIComponent(up.video)}`, { headers });
    if (data.status === "PROCESSING_FAILED") throw new SocialError("LinkedIn could not process the video.");
    return data.status === "AVAILABLE";
  });
  if (!ready) throw new SocialError("LinkedIn is taking too long to process the video. Nothing was posted; try again later.");
  ctx.commit();
  const r = await request(ctx, `${API}/posts`, { method: "POST", headers, json: {
    author: t.account, commentary: escapeText(t.caption), visibility: "PUBLIC", lifecycleState: "PUBLISHED", isReshareDisabledByAuthor: false,
    distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
    content: { media: { id: up.video, title: t.title } } } });
  const id = r.headers.get("x-restli-id");
  return { state: "posted", id, url: id ? `https://www.linkedin.com/feed/update/${id}/` : undefined };
}
