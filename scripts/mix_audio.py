"""Mix voiceover, music and sound effects into one track for a reel.

    python3 scripts/mix_audio.py <cues.json> <out.wav>

cues.json (paths relative to the cues file):
{
  "duration": 15.0,
  "tracks": [
    {"file": "vo.mp3",      "role": "vo",    "start": 0.3},
    {"file": "music.mp3",   "role": "music", "start": 0, "volume": 0.35, "fade_in": 0.4, "fade_out": 1.2},
    {"file": "sfx-pop.mp3", "role": "sfx",   "start": 1.5, "volume": 0.8}
  ],
  "sfx": "sfx-cues.json", "sfx_dir": "sfx"
}

- "sfx" (optional) is the list render.mjs sfx writes from the composition's Studio.sfx(name, at) calls. Each name is a
  sound in sfx_dir (scripts/sfx.mjs; its index.json says where the sound hits). The hit lands one frame after the
  picture: light arrives before sound, and an early sound feels wrong sooner than a late one. What the file has before
  its hit is cut to `lead` seconds (0.08). "all" is for a riser: nothing is cut, and its loudest moment is the hit. Takes of one name are used in turn.
- Music is ducked automatically under any "vo" track (sidechain compression).
- The final mix is loudness-normalised to -14 LUFS, true peak -2.0 dBTP (AAC encoding adds ~0.6 dB, so the MP4 lands under -1.5),
  48 kHz stereo, and trimmed/padded to exactly `duration` seconds.
"""
import json
import os
import subprocess
import sys

cues_path, out = sys.argv[1], sys.argv[2]
cues = json.load(open(cues_path, encoding="utf-8"))
base = os.path.dirname(os.path.abspath(cues_path))
dur = float(cues["duration"])
tracks = list(cues["tracks"])


def sfx_tracks():
    """The composition's sound cues as mixer tracks, with each file's hit on its moment."""
    listed = json.load(open(os.path.join(base, cues["sfx"]), encoding="utf-8"))
    folder = cues.get("sfx_dir", "sfx")
    index_path = os.path.join(base, folder, "index.json")
    if not os.path.exists(index_path):
        sys.exit(f"{index_path} not found: add the sounds with scripts/sfx.mjs first")
    index = json.load(open(index_path, encoding="utf-8"))
    missing = sorted({c["name"] for c in listed["cues"]} - {k for k, v in index.items() if v})
    if missing:
        sys.exit(f"No sound for: {', '.join(missing)}. Add with scripts/sfx.mjs get \"<what>\" {os.path.join(base, folder)} --name <name>")
    used, result = {}, []
    for c in sorted(listed["cues"], key=lambda c: c["at"]):
        takes = index[c["name"]]
        n = used.get(c["name"], 0)
        used[c["name"]] = n + 1
        take = takes[n % len(takes)]
        # A riser builds into its moment, so its loudest point is the hit, not its first sound
        hit = float(take.get("peak", take["hit"]) if c.get("lead") == "all" else take["hit"])
        lead = hit if c.get("lead") == "all" else min(hit, float(c.get("lead", 0.08)))
        start = c["at"] + 1 / listed.get("fps", 30) - lead
        trim = hit - lead
        if start < 0:  # the cue is so early that part of the lead-in has no room
            trim, start = trim - start, 0.0
        length = lead + float(c["length"]) if c.get("length") else 0
        result.append({"length": length, "fade_out": length / 2, "file": os.path.join(folder, take["file"]), "role": "sfx", "start": start, "trim": trim,
                       "fade_in": 0.01 if trim > 0 else 0, "volume": c.get("volume", 0.5)})
    return result


if cues.get("sfx"):
    tracks += sfx_tracks()

inputs, chains, vo_labels, music_labels, other_labels = [], [], [], [], []
for i, t in enumerate(tracks):
    inputs += ["-i", os.path.join(base, t["file"])]
    start = float(t.get("start", 0))
    length = max(0.0, dur - start)
    if t.get("length"):
        length = min(length, float(t["length"]))
    f = [f"aformat=sample_rates=48000:channel_layouts=stereo", f"atrim={float(t.get('trim', 0)):.4f}:{float(t.get('trim', 0)) + length:.4f}", "asetpts=PTS-STARTPTS"]
    if t.get("fade_in"):
        f.append(f"afade=t=in:st=0:d={t['fade_in']}")
    if t.get("fade_out"):
        f.append(f"afade=t=out:st={max(0.0, length - float(t['fade_out'])):.3f}:d={t['fade_out']}")
    f.append(f"volume={t.get('volume', 1.0)}")
    ms = int(round(start * 1000))
    f.append(f"adelay={ms}|{ms}")
    f.append(f"apad=whole_dur={dur:.3f}")
    label = f"t{i}"
    chains.append(f"[{i}:a]{','.join(f)}[{label}]")
    {"vo": vo_labels, "music": music_labels}.get(t.get("role"), other_labels).append(label)

mix_labels = list(other_labels)
if vo_labels:
    if len(vo_labels) > 1:
        chains.append("".join(f"[{l}]" for l in vo_labels) + f"amix=inputs={len(vo_labels)}:normalize=0[vo]")
    else:
        chains.append(f"[{vo_labels[0]}]anull[vo]")
    if music_labels:
        chains.append("[vo]asplit=2[vokey][vomix]")
        mix_labels.append("vomix")
    else:
        mix_labels.append("vo")
for j, m in enumerate(music_labels):
    if vo_labels:
        key = "vokey" if j == 0 else f"vokey{j}"
        if j > 0:
            chains.append(f"[vokey]asplit=2[vokey][{key}]")  # pragma: rare (several music beds)
        chains.append(f"[{m}][{key}]sidechaincompress=threshold=0.04:ratio=8:attack=15:release=350:makeup=1[{m}d]")
        mix_labels.append(f"{m}d")
    else:
        mix_labels.append(m)

chains.append(
    "".join(f"[{l}]" for l in mix_labels)
    + f"amix=inputs={len(mix_labels)}:normalize=0,loudnorm=I=-14:TP=-2.0:LRA=11,"
    + f"aresample=48000,atrim=0:{dur:.3f}[out]"
)

cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *inputs,
       "-filter_complex", ";".join(chains), "-map", "[out]", "-ar", "48000", "-ac", "2", out]
subprocess.run(cmd, check=True)
print(f"{out}  ({dur}s, {len(tracks)} tracks, music ducked under VO: {bool(vo_labels and music_labels)})")
