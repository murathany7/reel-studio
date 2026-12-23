# reel-studio init [dir] [--update]: copy the Reel Studio kit and its agent skills into a project.
# reel-studio social: optional posting. reel-studio lint / doctor: the composition linter and the tool check.
# Same as bin/reel-studio.mjs; the kit in kit/ is the npm package's files, copied in by packaging/build-python.sh.
import shutil
import subprocess
import sys
from pathlib import Path

from . import __version__

KIT = Path(__file__).resolve().parent / "kit"

USAGE = f"""Reel Studio {__version__}: say what you want to promote, get a finished reel. Made by your AI assistant (Claude Code, Codex, Copilot).

  reel-studio init [dir]           copy the kit and skills into dir (default: here) and install it
  reel-studio init [dir] --update  refresh core/, engines/, looks/, scripts/, social/ and skills from this version
  reel-studio social               optional: connect Instagram, TikTok, YouTube, X… and post finished videos
  reel-studio lint <page|folder>   check compositions for hidden clocks, randomness and render breakers
  reel-studio doctor               check Node, Chrome, ffmpeg and the optional tools
  reel-studio usage off            stop the anonymous usage counts (status, on)

Needs Node 18+, Google Chrome and ffmpeg (the renderer runs on Node).
Claude Code plugin instead:  /plugin marketplace add murathany7/reel-studio
More: https://github.com/murathany7/reel-studio"""


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    cmd, rest = (args[0], args[1:]) if args else (None, [])

    if cmd in ("--version", "-V"):
        print(__version__)
        return 0

    if cmd == "init":
        if sys.platform == "win32":
            print("reel-studio init needs bash and rsync (macOS, Linux or WSL).", file=sys.stderr)
            return 1
        missing = [t for t in ("bash", "rsync", "npm") if not shutil.which(t)]
        if missing:
            print(f"reel-studio init needs {', '.join(missing)} on PATH (npm comes with Node 18+).", file=sys.stderr)
            return 1
        r = subprocess.run(["bash", str(KIT / "scripts/init-project.sh"), str(KIT), *rest, "--with-skills"])
        if r.returncode == 0:
            print("""
Ready. Open this folder in Claude Code, Codex or GitHub Copilot (agent mode) and just say what you need, like:
  "Here's my website: https://… Make me a reel.\"""")
        return r.returncode

    if cmd == "lint":
        if not shutil.which("node"):
            print("reel-studio lint needs Node 18+ on PATH.", file=sys.stderr)
            return 1
        return subprocess.run(["node", str(KIT / "scripts/lint.mjs"), *rest]).returncode

    if cmd == "usage":
        if not shutil.which("node"):
            print("reel-studio usage needs Node 18+ on PATH.", file=sys.stderr)
            return 1
        return subprocess.run(["node", str(KIT / "core/lib/usage.mjs"), *rest]).returncode

    if cmd == "social":
        script = Path("social/cli.mjs")  # the project's own copy
        if not script.exists() or not shutil.which("node"):
            print("No social/ here (run `reel-studio init` first), or Node 18+ is missing.", file=sys.stderr)
            return 1
        return subprocess.run(["node", str(script), *rest]).returncode

    if cmd == "doctor":
        if sys.platform == "win32" or not shutil.which("bash"):
            print("reel-studio doctor needs bash (macOS, Linux or WSL).", file=sys.stderr)
            return 1
        return subprocess.run(["bash", str(KIT / "scripts/doctor.sh"), *rest]).returncode

    print(USAGE)
    return 1 if cmd and cmd not in ("help", "--help", "-h") else 0
