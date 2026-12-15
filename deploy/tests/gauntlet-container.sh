#!/usr/bin/env bash
# SERVER ONLY. Runs the Gauntlet checks inside a throw-away container: no network, read-only, his code is only read.
# Usage: deploy/tests/gauntlet-container.sh [git-ref] [vitest args...]      e.g.  gauntlet-container.sh 891e961
# Tools come from ~/.cache/gauntlet/node_modules (built by scan/contained-install.sh --project deploy/tests, then scanned).
set -eu
HERE=$(cd "$(dirname "$0")/../.." && pwd -P)
REF=${1:-HEAD}; [ $# -gt 0 ] && shift
NM=${GAUNTLET_NM:-$HOME/.cache/gauntlet/node_modules}
[ -d "$NM/vitest" ] || { echo "no tools at $NM - run scan/contained-install.sh --project deploy/tests --keep, then copy its out/node_modules there" >&2; exit 2; }
GAME=project-bolt-stackblitz-starters-kppnjtxg/project
S=$(mktemp -d /tmp/gauntlet.XXXXXX); trap 'rm -rf "$S"' EXIT
mkdir -p "$S/game" "$S/tests/node_modules"
git -C "$HERE" archive "$REF" "$GAME/src" | tar -x -C "$S/game"
(cd "$HERE/deploy/tests" && tar -c --exclude=node_modules --exclude='*.sh' .) | tar -x -C "$S/tests"
chmod -R a+rX "$S"
echo "Gauntlet: game code at $REF ($(git -C "$HERE" rev-parse --short "$REF"))"
docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
  -u "$(id -u):$(id -g)" --tmpfs /tmp --memory 2g --pids-limit 512 -e HOME=/tmp -e CI=1 \
  -e GAME_SRC=/w/game/$GAME/src -e FORCE_COLOR=0 \
  -v "$S:/w:ro" -v "$NM:/w/tests/node_modules:ro" -w /w/tests node:22-bookworm-slim \
  node node_modules/vitest/vitest.mjs run --root /w/tests --configLoader native "$@"
