# Motion

Defaults for how things move, and what makes a piece look generated. A reference the person gave, or the look's own
README, wins. (The numbers draw on HeyGen's HyperFrames guides, which measured their launch films.)

## How things move

- **Ease by role.** Arriving: a long tail (`expo.out`, `power4.out`). Camera moves and colour changes: both ends
  (`power2.inOut`). Leaving, or zooming through something: speeding up (`power3.in`). One ease and one duration on
  everything is the flat default to avoid. Linear only for rotation, progress and steady speed.
- **Fast moves take 0.3–0.6 s** and want motion blur (`Studio.setup({ motionBlur: true })`).
- **Leaving is about half as long as arriving**, in one move.
- **Overlap.** The next thing starts when the last is 30–50% done. Words 60–120 ms apart, list items 40–80 ms.
- **Bounce** belongs to characters and playful looks: position and size only, never opacity, colour or product UI.
- **A title lands, then holds dead still.** Motion passes on to the next thing, the camera or the world behind it.
- **Hold what must be read** for 0.5 s plus 0.3 s a word, the last line at least 2 s (`text-qa` warns when it's shorter).
- **Contrast speeds.** Quick cuts, then a hold just before the payoff, which plays at normal speed.

## Scene changes have a cause

Pick 2–4 kinds for a piece, each started by something on screen. Hard cuts on the beat are fine inside a scene.

| Change | How |
|---|---|
| Through a button or screen | the camera moves to it, then it grows past the frame and becomes the next scene |
| An object becomes the world | a card or the product grows until it fills the frame while the rest blurs and fades |
| Match cut | the same shape, place and size on both sides of a hard cut |
| Carry across | the hero stays put while everything behind it changes |
| Whip | a 0.15–0.3 s smear; both sides move the same way at the same speed (`Studio.transition`, `whip-*`) |
| Opens from the tap | an iris from the point that was pressed (`iris`) |

Cut in the fastest frame of a move, not after it has settled.

## Speed ramps (footage and plates)

`Studio.video(el, { start, from, duration, speed })`. `speed` is a number, a ramp stretched over `duration`, or your own
points `[[seconds, speed], …]`.

| Ramp | Use it for |
|---|---|
| `hero` | fast, slow motion on the middle, fast: one action moment |
| `rush` | held, a fast middle, held: getting from A to B |
| `rush-in` | landing out of a cut |
| `rush-out` | speeding into the next cut |

- Once or twice in a piece, on the moment that matters. Put the slow part on the action: set `from` so it falls there.
- Slow motion needs frames: at 0.3x, 30 fps footage shows about 9 new frames a second and stutters. Ask for 120 fps
  footage, render the plate at a higher fps, or stay above 0.8x.
- Plates are silent, and the mix doesn't follow a ramp. Never ramp someone talking.

## It looks generated when…

Go down this list on the first stills and the cut sheet, and fix what you find:

- everything fades and slides up; every scene enters the same way
- titles keep drifting or scaling after they land; things breathe or float for no reason
- small things float in a dark void with glow and particles
- three cards in a row stand in for an idea; a panel stands in for the product
- everything moves at once, on one curve
- cream paper, a serif and tiny mono labels, when nobody chose that look

Take the replacement from the product or the brand, not from another effect.
