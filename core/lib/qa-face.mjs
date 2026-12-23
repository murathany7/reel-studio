/* Is anything drawn over a person's face? Part of text-qa (core/render.mjs).
 *
 * Each sampled moment is shot twice: as it is, and with only the pictures left (img, video, canvas). Faces are looked
 * for in the second shot, and a face is covered when enough of its pixels differ between the two: a caption, a card, a
 * sticker. A grade, grain or light vignette over the whole picture changes pixels too little to count.
 *
 * Faces are found by macOS's Vision framework (core/lib/faces.swift, needs Xcode's command line tools), on the machine.
 * Elsewhere the report says it was not checked. An overlay that belongs there opts out with data-qa-ignore="face".
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { decode } from "./blend.mjs";

export const COVERED = 0.12;   // share of the face
const CHANGED = 48;            // levels out of 255
const MIN_FACE = 0.08;         // of the frame's short side: smaller faces are background

/** Why faces can't be looked for here, or "" when they can. xcode-select is asked first: without the tools, calling
 *  `swift` would open an install window. */
export function unavailable() {
  if (process.platform !== "darwin") return "faces are only looked for on macOS";
  const ok = (cmd, args) => spawnSync(cmd, args, { stdio: "ignore" }).status === 0;
  return ok("xcode-select", ["-p"]) && ok("xcrun", ["--find", "swift"]) ? "" : "needs Xcode's command line tools";
}

/** Boxes per file: { [file]: [[x, y, w, h], …] } */
export function findFaces(files) {
  const r = spawnSync("swift", [fileURLToPath(new URL("./faces.swift", import.meta.url)), ...files], { encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`Looking for faces failed: ${(r.stderr || String(r.error)).trim().split("\n")[0]}`);
  return Object.fromEntries(r.stdout.trim().split("\n").filter(Boolean).map((l) => { const { file, faces } = JSON.parse(l); return [file, faces]; }));
}

// In-page: are there pictures at all, and show only them (with what opted out hidden in both shots)
export const HAS_PICTURES = `[...document.querySelectorAll("#stage img, #stage video, #stage canvas")].some((e) => {
  const r = e.getBoundingClientRect(); return r.width * r.height > 0.05 * innerWidth * innerHeight; })`;
export const PICTURES_ONLY = `(() => {
  for (const e of document.querySelectorAll("#stage img, #stage video, #stage canvas"))
    if (getComputedStyle(e).visibility === "visible" && !e.closest("[data-qa-ignore~=face]")) e.setAttribute("data-qa-picture", "");
  const s = document.createElement("style"); s.id = "__qa_pictures";
  s.textContent = "#stage *{visibility:hidden!important} #stage [data-qa-picture]{visibility:visible!important}";
  document.head.append(s); })()`;
export const ALL_BACK = `(() => { document.getElementById("__qa_pictures")?.remove();
  for (const e of document.querySelectorAll("[data-qa-picture]")) e.removeAttribute("data-qa-picture"); })()`;
export const HIDE_IGNORED = `(() => { const s = document.createElement("style"); s.id = "__qa_ignored";
  s.textContent = "#stage [data-qa-ignore~=face], #stage [data-qa-ignore~=face] *{visibility:hidden!important}"; document.head.append(s); })()`;
export const SHOW_IGNORED = `document.getElementById("__qa_ignored")?.remove()`;

/** Share of each face's pixels that something else is drawn over. Small faces are left out. */
export function coverage(fullPng, picturesPng, faces) {
  if (!faces.length) return [];
  const A = decode(fullPng), B = decode(picturesPng), min = MIN_FACE * Math.min(A.width, A.height);
  return faces.filter(([, , w]) => w >= min).map(([x, y, w, h]) => {
    let n = 0, hit = 0;
    for (let j = Math.max(0, y); j < Math.min(A.height, y + h); j++) {
      for (let i = Math.max(0, x); i < Math.min(A.width, x + w); i++) {
        const a = (j * A.width + i) * A.channels, b = (j * B.width + i) * B.channels;
        n++;
        if (Math.max(Math.abs(A.data[a] - B.data[b]), Math.abs(A.data[a + 1] - B.data[b + 1]), Math.abs(A.data[a + 2] - B.data[b + 2])) > CHANGED) hit++;
      }
    }
    return { box: [x, y, w, h], covered: n ? hit / n : 0 };
  });
}
