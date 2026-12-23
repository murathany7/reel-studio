# Sound

Half of how a reel feels, and no still or contact sheet shows it. Plan it with the storyboard, not after the render.
A piece must still make sense muted: sound supports the picture, it never carries the point alone.

## Plan it

- One line in the storyboard: the music's feel and tempo, the one moment it changes, which actions get a sound. Or
  "silent", because the person chose that.
- With a voice, the voice is the clock: words and cuts land on what is said. With music only, the music is
  (`Studio.beats`): the payoff lands on a strong beat.
- Start the music at its strongest bar, not its intro.

## Effects: few, and each with a cause on screen

| Sound | Only for |
|---|---|
| click | something is pressed |
| whoosh | a cut, or something large moving fast |
| tick | text or numbers arriving one by one |
| pop | a badge, chip or number landing |
| riser into a hit | the payoff, once in the piece |
| the real thing (a shutter, a zip, a bike bell) | that thing, on screen. Beats any stock effect |

- One sound per moment, not one per element. If in doubt, leave it out.
- Same sound more than twice: get 2 or 3 takes. An identical whoosh on every cut is the clearest sign of a template.
- An effect sits a little above the music and under the voice: `volume` 0.3–0.6. Phone speakers play almost nothing
  under 150 Hz, so a deep boom needs some mid in it.
- Match the look's *Sound* row (`looks/<look>/README.md`).

## How

1. Get the sounds. `node scripts/sfx.mjs search "camera shutter"`, then
   `node scripts/sfx.mjs get "camera shutter" <production>/audio/sfx --name shutter --takes 2`. Name the thing itself, not
   the mood. A phone recording: `sfx.mjs add <file> … --name click --source "own recording" --license own`.
   Every file keeps its source and licence in `audio/sfx/index.json` and `CREDITS.md`. CC0 needs no credit. `--by` also
   finds CC BY sounds, but those must be credited in the post: ask the person first, and avoid them in ads.
2. Mark the moments in the composition, with the same expression as the cut, so a sound moves with it:
   `Studio.sfx("whoosh", Studio.bar(2))`, `Studio.sfx("riser", 9, { lead: "all", volume: 0.4 })`
   (its loudest moment lands on 9). `length: 0.8` keeps only that many seconds after the hit.
3. `node core/render.mjs sfx <comp> <production>/audio/sfx-cues.json`, and in `cues.json`: `"sfx": "sfx-cues.json"`.
   `mix_audio.py` puts each sound's hit one frame after its picture. Run both again after any re-timing.

You can't hear the mix. Check the loudness row in the QA report, and ask the person to listen once with the sound on.
