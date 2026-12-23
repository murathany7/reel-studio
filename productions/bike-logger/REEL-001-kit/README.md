# REEL-001 — Robotics starter kit (silent)

> Made 2026-11-02 in `../marketing-reels-skill/side-projects/bike-logger-kit/` before this repo existed, then moved
> here: composition ported to `core/` + `brands/bike-logger/tokens.css`, capture ported to `capture/drive.mjs`.
> **v2 (2026-11-02): sharper.** The original capture was soft from 1.5 s on: the site drops its 3D resolution from
> 2x to 1.5x when its first frames look slow, and the capture's 1/30 s steps always looked slow. The drive module now
> settles at 1/60 s steps and checks the canvas resolution; the plate, export and cover were re-made from it.

| Field | Value |
|---|---|
| Brand | `brands/bike-logger/` |
| Type | Reel |
| Status | `delivered` (v2); **copy revision A in the desk for approval** (§4.1) |
| Size | 1080×1920 (9:16) |
| Frame rate / length | 30 fps · 28 s |
| Language | EN |
| Placement | Organic (copy inside the organic Reels safe zone; for paid placements the bottom lines fall in Meta's 35% caption zone) |
| Look | signature (night stage, mono eyebrow, wide headline, spec chips, lamp glow); recorded 2026-11-04 |
| Engines | Page capture of the live site's 3D scene (the real CAD parts, already built) + GSAP copy on top |
| Sound | Silent: all meaning carried by on-screen text |
| Approved by / date | Murathan, 2026-11-02 |

## 1. Brief

- **Request:** a reel selling Bike Logger as a **robotics starter kit**: you learn by wiring five real sensors to a Raspberry Pi.
- **Reference:** the live page <https://murathanyildirim.com/bike-logger> (its scene, type and colours).
- **Must avoid:** claims the page does not make (see *Fact check*).

## 2. Why this piece exists

| | |
|---|---|
| **Problem it solves** | Learning robotics from kits that end in a blinking LED; wanting to build something real that you use |
| **Benefit / takeaway** | One build teaches five sensors, a camera and the code that ties them into one replay |
| **Product fact shown** | The five sensors and the synced replay, from the live page |
| **Hook** | "ROBOTICS STARTER KIT · Build your own ride recorder." over the headlight switching on |
| **CTA** | murathanyildirim.com/bike-logger |
| **Success metric** | Hook rate, saves, link taps |

## 4. Storyboard

| Time | Scene (from the site) | On-screen copy |
|---|---|---|
| 0–3.0 | Dark road, the headlight comes on | ROBOTICS STARTER KIT · **Build your own ride recorder.** |
| 3.6–7.4 | The box opens, the tray rises out | THE BRAIN · **One Pi. One sealed box.** · Raspberry Pi 5 / GPS / BNO085 / 3D-printed tray |
| 8.0–10.6 | Rear camera view cone | 01 · CAMERA · **Wire up a rear camera.** · Camera Module 3 Wide / 102° view |
| 11.2–15.2 | A car overtakes, ultrasonic pings, live BEHIND readout | 02 · ULTRASONIC · **Measure every overtake.** · How close the car came / in metres |
| 15.8–18.2 | Wheel close-up, Hall sensor + spoke magnet, SPEED readout | 03 · HALL SENSOR · **Count every wheel turn.** · A3144 + spoke magnet / Speed without GPS |
| 18.8–21.2 | The bike leans, LEAN readout | 04 · 9-AXIS IMU · **Feel every lean.** · BNO085 / Lean / Pitch / Acceleration |
| 21.8–24.4 | Replay dashboard: video, km/h, lean, behind | 05 · CODE IT · **Every sensor. One timeline.** |
| 24.7–28 | Hero shot, dimmed | End card: **Bike Logger** · "Turn any city bike into a rolling robotics lab." · parts line · URL |

The table above is the storyboard as approved for v2. Revision A (§4.1) rewrites the copy of the 3.6–7.4, 8.0–10.6,
11.2–15.2, 15.8–18.2 and 24.7–28 rows. Shots, beat windows and the plate are untouched.

### ✅ Approval

- [x] Storyboard approved.

## 4.1 Revision A — copy (2026-11-03, in review)

Asked for in the desk: say that everything is included, that it is optimised, and that it is made to be built on
and open to your own ideas. Everything below is in `composition/index.html` and fits the existing plate: no beat
moved, no shot re-captured.

| Beat | Was | Now | Why |
|---|---|---|---|
| 3.6–7.4 the brain | "One Pi. One sealed box." · Raspberry Pi 5 / GPS / BNO085 / 3D-printed tray | **"Everything inside."** · Raspberry Pi 5 · 8 GB / GPS / BNO085 / IP65 box / ASA+ tray · parametric CAD | The live page's own headline for this chapter, and the shot it sits on is the tray exploding into its parts: it is the one frame that can say "everything is in there" without claiming what a buyer receives. "Parametric CAD" is the build-on-it line |
| 8.0–10.6 camera | 102° view | + **Sealed window** | A measured, deliberate part, not the adjective "optimised" |
| 11.2–15.2 ultrasonic | in metres | + **Waterproof** | Same. Short form: this beat's headline runs to three lines, so the chips must stay on one row to clear the safe zone |
| 15.8–18.2 wheel | Speed without GPS | + **1 pulse per turn** | Same |
| 24.7–28 end card | parts line, 2 rows | + **IP65 box · parametric CAD · build notes published** | The "build on top of it" line. `.end` moves from `top: 820px` to `778px` so the third row does not push the URL out of the organic safe zone |

**Not on screen, and why.** Three parts of the request have no source behind them yet:

| Asked | Status | What would unblock it |
|---|---|---|
| "everything is **included** for you" as a kit — what a buyer gets in the box | ❌ blocked by `compliance.md` ("no prices, kit contents, skill level or age range until confirmed") and the brand's *Not claimed* list | You confirm the kit contents, then it can be said outright |
| "**optimised**" as a word on screen | ❌ no measurement anywhere supports it, and the brand voice rules out unbacked adjectives ("never sounds like: hype") | Shown instead as numbers: 8 GB, IP65, sealed window, waterproof, 1 pulse per turn |
| "**open**" as in open source | ❌ `../bikelog/BENCHMARK_OPENBIKESENSOR.md` records the project as "not licensed publicly yet (check)" | You publish a licence; until then the piece says what is true — the parts are parametric CAD and the build notes are published |

If you approve it, the export has to be re-rendered (§7), and `docs/media/bike-logger-reel.gif` and
`bike-logger-strip.jpg` with it: the strip's 5.8 s and 13.6 s tiles land on two of the changed beats.

- [ ] Revision A approved. *(yours to tick — in the desk, or here)*

## 5. Production log

| Step | Output | Notes |
|---|---|---|
| Plate | `composition/scene.mp4` | Live page captured frame by frame (`capture/drive.mjs`) at full 2x resolution, 1080×1920, every frame a keyframe. 28 s captures in ≈75 s |
| Composition | `composition/index.html` | GSAP word-by-word reveals; `BEATS` matched to `SHOTS` in `capture/drive.mjs` |
| Render | `export/REEL-001-kit-en.mp4`, `export/cover.png` | 142 s for 840 frames |
| QA | `qa/report.md` | Specs ✅, 30 fps CFR ✅, no hitches, no jumps, no frozen or black sections. No audio ⚠️ (silent by design) |
| Revision A | `composition/index.html` | Copy only (§4.1). Checked at 4.6, 5.0, 7.0, 9.5, 13.0, 17.5, 23.0, 24.9, 26.5, 27.9 s: every line inside the organic safe zone (above y 1498, left of x 961), nothing clipped or overlapping. Two renders of t=5.0 are byte-identical. Stills in `qa/desk/revA-after/` (gitignored). The export still holds v2: previews and the new export are yours to render |

## 6. Fact check

| Claim | Source |
|---|---|
| Raspberry Pi 5, GPS, BNO085, 3D-printed tray, sealed box | Live page, "Everything inside" and "What's in it" |
| Camera Module 3 Wide, 102° view | Live page, Camera chapter |
| Ultrasonic, how close the car came, in metres | Live page, "Every overtake" |
| A3144 + spoke magnet, speed without GPS | Live page, "Every turn" |
| BNO085 lean, pitch, acceleration | Live page, "Every lean" |
| One timeline | Live page, "One timeline" |
| Runs offline | Live page, footer |
| "Everything inside." | Live page, the box chapter's own headline (`../bikelog/site/index.html`, `#box`) |
| 8 GB, IP65 box, ASA+ tray, parametric CAD | Live page, "What's in it" (Brain / Enclosure / Tray rows) |
| Sealed window | Live page, Camera chapter chips |
| Waterproof (ultrasonic probes) | Live page, Ultrasonic chapter chips ("Waterproof probes") |
| 1 pulse per turn | Live page, Wheel chapter chips |
| Build notes published | Live page footer link, "Build notes: 3D parts, wiring, the bike →" |

**Not claimed, because the page doesn't say it:** price, what ships in the box, age range, skill level,
"no soldering", programming language, battery life. "Robotics starter kit" is the chosen positioning and "Code it"
says the software is part of the build. Before paid use, confirm the kit contents and add a price or
"what's included" line if wanted.

Revision A stays inside that line: "Everything inside." is the live page's wording about what sits in the box as
built, not a statement of what a buyer receives. The three requests it could not meet, and what unblocks each, are
in §4.1.

## 7. Rebuild

```bash
# 1. capture the live 3D scene (needs Chrome with GPU and network)
node engines/capture.mjs https://murathanyildirim.com/bike-logger /tmp/bl-frames \
  --duration 28 --size 540x960 --scale 2 --drive productions/bike-logger/REEL-001-kit/capture/drive.mjs
ffmpeg -framerate 30 -i /tmp/bl-frames/f_%05d.png -c:v libx264 -preset slow -crf 12 -pix_fmt yuv420p -g 1 \
  productions/bike-logger/REEL-001-kit/composition/scene.mp4
# 2. render the overlay (no --audio: the output is silent)
node core/render.mjs video productions/bike-logger/REEL-001-kit/composition/index.html \
  productions/bike-logger/REEL-001-kit/export/REEL-001-kit-en.mp4
scripts/qa-video.sh productions/bike-logger/REEL-001-kit/export/REEL-001-kit-en.mp4 productions/bike-logger/REEL-001-kit/qa
```

`scene.mp4` and the export are gitignored (large media): keep them locally or rebuild them. Rendering also needs
network for Archivo and IBM Plex Mono, which `brands/bike-logger/tokens.css` pulls from Google Fonts; copying them
into `brands/bike-logger/assets/fonts/` would make the piece build offline (open question for the brand).

Check a copy change without rendering the whole thing:

```bash
node core/render.mjs stills productions/bike-logger/REEL-001-kit/composition/index.html \
  productions/bike-logger/REEL-001-kit/qa/desk/check --at 5,9.5,13,17.5,23,26.5
```
