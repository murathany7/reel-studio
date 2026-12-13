#!/usr/bin/env bash
# Check the tools Reel Studio needs (and the optional ones), with the fix for each. Exit 1 if a required one is missing.
#   bash scripts/doctor.sh [project_dir]        (npx reel-studio doctor; default: this folder)
cd "${1:-.}" || exit 1
missing=0
ok() { printf '  ✅ %s\n' "$1"; }
no() { printf '  ❌ %s  → %s\n' "$1" "$2"; missing=1; }
opt() { printf '  ➖ %s\n' "$1"; }

echo "Tools:"
if command -v node >/dev/null; then
  major=$(node -p 'process.versions.node.split(".")[0]')
  [ "$major" -ge 18 ] && ok "node $(node -v)" || no "node $(node -v)" "Reel Studio needs Node 18+"
else no node "install Node 18+"; fi
command -v ffmpeg >/dev/null && ok ffmpeg || no ffmpeg "brew install ffmpeg (Linux: apt install ffmpeg)"
chrome="${CHROME_PATH:-}"
for c in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" /usr/bin/google-chrome /usr/bin/google-chrome-stable /usr/bin/chromium /usr/bin/chromium-browser; do
  [ -z "$chrome" ] && [ -x "$c" ] && chrome="$c"
done
[ -n "$chrome" ] && ok "Chrome ($chrome)" || no "Google Chrome" "install it, or set CHROME_PATH"
if [ -f core/render.mjs ]; then
  [ -d core/node_modules/playwright-core ] && ok "renderer installed (core/node_modules)" || no "renderer not installed" "npm install --prefix core"
fi
command -v python3 >/dev/null && ok python3 || no python3 "needed for the audio mix and QA scripts"
command -v blender >/dev/null || [ -x /Applications/Blender.app/Contents/MacOS/Blender ] && ok "Blender (optional)" || opt "Blender not found (optional, only for 3D plates)"
command -v whisper-cli >/dev/null && ok "whisper-cpp (optional)" || opt "whisper-cpp not found (optional, for captions and word timings: brew install whisper-cpp)"
{ [ -n "${RHUBARB:-}" ] || command -v rhubarb >/dev/null || ls "$HOME"/.cache/rhubarb-lip-sync/*/rhubarb >/dev/null 2>&1; } \
  && ok "Rhubarb Lip Sync (optional)" \
  || opt "Rhubarb Lip Sync not found (optional, for lip sync: see scripts/lipsync.sh)"
python3 -c "import kokoro_onnx, soundfile" 2>/dev/null && ok "Kokoro voice (optional)" \
  || opt "Kokoro not found (optional, free AI voiceover: pip install kokoro-onnx soundfile)"
exit $missing
