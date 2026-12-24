# Changelog

What changed in each release of the `reel-studio` package (npm, PyPI, Homebrew, GHCR and the agent plugins, which
all share one version). Newest first. Versions follow [semver](https://semver.org); while it is 0.x, a minor bump
can change how a command behaves.

## 0.3.1 (2026-12-24)

- **For people without a product too**: a faceless channel, a theme page, lessons, podcast or music clips, a creator's own name, or one
  video for fun. `setup` no longer assumes a website, `new-brand` helps find the angle, the repeatable format, name, look, narrator and first
  ideas, and `make-video` covers facts and sources, series that don't repeat themselves, and AI labels.
- README, website and package descriptions say so.

## 0.3.0 (2026-12-24)

- **Sound effects**: `scripts/sfx.mjs` finds free CC0 sounds (Openverse), records source and licence, and finds where
  each one hits. `Studio.sfx(name, time)` marks the moment in the composition, `render.mjs sfx` lists them and
  `mix_audio.py` lands the hit on the picture, so sounds follow a re-timed cut (#8).
- **Speed ramps** on footage and plates: `Studio.video(el, { from, speed, duration })`.
- **Checks**: `text-qa` warns about lines gone before they can be read and anything drawn over a face (macOS only);
  `qa-video.sh` adds `cuts.jpg` (the frames around every cut) and `phone_sheet.jpg` (every second at phone width).
- **Posting, optional** (`social/`, `reel-studio social`, the `post-social` skill): the agent uses a posting connector the person already has, or fills in the post in
  their own browser, so there is nothing to sign up for. The kit can also connect a brand's Instagram, TikTok, YouTube,
  Facebook, LinkedIn, X, Threads, Pinterest, Bluesky and Mastodon with one Buffer sign-in, or six of them with your own
  developer apps. Sign-ins and keys never pass through the chat or the project. Nothing is posted without a yes to an exact
  preview, and the same video never goes out twice by accident. Tested against stand-ins, not yet on real accounts.
- **README and website rewritten for marketers, founders and creators**: one message to set up, then what you can ask for.
  Technical detail moved to `docs/advanced.md`; no feature was removed. `make-video` can plan several posts at once.
- **It adapts to the person**: each brand keeps *What they like* (voice, length, looks, how they review and post) and the next video starts from it.
- **"Set it up for me"**: `setup` is a conversation now. It picks plugin, npm, Python, Homebrew, Docker or a clone by itself.
- **Anonymous usage counts, on by default**: installs, updates, the first picture and video, videos rendered into `export/`, failed
  renders and posts, with a random ID, the kit version, the system and names from fixed lists: looks, engines, formats, the kind and
  length of the video, the kit features it uses, how many brands and videos (as a range), the network and whether it was scheduled,
  and the kind of error. Never brands, files, text, prompts or videos. Turn it off with `npx reel-studio usage off`,
  `REEL_STUDIO_USAGE=off` or `DO_NOT_TRACK=1`. Details: `usage/README.md`.
- `make-video` has `motion.md` (how things move, and what looks generated) and `sound.md`.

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
