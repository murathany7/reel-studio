# Social (optional)

Post finished videos from the chat. **Nothing else in the kit needs this**: without it you get the same video file and
post it yourself. No dependencies, nothing runs in the background, nothing is posted without a yes to an exact preview.

**The normal way needs nothing in this folder**: the agent uses a posting connector the person already has, or fills in the post in
their own browser (`.agents/skills/post-social`). What follows is for people who want accounts connected to the kit itself.

| Network | Through Buffer (one sign-in) | Through your own developer app |
|---|---|---|
| Instagram | Reels (business or creator accounts; personal ones get a phone reminder) | Reels, with a linked Facebook Page |
| TikTok | Posts | Lands in your TikTok inbox; you press Post |
| YouTube | Shorts and videos | Yes, but private until Google audits the app |
| Facebook | Pages (groups get a phone reminder) | Page Reels, vertical, 3 to 90 s |
| LinkedIn | Profiles and company pages | Your own profile |
| X | Posts | Posts; X bills your developer account per post |
| Threads, Bluesky, Mastodon | Posts | No |
| Pinterest | Pins (set `platforms.pinterest.board`) | No |

[Buffer](https://buffer.com) is a separate company with a free plan and its own limits. The person signs in and approves; there
is no key to copy. Behind it is Buffer's [MCP server](https://developers.buffer.com/guides/integrations/mcp.md), which takes videos up to 100 MB. A key made
in Buffer (`connect --page`) lifts that to 1 GB; tick every permission.

```bash
node social/cli.mjs connect <brand>                    # opens the sign-in, then lists the accounts
node social/cli.mjs use <brand> instagram=<id>         # choose between several; =off to skip one
node social/cli.mjs connect <brand> --page             # own key or developer apps
node social/cli.mjs status [brand]
node social/cli.mjs post productions/<brand>/<ID>      # preview + code; --to instagram,tiktok  --when now|queue|draft|<time>
node social/cli.mjs post productions/<brand>/<ID> --confirm <code>    # same options as the preview
node social/cli.mjs check productions/<brand>/<ID>     # where earlier posts stand
```
`npx reel-studio social …` is the same. Scheduling, queue and drafts need Buffer; a direct connection posts now.

## Files

| File | What | In git? |
|---|---|---|
| `brands/<slug>/social.json` | The brand's accounts, hashtags and per-network settings | Yes, no secrets |
| `productions/<brand>/<ID>/post.json` | Video, title, captions, `aiGenerated`, `coverSecond` | Yes |
| `productions/<brand>/<ID>/published.json` | What went where, with links. Stops the same video going out twice | Yes |
| `~/.config/reel-studio/social/<slug>.json` | Sign-ins and keys, readable only by you | Never: outside the project |

Keys are stored by brand name, so two projects with the same brand folder name share them.

Settings under `platforms.<network>` in `social.json`: `on: false` (skip it), `hashtags` (instead of the brand's), `maxLength` (X
Premium: 25000), YouTube `category` (id, default 22), `privacy`, `madeForKids`; TikTok `promotesOwnBusiness` (default true: TikTok's
"Promotional content" label); Pinterest `board`.

## How it stays safe

- Sign-in happens on the network's own site. The page behind `--page` listens on this computer only, with a one-time key in its address, and closes after 30 minutes.
  Agents never see what is typed there.
- The preview's code covers the video file, accounts, captions, time and labels. Change any of them and the code no longer fits.
- `published.json` is written *before* the call that posts. If the connection drops there, the post is marked `unknown`
  and is not tried again by itself.

## Your own developer apps

The page shows the return address to add to each app. Register exactly that, port included (4180 by default).
Meta: Facebook Login, and the app in Live mode so others can see Page posts. TikTok: Login Kit (desktop) and Content Posting API with
`video.upload`. Google: a *Desktop app* client with the YouTube Data API on; while its consent screen is in testing, sign-ins last a week. LinkedIn: *Sign In
with OpenID Connect* and *Share on LinkedIn*. X: OAuth 2.0, native app.

## State of testing

Written from each network's public reference (December 2026) and tested against stand-ins (`test/social.test.mjs`). Not yet run
against real accounts: make the first post on each network a draft, or one you don't mind deleting.

A new network is one file in `platforms/` with `check`, `notes`, `publish` and, if posts finish later, `follow`. Call
`ctx.commit()` right before the request that can't be undone.
