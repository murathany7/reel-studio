<h1 align="center">🎬 Reel Studio</h1>

<p align="center"><b>Say what you want to make. Get a finished reel.</b><br>
Reels, ads and posts for your brand, channel or idea, made by the AI assistant you already use. No editing, no templates.<br>
For something you sell, or for nothing but an idea.</p>

<p align="center">
  <a href="https://github.com/murathany7/reel-studio/actions/workflows/ci.yml"><img src="https://github.com/murathany7/reel-studio/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://www.npmjs.com/package/reel-studio"><img src="https://img.shields.io/npm/v/reel-studio?color=e8a33d" alt="npm"></a>
  <a href="https://pypi.org/project/reel-studio/"><img src="https://img.shields.io/pypi/v/reel-studio?color=e8a33d" alt="PyPI"></a>
  <a href="https://github.com/murathany7/homebrew-reel-studio"><img src="https://img.shields.io/badge/homebrew-tap-e8a33d" alt="Homebrew"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3ecf7a" alt="MIT"></a>
</p>

<p align="center"><img src="docs/media/bike-logger-strip.jpg" alt="Frames from a finished reel for Bike Logger"></p>

For marketers, founders and creators, with a product or without one. You talk, you approve, you post. Watch finished examples in
[Releases](https://github.com/murathany7/reel-studio/releases/latest).

## Start with one message

Open an empty folder in **Claude Code**, **Codex** or **GitHub Copilot** and send this, with your own website:

```text
Set up https://github.com/murathany7/reel-studio for me. My website is https://my-product.com
```

No product or website? Say what you want to make instead:

```text
Set up https://github.com/murathany7/reel-studio for me. I want to make short videos about space
```

That's the whole setup. Your assistant installs what's needed, asks before adding anything to your computer, and learns your
brand from your site, or helps you shape the idea: a name, a look, a voice and the first videos.

## Then just ask

| Say | You get |
|---|---|
| *"Make a 15-second reel about our new feature"* | A few ideas, then a storyboard, then the finished video |
| *"Give me five ideas for my history page"* | Five ideas that fit it, then the ones you pick, made |
| *"Plan three posts for next week"* | Three different ideas with days, to approve in one go |
| *"Make it punchier"* or *"change the first line"* | A new version |
| *"Do a square one for LinkedIn too"* | The same video in another shape |
| *"Try a version with a different opening"* | A second hook to test against the first |
| *"Post this to Instagram"* or *"schedule it for Friday at 6"* | The post filled in, waiting for your yes |

## How it goes

1. **It learns your brand.** Colours, fonts, voice and facts, from your website and files. Once.
2. **You approve the idea.** You see a short storyboard first. Nothing is made before you say yes.
3. **You get the video.** Checked frame by frame, with a caption to go with it. Ask for changes in plain words.
4. **It goes out, if you want.** Your assistant fills in the post on the accounts you already have. Nothing to sign up for, and nothing
   goes out without your yes. This part is new and not yet tried on every network. Or take the file and post it yourself.

## Your brand, never the same video twice

<p align="center"><img src="docs/media/looks.jpg" alt="Seven looks from the same five-second script"></p>

Neon noir, toon 3D, photoreal, editorial, bold type, retro film or paper collage. Your brand stays the same, the look
changes, and your assistant suggests ones you haven't used yet.

**It adapts to you.** Bring a finished script or just a website. It remembers what you like for each brand, such as voice, length, look and
where you post, and starts from there next time.

It can also do captions, cuts on the beat, sound effects, voiceover, a talking mascot, 3D product shots, and footage of your real website.

## No product? Just an idea is fine

A faceless channel, a TikTok or Instagram theme page, lessons, clips for your podcast or music, your own name as a creator, a cause, a
hobby, or one video for fun. You don't need a product, a camera or your own voice. Say what it's about and your assistant helps with the name, the look, a
narrator (your voice, or an AI one) and a format you can repeat, so every video looks like yours without looking the same.

It's best at Shorts, Reels and TikToks, and explainers of a minute or two. Longer videos work but take much longer to make. It looks
up the facts and keeps the sources, and you approve each video before it's made. No tool can promise views or income, and
platforms hold back mass-produced, repetitive videos, so it's built to make each one worth watching.

## Good to know

**Do I need to code or edit?** No. You only write messages.

**What does it cost?** Reel Studio is free and open source. You need a plan for the AI assistant you use. Some AI voices are paid;
your own voice and music-only aren't.

**What does my computer need?** A Mac, Linux, or Windows with WSL. It uses Node, Google Chrome and ffmpeg, all free, and your
assistant sets up what's missing.

**Will it make things up about my product?** It's told not to. Each claim has to come from your website or files, and you approve the
storyboard before anything is made.

**Can several brands share it?** Yes. Each one keeps its own look, voice, facts and accounts.

**Who owns the videos?** You do. They're files on your computer.

**Does it track me?** It counts how it is used, anonymously, and that's on by default: installs, the kind of videos made, posting and
errors. Never your brand, files, text or videos. Say *"turn off usage counts"* or run `npx reel-studio usage off` to stop it.
[Exactly what is sent](usage/README.md).

**I'd rather click than chat.** Say *"open the desk"* for a page where you play the video, pin notes on it and approve.

**I'm a developer.** Everything is an HTML page on one clock, and every frame is reproducible. Engines, commands and all the ways to
install: [Advanced](docs/advanced.md).

## For AI agents

Installing or using Reel Studio for someone:

1. Asked to set it up? **Don't ask them how to install it.** Follow [`setup`](.agents/skills/setup/SKILL.md): it picks the way in from what
   they said and what their computer has (usually `npx --yes reel-studio@latest init` in their folder). Then **read `AGENTS.md`**. It routes every task to a skill in `.agents/skills/<name>/SKILL.md`:

   | The user asks | Skill |
   |---|---|
   | "Set it up for me", "update it", renderer missing | `setup` |
   | "Add my product / brand", "start a channel or page about X" | `new-brand` |
   | "Make a reel / ad / post / video for &lt;brand&gt;" | `make-video` |
   | "Which engine for this?" | `pick-engine` |
   | 3D shot, product model | `scene-3d` |
   | Cartoon character, mascot, lip sync | `character-2d` |
   | Record the brand's live website | `capture-site` |
   | "Open the desk", desk notes (optional) | `review-desk` |
   | "Connect my Instagram", "post this" (optional) | `post-social` |

2. Brief → storyboard → **wait for approval in chat** → build → frame-by-frame QA → deliver. Never invent product facts.
3. Asked for several videos or a week of posts? `make-video`, *Several at once*.
4. Commands (full list in [`core/README.md`](core/README.md)):

   ```bash
   node core/render.mjs still   <composition.html> <out.png> --t 2.4 --safe   # check one frame
   node core/render.mjs video   <composition.html> <out.mp4> --audio <mix.wav> # render
   node core/render.mjs text-qa <composition.html> <qa_dir>                   # text size, contrast, safe zones
   scripts/qa-video.sh <video.mp4> <qa_dir>                                   # specs, loudness, jumps, flashes
   ```

Plain-text summary for LLMs: [`llms.txt`](llms.txt).

## Contributing

Open source and early. New engine adapters, skill fixes and QA checks are all welcome: see
[CONTRIBUTING.md](CONTRIBUTING.md). `npm test` re-renders the demo twice and checks every frame matches.
What changed in each release: [CHANGELOG.md](CHANGELOG.md). Please follow the [code of conduct](CODE_OF_CONDUCT.md).

**Made something?** [Show your reel](https://github.com/murathany7/reel-studio/issues/new?template=show-your-reel.yml):
good examples get featured here. Questions go to [Discussions](https://github.com/murathany7/reel-studio/discussions).

## License

[MIT](LICENSE). Brand folders (logos, copy, product facts) belong to their owners and are included only as examples.
