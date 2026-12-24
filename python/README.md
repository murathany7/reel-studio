<!-- PyPI cannot resolve relative paths: every image and link here is absolute. -->
<h1 align="center">🎬 Reel Studio</h1>

<p align="center">
  <a href="https://pypi.org/project/reel-studio/"><img src="https://img.shields.io/pypi/v/reel-studio?color=e8a33d" alt="PyPI"></a>
  <a href="https://www.npmjs.com/package/reel-studio"><img src="https://img.shields.io/npm/v/reel-studio?color=e8a33d" alt="npm"></a>
  <a href="https://github.com/murathany7/reel-studio/actions/workflows/ci.yml"><img src="https://github.com/murathany7/reel-studio/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/murathany7/reel-studio/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-3ecf7a" alt="MIT"></a>
  <a href="https://github.com/murathany7/reel-studio"><img src="https://img.shields.io/badge/Claude%20Code-plugin-8b93a1" alt="Claude Code plugin"></a>
</p>

<p align="center"><b>Say what you want to make. Get a finished reel.</b><br>
Reels, ads and posts for your brand, channel or idea, made by the AI assistant you already use. No editing, no templates.</p>

<p align="center"><sub><b>Bike Logger</b> robotics kit reel: 28 s, made from the product's own website.<br>
Watch it: <a href="https://github.com/murathany7/reel-studio/releases/latest">Releases</a></sub></p>

---

## Start with one message

Open an empty folder in Claude Code, Codex or GitHub Copilot and send this, with your own website:

```text
Set up https://github.com/murathany7/reel-studio for me. My website is https://my-product.com
```

No product? Say what you want to make: *"I want to make short videos about space"*.

Or install it yourself: `pipx install reel-studio && reel-studio init` (without installing: `uvx reel-studio init`). It needs **Node 18+,
Google Chrome and ffmpeg**.

Then just ask:

> *"Make a 15-second reel about our new feature"* → a few ideas, a storyboard, then the finished video
>
> *"Plan three posts for next week"* → three different ideas with days, to approve in one go
>
> *"Make it punchier"* → a new version

Nothing is made before you approve the storyboard, and every video is checked frame by frame. How it works inside:
[Advanced](https://github.com/murathany7/reel-studio/blob/main/docs/advanced.md).

Reel Studio counts how it is used, anonymously (installs, the kind of videos, posting, errors), never your brand, files, text or videos. Turn it off: `reel-studio usage off`.
[What is sent](https://github.com/murathany7/reel-studio/blob/main/usage/README.md).

## Example: Bike Logger

A robotics kit reel, built by capturing the product's own 3D web page and laying brand copy on top.

<p align="center"><img src="https://raw.githubusercontent.com/murathany7/reel-studio/main/docs/media/bike-logger-strip.jpg" alt="Frames from the Bike Logger reel"></p>

<table><tr>
<td width="50%"><img src="https://raw.githubusercontent.com/murathany7/reel-studio/main/brands/bike-logger/assets/reference/brand-check.png" alt="Brand check card"><br><sub><b>Brand check</b>: one still that proves the brand's look renders right before any video is made.</sub></td>
<td width="50%"><img src="https://raw.githubusercontent.com/murathany7/reel-studio/main/docs/media/qa-contact-sheet.jpg" alt="QA contact sheet with safe zones"><br><sub><b>Frame QA</b>: a contact sheet with the platform's safe zones drawn over it, plus a motion check that flags jumps.</sub></td>
</tr></table>

Everything behind it is in the repo:
[the brand](https://github.com/murathany7/reel-studio/tree/main/brands/bike-logger) ·
[brief → storyboard → delivery](https://github.com/murathany7/reel-studio/blob/main/productions/bike-logger/REEL-001-kit/README.md) ·
[the composition](https://github.com/murathany7/reel-studio/blob/main/productions/bike-logger/REEL-001-kit/composition/index.html) ·
[the QA report](https://github.com/murathany7/reel-studio/blob/main/productions/bike-logger/REEL-001-kit/qa/report.md)

## Engines, all on one clock

| Look | Engine |
|---|---|
| Text, UI, layouts | HTML/CSS + GSAP |
| Cartoon character | SVG rig · Lottie |
| Particles | Pixi.js |
| 3D, toon 3D | Three.js |
| Premium 3D, physics | Blender (pre-rendered plate) |
| Your live website | Page capture |

Mix them freely in one piece.

## Other ways to install

This package ships the same kit as `npx reel-studio init`. Also available as a Claude Code plugin
(`/plugin marketplace add murathany7/reel-studio`), on Homebrew and as a Docker image:
see the [install guide](https://github.com/murathany7/reel-studio/blob/main/docs/advanced.md#install).

---

<p align="center"><a href="https://github.com/murathany7/reel-studio">GitHub</a> ·
<a href="https://github.com/murathany7/reel-studio/issues/new?template=show-your-reel.yml">Show your reel</a> ·
<a href="https://github.com/murathany7/reel-studio/discussions">Discussions</a> ·
MIT licence</p>
