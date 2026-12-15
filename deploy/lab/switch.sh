#!/usr/bin/env bash
# deploy/lab/switch.sh before|after|rebuild
#   before  = the test copy runs today's LIVE build (image signal-below:next), with the Bug Lab on it
#   after   = the test copy runs the latest FIXED build (image signal-below:stage)
#   rebuild = build the fixed build from the files in the project now, then run it ("after")
# Always port 5175, this computer only. The live site (port 5173) is never touched.
set -eu
HERE="$(cd "$(dirname "$0")" && pwd)"
case "${1:-}" in
  before)  "$HERE/run-lab.sh" signal-below:next before ;;
  after)   "$HERE/run-lab.sh" signal-below:stage fixed ;;
  rebuild) ( cd "$HERE/../../project-bolt-stackblitz-starters-kppnjtxg/project" && docker build -q -f ../../deploy/Dockerfile --build-context deploy=../../deploy -t signal-below:stage . >/dev/null ) && "$HERE/run-lab.sh" signal-below:stage fixed ;;
  *) echo "usage: switch.sh before|after|rebuild"; exit 2 ;;
esac
