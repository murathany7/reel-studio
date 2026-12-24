---
name: new-brand
description: Set up a new brand (product, app, side project, or a channel, page, podcast, creator or idea with no product) in brands/<slug>/ so videos can be made for it - facts and their sources, look (colours, fonts, logo, mascot), voice, compliance and default engines. Done as a short conversation with the person, reading their website and files first. Use before the first video for a brand, or when asked to add a brand or start a channel or page.
---

# Adding a brand

The person is usually a marketer, a founder or someone with an idea and no product (then: *No product*, below). Treat this as getting to know their product, not filling in a form.
Plain words, 2–3 questions per message, no file paths or jargon (see `make-video`, *How to talk*).

## The conversation

1. **Ask for what you can read**: "What's the product called, and is there a website, app store page or folder
   with your logo and past ads I can look at?" Then read all of it before asking anything else.
2. **Play back what you found**, short: "So it's X for Y, the colours look like these, the font is Z. Right?"
   Show a quick brand still (logo, colours, a headline in each font) instead of listing hex codes.
3. **Ask only what you couldn't find**, a few at a time:
   - Who is it for, in their customer's words? What does that customer struggle with?
   - Facts you're allowed to say (numbers, prices, ratings): "Only what's on your site, or are there others I can
     use? Where do they come from?"
   - Words or claims to never use (legal, sector rules, things the team hates).
   - Is there a mascot, character or a person who'd be happy to appear and talk? (Reels with a voice and a face
     reach further: worth asking now.)
   - A few accounts or ads they love, and ones they don't want to look like.
4. **Show the brand in 2–3 different looks** (each look's starter with their colours, fonts and a real line) and ask
   which feel like them and which don't. Their answer fills the *Look range*.

## No product: a channel, a page, a person, an idea

"I want to start an AI YouTube channel", "a TikTok page about history", "clips for my podcast", "maths lessons", "videos for my songs", "grow my own
name". What they make is the brand. One video for fun or for a friend needs none of this: a few lines in the brand folder, then `make-video`.
People already making things (a podcast, music, a creator's own name): read and listen to what exists first, and keep it theirs. There may be no website, logo or name yet:
that is normal, so never ask for them as if they were missing. Offer instead, 2-3 options and your pick each time.

1. **Topic and corner.** "Space" is a topic; "space disasters, told minute by minute" is something to follow. Pitch 2-3 corners and say which you'd
   pick and why. Who watches, and what do they feel or learn?
2. **The repeatable format.** One line that fits every episode ("one object, one mystery, one answer"), its length, and where it goes. Start
   with short vertical ones: quick to make, quick to learn from. Suggest five first episodes, each different.
3. **Name, look, narrator.** Name ideas (tell them to check that the handle is free), 2-3 style frames with a real first line, and who talks: their
   voice, an AI voice or a character. No face or camera is fine; a recurring character helps people remember it.
4. **Their goal, honestly.** If they want to earn from it, say it once, kindly: nobody can promise views or income. Platforms limit reach or
   earnings for mass-produced, repetitive videos and want realistic AI-made footage and voices disclosed. Check the platform's current rules before advising. What helps is an own
   angle, true facts and episodes that differ.

In the brand folder: *Product* is the channel, page or idea in one line; *Positioning* is its corner; the format and the episode list go under *Who it is*. *Fact
sources* are the kinds of source it trusts, and each episode's README lists its own. *Compliance*: no clips, music, characters or voices that belong to
others, no real person's cloned voice or face, and nothing invented presented as true.

## Writing it down (quiet work)

1. `cp -R brands/_template brands/<slug>` (lowercase-kebab).
2. **Facts from sources, never from memory.** Record each source in *Fact sources*; anything the person told you is
   a source too ("told by <name>, <date>").
3. `README.md`: who it is, audience, positioning, identity (colours, fonts, logo, mascot or presenter), voice, *Look
   range* (fits, ask first, never). Identity and art direction stay apart: the brand never fixes one layout for
   every piece. Logo, fonts, references → `assets/` (`scripts/svg-to-png.sh` for SVG logos).
4. `tokens.css`: real colours and fonts (plus optional look tokens, `looks/README.md`). Render the check still and
   look at it.
5. `compliance.md`: keep *Always*, add the brand's own rules.
6. Style frames from step 4 → `assets/reference/looks/`.
7. `STATUS.md` (*Brands*) with open questions; the brand table in `README.md`.

A brand is ready when no ❓ or placeholder is left and the check still looks right. Then: "Ready. Want to start on
the first video? Tell me what it's for."
