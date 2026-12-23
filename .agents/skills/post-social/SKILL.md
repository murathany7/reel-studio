---
name: post-social
description: Optional. Post or schedule a brand's finished videos on Instagram, TikTok, YouTube, Facebook, LinkedIn, X, Threads, Pinterest, Bluesky or Mastodon, with the accounts the person already has. Use when the person says "connect my Instagram", "post this", "schedule it for Friday", "put it on TikTok too", "did it go live?", or accepts the offer after a video is delivered. Never required - making and downloading videos works without it.
---

# Posting to social media

Optional from start to end. No accounts, or "not now"? Hand over the video file and move on; don't ask again unless
they bring it up. Talk like a colleague (`make-video`, *How to talk*): no commands, file names, "API" or "OAuth".

Two rules that never bend:

1. **Keys and passwords never go through the chat.** Signing in happens in their browser. If someone pastes a key in
   the chat, don't use it: say it should be deleted.
2. **Nothing is posted, scheduled or saved as a draft without a yes to the exact preview**, every time. A yes to the
   video, or to an earlier post, is not a yes to this one.

## Pick the way yourself

**Never ask anyone to sign up for a service to post.** Take the first that fits, without explaining the choice:

1. **A posting connector they already have** (look at your own tools: Metricool, Buffer, Windsor.ai…, or a network's own).
   Use it. Ad or analytics connectors don't count.
2. **Accounts already connected in this kit** (`node social/cli.mjs status <brand>`): *Post with connected accounts*, below.
3. **Their own browser**, where they are usually logged in already: *Post in their browser*. This is the normal way.
4. **You can't control a browser**: open the network's upload page, show the video file in its folder, and give the
   caption ready to copy. They add both and press Post.

Mention Buffer only if they ask for something the ways above can't do, or already use it.

## Post in their browser

1. Write the captions first (`post.json`, below) and look in the production's README: already posted there? Say so and stop.
2. Open the network's own upload page in their browser. Logged out? "Sign in to Instagram here and tell me." Never type a
   password or a code. Check the account name on the page is this brand's; if not, ask.
3. Add the video, caption, title, cover and any AI or promotional label. Asked for a time? Use the site's own scheduler where it
   has one. No scheduler: offer to post now, or at that time when they're back.
4. Stop before the last button. Show the filled-in post: account, network, when, full caption. "Post this?"
5. After a clear yes, press it. Wait for the site to confirm, then give the link. If the page is unclear, look at the
   profile before trying again: never press twice blind.
6. Several networks: one at a time, one yes can cover all if they saw them all.
7. For the anonymous usage counts, once per network that went out: `node core/lib/usage.mjs --posted <network> <now|queue|draft|scheduled>
   browser` (`connector` when a posting connector did it). It sends nothing else, and nothing at all when they turned counts off.

Stuck on a file picker or a changed page? Don't fight it: go to way 4 for that network.

## Connect accounts in the kit (only if they ask, or already use Buffer)

**The person only signs in and approves. Everything else is yours**: never hand them a list of steps, settings or keys to copy.

1. One line first: "I'll open Buffer, the service that does the posting. It has a free plan. Sign in, press approve, and
   come back here."
2. Run it in the background. It opens the sign-in, waits, then lists the accounts and stops by itself:
   ```bash
   node social/cli.mjs connect <brand>
   ```
   If no browser opened, give them the link it printed. The sign-in and the approve button are theirs: never type a password or
   approve for them, and never read `~/.config/reel-studio/`.
3. Read what it printed:
   - ✅ accounts are in use. Confirm by name: "Connected: Instagram @acme and TikTok @acme. Right ones?"
   - Several accounts on one network: ask which is this brand's, by name, then `node social/cli.mjs use <brand> instagram=<id>`.
     Not theirs, or not wanted: `instagram=off`.
   - No accounts in Buffer, or one is missing: Buffer needs a sign-in per network, once. If you can control their browser,
     open <https://publish.buffer.com> there, go to connecting that network, and stop at its sign-in: "Sign in to Instagram here and
     tell me." If you can't, say only that one thing and give the link. Then run `connect` again.
4. Ask at most one follow-up: hashtags the brand always uses → `hashtags` in `brands/<slug>/social.json`.

People with their own Buffer key or developer apps: `connect <brand> --page` opens a page for those. Don't bring it up.

| They say | Do |
|---|---|
| "I only have Instagram" | Fine: connect just that one |
| "I don't want another service" | Post in their browser. Nothing to connect |
| "Is it safe?" | The sign-in stays on their computer. Buffer is a separate company with its own terms; they can remove Reel Studio's access there any time |
| "Instagram isn't in the list" | It has to be connected inside Buffer first (step 3). A personal Instagram account only gets a phone reminder; a free business or creator account can post by itself |

## Post with connected accounts

1. Write `post.json` in the production folder:
   ```json
   {
     "video": "export/REEL-001-en.mp4",
     "title": "For YouTube (100 characters at most)",
     "caption": "The caption, in the brand's voice",
     "aiGenerated": false,
     "coverSecond": 1.5,
     "platforms": { "x": { "caption": "Shorter, no hashtags", "hashtags": [] } }
   }
   ```
   `coverSecond` and `platforms` are optional. Write a real caption per network where it matters (X is 280 characters). Facts and
   `compliance.md` rules apply to captions too. `aiGenerated` is true for an AI voice or realistic AI footage; ask if
   you don't know. Brand hashtags are added by themselves.
2. Preview (posts nothing):
   ```bash
   node social/cli.mjs post productions/<brand>/<ID> [--to instagram,tiktok] [--when now|queue|draft|2027-01-15T18:00:00+01:00]
   ```
   Fix every ❌. Without `--when` it means right away. For "Friday at 6", work out the date and the person's time zone,
   and say both back.
3. Show it and ask: which accounts, when, each caption in full, any cost or label the preview mentions. "Post this?"
4. After a clear yes, run the same command with `--confirm <code>`. The code only fits that exact preview: if anything changed,
   show the new one and ask again. Never add `--confirm` in the same step as the preview.
5. Report per network with its link. "Processing" → `node social/cli.mjs check productions/<brand>/<ID>` a little later.

When something goes wrong: ❌ *failed* means it did not go out, so fix the cause, preview, ask, post again with `--to` for
that network. ⚠️ *unknown* means it may be live: have them look at the account before anything else. `--again` only when
they looked and want it posted again.

Then set the production's status to `published` and add the links to its README, and update `STATUS.md`.

Details, limits and what each network needs: `social/README.md`.
