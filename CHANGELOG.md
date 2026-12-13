# Changelog

What changed in each release of the `reel-studio` package (npm, PyPI, Homebrew, GHCR and the agent plugins, which
all share one version). Newest first. Versions follow [semver](https://semver.org); while it is 0.x, a minor bump
can change how a command behaves.

## 0.2.8 (2026-12-13)

- **`reel-studio lint`** (`scripts/lint.mjs`): checks compositions before a render, without Chrome. It catches what
  makes two renders of a frame differ (`Date.now`, `setTimeout`, `requestAnimationFrame`, unseeded `Math.random`,
  CSS animations and transitions, `autoplay`, `.play()`) and what breaks a render (no `Studio.setup`, no runtime,
  no `#stage`), and warns about assets loaded from the network. Give it a page or a folder. `--json` is for agents,
  and `// lint-ignore` silences one line. `make-video` runs it before every render.
- **`reel-studio doctor`** (`scripts/doctor.sh`): the tool check `init` prints (Node, Chrome, ffmpeg, the
  renderer; Blender, whisper-cpp, Rhubarb, Kokoro optional), runnable on its own. Exits 1 while a required tool is
  missing.
- **`render.mjs layout-qa`**: flags text that is cut off, overlapping or outside its box, words split across
  lines, things outside `.safe`, and broken images (contributed by huseyinkesmez, #15).
- **Encodes are deterministic on every machine**: x264 now uses 4 fixed slices instead of frame threads. With
  ffmpeg 9 on macOS, frame threads made `--workers 4` and `--workers 1` give different MP4s from identical frames.
  Files are about 2% larger.
- Renderer dependencies updated: playwright-core, pixi.js, Rive (#16, #17).
- `CHANGELOG.md` and `CODE_OF_CONDUCT.md`.

## 0.2.7 (2026-11-04)

- Talks to marketers like a producer: what makes reels work, plus a free local AI voice (Kokoro).
- x264 bitrate capped at 12 Mbit/s, so grain-heavy looks stay a sensible size.
- No videos in the repo: README GIFs and production renders are ignored.
- CI: Linux for PRs, pushes and releases; macOS weekly and on demand. Releases publish the GitHub Release and
  Homebrew only after tests pass and npm/PyPI are out.

## 0.2.6 (2026-11-04)

- **Looks**: shared art directions (neon-noir, toon-3d, photoreal, editorial, kinetic-type, retro-film,
  paper-collage), so one brand can have many.
- **Reel layer**: captions, beat cuts, transitions, four formats from one composition, Rive, parallel renders.
- **Lip sync**: Rhubarb mouth shapes for the SVG rig, mascot images, Three.js and Blender.
- Motion blur and readability QA. One repo for Claude Code, Codex and Copilot. The desk opens from the chat.
- SVG rig: eyes stay in place when they blink.

## 0.2.5 (2026-11-04)

- Release workflow back, idempotent per target (npm, PyPI, GHCR, GitHub Release, Homebrew).
- Plate seek ignores a stale frame callback after the first seek.

## 0.2.4 (2026-11-03)

- **Desk**: an optional local review app with frame notes, approvals and agent runs.
- Plate seek waits until the frame is painted, not just seeked.
- Docker image on GHCR; PyPI and Homebrew packages; `npx reel-studio init`; Claude Code plugin.

## 0.1.0 (2026-11-02)

- First release: deterministic HTML → MP4/PNG renderer, engine adapters, skills and templates.
