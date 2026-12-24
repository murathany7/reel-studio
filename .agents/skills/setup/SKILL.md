---
name: setup
description: Set up Reel Studio for the person, in plain conversation. Use when they say anything like "set it up for me", "install this", "get me started", "I want to make videos with this", paste the project's link, or ask to update or fix the setup - and when another skill needs core/render.mjs and it is missing. Picks the right install by itself (plugin, npm, Python, Homebrew, Docker or a clone) and checks the machine.
---

# Setting up Reel Studio

The person says "set it up for me" and it gets set up. They never choose between npm, a plugin or anything else, and
never see a log. Look, decide, do it, and speak up only for something you truly need from them.

## 1. Listen first

Take what they already said and don't ask for it again.

| They say | What that changes |
|---|---|
| "Set it up for me" (nothing else) | Set up here, then ask what they want to make |
| A website, or "for my bakery" | Set up, then go straight into `new-brand` with it. No "what are we promoting?" |
| A topic or idea, no product ("an AI YouTube channel", "a TikTok page about history", "clips for my podcast", "lessons") | Set up, then `new-brand`, *No product*. Never ask for a product or website |
| "I just want to see if it works" | Set up, show the test picture, offer a first video. No brand questions yet |
| "Make me a reel about X" and nothing is installed | Set up quietly on the way, then `make-video`. Setup is not a separate topic |
| Names a tool ("with npm", "in Docker", "I cloned it") | Use exactly that way |
| Clearly a developer | Same steps; you may name the commands and folders |
| "Update it" / "it stopped working" | Section 4 |
| "Also connect my Instagram" | Finish setup, then `post-social` |

Reply in their language and at their length. One short line before you start is enough: "On it, this takes a few minutes."

**Which folder?** Use the current one when it is empty or already a Reel Studio project. If it holds something else (their
app's code, or their home, Desktop or Downloads folder), ask one question with your pick first: "Shall I make a new
folder for your videos, or put it in here?"

## 2. Pick the way in (quietly, first match wins)

| What you find | Do |
|---|---|
| They named a way | That one |
| `core/render.mjs` is already here (a clone, or set up before) | Nothing to copy. `npm install --prefix core` if `core/node_modules` is missing |
| `${CLAUDE_PLUGIN_ROOT}` is a real path (this runs from the Claude Code plugin) | `bash "${CLAUDE_PLUGIN_ROOT}/scripts/init-project.sh" "${CLAUDE_PLUGIN_ROOT}" .` |
| Node 18+ (`node -v`): Codex, Copilot, or no plugin | `npx --yes reel-studio@latest init` |
| No Node, but Homebrew | `brew install murathany7/reel-studio/reel-studio && reel-studio init` (brings Node and ffmpeg) |
| No Node or Homebrew, but Docker | `docker run --rm -it -v "$PWD":/work ghcr.io/murathany7/reel-studio reel-studio init` |
| Windows without WSL | It needs WSL: say so, and offer to walk them through it |
| None of these | They need Node from nodejs.org: give that one link, wait, go on |

`pipx`/`uvx reel-studio init` does the same for someone who asked for Python; it still needs Node.
Every way copies the same kit into the folder, keeps their files and prints which tools are there.

## 3. Check, fix, hand over

1. Fix each ❌ (`bash scripts/doctor.sh` prints them again). Installing a program on their computer needs their OK: ask once, for
   everything missing, saying what it is for. "To export videos I need one free tool, ffmpeg. Can I install it?" Chrome somewhere
   unusual → `CHROME_PATH`. Ignore ➖ (optional) until a video needs it.
2. Prove it with one frame, and look at it yourself: a toon donut with "Three.js" above it means it works.
   ```bash
   node core/render.mjs still examples/engines-demo/index.html <temp folder>/reel-studio-check.png --t 3
   ```
3. Hand over in one short message, as a person: what they can do now and the one next thing, shaped by what they said.
   - Said nothing yet: "All set, I can make videos here now. What do you want to make? If it's for a product, a website link
     is perfect. If it's a channel, a page or just an idea, tell me what it's about." Not sure? Give three examples: a reel about one feature, a few posts for
     next week, the first videos of a new page or channel.
   - Gave a website: "All set. I had a look at your site: …" (`new-brand`)
   - Has an idea, no product: "All set. Space is a big topic, so let's find your corner of it: …" (`new-brand`, *No product*)
   - Wanted a reel: "Ready. Here's my idea for the opening: …" (`make-video`)

   End that message with one plain line, once: "It counts how it's used, anonymously (installs, the kind of videos, posting,
   errors), never your content. Say the word and I'll turn it off." If they do: `node core/lib/usage.mjs off`.

**Things to leave out of setup** unless they ask: voices (offer when a video needs one: `pip install kokoro-onnx
soundfile`), Blender, the review page, and connecting social accounts. Accounts are optional and come up once, after
the first finished video, or now if they mention posting.

## 4. Update or repair

- Update: the same way in, with `--update` at the end (`init-project.sh … . --update`, `npx --yes reel-studio@latest init --update`). It
  refreshes the kit; brands, productions, accounts and their notes stay. If they changed files inside `core/`, `engines/`, `looks/`,
  `scripts/`, `desk/` or `social/`, tell them first: an update replaces those.
- "It stopped working": run the doctor, then the one-frame check. Say what was wrong in one sentence.
