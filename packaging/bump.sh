#!/usr/bin/env bash
# Set the version everywhere it lives: package.json, the plugin manifests (Claude Code, Codex, Copilot),
# python/pyproject.toml, core/lib/usage.mjs.
#   packaging/bump.sh 0.2.2      then commit and push: the Release workflow publishes it
set -euo pipefail

v="${1:?usage: packaging/bump.sh <major.minor.patch>}"
[[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "not a version: $v" >&2; exit 1; }
root="$(cd "$(dirname "$0")/.." && pwd)"

manifests=(package.json .claude-plugin/plugin.json .codex-plugin/plugin.json .github/plugin/plugin.json)
for f in "${manifests[@]}"; do
  sed -i.bak -E "s/\"version\": \"[^\"]+\"/\"version\": \"$v\"/" "$root/$f" && rm "$root/$f.bak"
done
sed -i.bak -E "s/^version = \"[^\"]*\"/version = \"$v\"/" "$root/python/pyproject.toml" && rm "$root/python/pyproject.toml.bak"
sed -i.bak -E "s/^export const VERSION = \"[^\"]*\"/export const VERSION = \"$v\"/" "$root/core/lib/usage.mjs" && rm "$root/core/lib/usage.mjs.bak"
(cd "$root" && grep -H -E '"version"|^version|^export const VERSION' "${manifests[@]}" python/pyproject.toml core/lib/usage.mjs)
