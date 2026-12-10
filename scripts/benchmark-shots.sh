#!/usr/bin/env bash
# Screenshots of the bundled sample in five fixed states (rest, head turn, blink, mouth, wind) for before/after comparison.
#
#   scripts/benchmark-shots.sh <out-dir> [base-url]
#
# Needs `agent-browser` and a running dev/preview server (default http://127.0.0.1:5173/, pnpm dev).
# Auto drivers are switched off so every shot is repeatable; only the wind shot keeps physics running.
set -euo pipefail
OUT="${1:?usage: benchmark-shots.sh <out-dir> [base-url]}"
URL="${2:-http://127.0.0.1:5173/}"
S="l2d-bench-$$"
mkdir -p "$OUT"
ab() { agent-browser --session "$S" "$@"; }
trap 'ab close >/dev/null 2>&1 || true' EXIT

ab set viewport 1440 900 >/dev/null
ab open "$URL" >/dev/null
for _ in $(seq 1 40); do
  [ "$(ab eval '!!(window.__live2d && window.__live2d.model)' | tail -1)" = "true" ] && break
  sleep 1
done
sleep 2

# state <name> <js that mutates window.__live2d.controller> <settle ms>
state() {
  ab eval "(() => { const c = window.__live2d.controller; c.reset(); c.pointer = null;
    c.toggles.follow = false; c.toggles.blink = false; c.toggles.breath = false; c.toggles.glow = false; c.toggles.physics = false;
    $2 })()" >/dev/null
  ab wait "$3" >/dev/null
  ab screenshot "$OUT/$1.png" >/dev/null
  echo "shot $1"
}

state 1-rest   "" 1200
state 2-turn   "c.setBase('ParamAngleX', 28); c.setBase('ParamAngleY', -12); c.setBase('ParamAngleZ', 8);" 1200
state 3-blink  "c.setBase('ParamEyeLOpen', 0); c.setBase('ParamEyeROpen', 0);" 1200
state 4-mouth  "c.setBase('ParamMouthOpenY', 0.95); c.setBase('ParamMouthForm', 0.45); c.setBase('ParamMouthFunnel', 0.15);" 1200
state 5-wind   "c.toggles.physics = true; c.setBase('ParamWind', 1);" 2500

# parameter snapshot, so a later run can prove the same states were reproduced
ab eval 'JSON.stringify({parts: window.__live2d.model.rig.parts.length, params: window.__live2d.model.rig.parameters.length, physics: window.__live2d.model.rig.physics.length})' | tail -1 > "$OUT/model.json"
echo "done -> $OUT"
