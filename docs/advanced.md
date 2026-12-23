# Advanced

Everything under the hood, for developers and the curious. You don't need any of it to make videos: your AI assistant uses it for you.
Start with the [README](../README.md).

## How it works

<p align="center"><img src="media/pipeline.svg" width="860" alt="Brief → Storyboard → You approve → HTML on one clock → Frame QA → MP4"></p>

- **Every video is an HTML page.** One clock (`t`) drives it; headless Chrome renders each frame; ffmpeg makes the MP4.
- **Every frame is a pure function of `t`.** Render frame 72 twice, get the same pixels. `npm test` checks it.
- **Nothing is invented.** Every product claim traces to a source in the brand's folder, and each piece passes the brand's `compliance.md`.
- **Every frame is checked.** Safe zones, text size, contrast, loudness, jumps and flashes, before delivery.

<p align="center"><img src="media/bike-logger-strip.jpg" alt="Frames from the Bike Logger reel"></p>

## Engines, all on one clock

<p align="center"><img src="media/engines-strip.jpg" alt="Blender, Three.js, SVG rig and Pixi frames"></p>

| You want | Engine |
|---|---|
| Text, UI, layouts | HTML/CSS + GSAP |
| Cartoon character | SVG rig · Lottie · Rive |
| Character that speaks the VO | Lip sync (Rhubarb mouth shapes) on an SVG rig, a mascot PNG, Three.js or Blender |
| Particles | Pixi.js |
| 3D, toon 3D | Three.js |
| Premium 3D, physics | Blender (pre-rendered plate) |
| Your live website | Page capture |

Mix them in one piece. The rules: [`engines/README.md`](../engines/README.md).

## Reel tools

| | |
|---|---|
| Captions | Word-timed captions from the VO transcript, in a few styles (`Studio.captions`) |
| Beat cuts | Cuts and pulses on the music's beats and bars (`scripts/beats.mjs` → `Studio.beats`) |
| Transitions | Fade, wipe, iris, push, slide, zoom, whip and more between layers, plus GL transitions between canvases and plates |
| Formats | One composition, rendered as 9:16, 4:5, 1:1 and 16:9 (`--formats all`) |
| Motion blur | Real shutter blur on fast moves (`--motion-blur 8`), still deterministic |

All of it in an 8-second demo: [`examples/reel-layer/`](../examples/reel-layer).

**Checked before you see it.** Every piece goes through frame QA: specs, 30 fps, loudness, jumps, frozen or black
frames, a blank first frame, flashing (WCAG), and the safe zones. Text QA (`node core/render.mjs text-qa`) checks
every text block for size, contrast against what is actually behind it, the 3-second hook, and text hidden under
the Reels buttons. Layout QA (`node core/render.mjs layout-qa`) flags text that is cut off or overlapping, words split
across lines and broken images. Commands: [`core/README.md`](../core/README.md).

## Install

**Claude Code** (recommended):

```
/plugin marketplace add murathany7/reel-studio
/plugin install reel-studio@reel-studio
```

Then ask *"Set up Reel Studio here"* in the folder where your videos should live.

<details>
<summary><b>Codex, Copilot, npm, Python, Homebrew, Docker, or a clone</b></summary>

```bash
# Codex (CLI or the ChatGPT desktop app)
codex plugin marketplace add murathany7/reel-studio
codex plugin add reel-studio@reel-studio

# GitHub Copilot CLI
copilot plugin install murathany7/reel-studio

# Any folder, no plugin: adds AGENTS.md and .agents/skills/ (Codex and Copilot read them on their own)
npx reel-studio init

# Python or Homebrew: the same kit and the same init (the renderer still runs on Node)
pipx install reel-studio && reel-studio init      # or: uvx reel-studio init
brew install murathany7/reel-studio/reel-studio && reel-studio init   # brings Node and ffmpeg

# Docker: Node, Chromium, ffmpeg and fonts inside (Linux renders use software WebGL)
docker run --rm -it -v "$PWD":/work ghcr.io/murathany7/reel-studio reel-studio init

# Or clone and work inside the repo
git clone https://github.com/murathany7/reel-studio && cd reel-studio && (cd core && npm install)
```

</details>

Two more commands, for you or your agent: `npx reel-studio doctor` checks the tools (Node, Chrome, ffmpeg and the
optional ones) and `npx reel-studio lint <composition.html | folder>` catches what makes a render flicker or differ
between runs (a hidden clock, unseeded randomness, a CSS animation) before you spend a render on it.

## The review desk (optional)

If you'd rather review on a page than in chat, say *"open the desk"*. In the Claude
desktop app it opens in the app's browser pane, next to the chat (`setup` adds it to `.claude/launch.json`).
Elsewhere, run `npx reel-studio desk` and open <http://127.0.0.1:4100>. You can scrub frame by frame, pin notes to frames, send them
to Claude Code or Codex (`REEL_AGENT=codex`; your own login, no API key), render stills and previews, and approve the storyboard and the final cut.
Nothing else needs it, and nothing changes if you never open it. See [`desk/README.md`](../desk/README.md).

## Posting (optional)

What each network allows, connecting accounts to the kit itself, and your own developer apps: [`social/README.md`](../social/README.md).

## What's inside

```
core/          renderer (HTML → MP4/PNG) and the Studio clock
engines/       one adapter per engine
looks/         seven art directions, each with a starter
brands/        one folder per brand  (_template to start)
productions/   one folder per piece  (brief, composition, audio, QA, export)
scripts/       audio mix, transcription, lip sync, QA, frame tools
desk/          optional local review app
social/        optional posting to social media
usage/         the anonymous usage counts: what is sent, how to turn it off, the server
AGENTS.md      instructions for every agent (CLAUDE.md imports it)
.agents/skills setup · make-video · new-brand · pick-engine · scene-3d · character-2d · capture-site · review-desk · post-social
```

See a whole production, brief to QA report: [`productions/bike-logger/REEL-001-kit/`](../productions/bike-logger/REEL-001-kit/README.md).
