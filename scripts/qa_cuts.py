"""Frames where the picture cuts, one per line, for the cut sheet in qa-video.sh.

usage: python3 qa_cuts.py <frames.gray>     every frame as 27x48 8-bit gray (scale=27:48:flags=area)

Frames this small average out rain, grain and scanlines, which hide cuts from a pixel-by-pixel comparison. A cut is a
frame that changes a lot, and far more than the frames around it. Frames close together are one fast transition, and
its biggest change stands for it.
"""
import statistics
import sys

SIZE = 27 * 48
MIN_CHANGE = 10   # mean levels (of 255) from the frame before
MIN_RATIO = 6     # times the median change of the 8 frames on each side
SAME = 6          # frames


def find_cuts(raw):
    frames = [raw[i:i + SIZE] for i in range(0, len(raw) - SIZE + 1, SIZE)]
    change = [0.0] + [sum(abs(a - b) for a, b in zip(x, y)) / SIZE for x, y in zip(frames, frames[1:])]
    cuts = []
    for n in range(1, len(change)):
        around = change[max(1, n - 8):n] + change[n + 1:n + 9]
        if not around or change[n] < MIN_CHANGE or change[n] < MIN_RATIO * max(0.3, statistics.median(around)):
            continue
        if cuts and n - cuts[-1] <= SAME:
            if change[n] > change[cuts[-1]]:
                cuts[-1] = n
        else:
            cuts.append(n)
    return cuts


if __name__ == "__main__":
    with open(sys.argv[1], "rb") as f:
        print("\n".join(map(str, find_cuts(f.read()))))
