#!/usr/bin/env bash
# deploy/lab/run-lab.sh <image> <build-label>   e.g.  run-lab.sh signal-below:stage fixed
# Starts the STAGING copy (port 5175, this computer only) with the Bug Lab overlay added.
# The overlay is injected by nginx at request time. It is NOT in any image, so the live site never has it.
set -eu
IMG="${1:?image, e.g. signal-below:stage}"; LABEL="${2:?label shown in the panel, e.g. fixed or before}"
HERE="$(cd "$(dirname "$0")" && pwd)"
CONF="$(mktemp /tmp/signal-below-lab.XXXXXX)"   # kept: the container reads it; /tmp is cleaned by the OS
python3 -I - "$HERE/../nginx.conf" "$LABEL" > "$CONF" <<'PY'
import sys
t = open(sys.argv[1]).read(); label = sys.argv[2]
lab = '  location ^~ /__lab/ { alias /lab/; add_header Cache-Control "no-store" always; }\n'
inj = ("    sub_filter '</body>' '<script>window.__LAB_BUILD=\"%s\"</script><script src=\"/__lab/lab.js\"></script></body>';\n"
       "    sub_filter_once on;\n    etag off;\n    if_modified_since off;\n") % label
t = t.replace("  location ^~ /assets/", lab + "  location ^~ /assets/", 1)
t = t.replace("  location / {\n", "  location / {\n" + inj, 1)
sys.stdout.write(t)
PY
chmod 644 "$CONF"
docker rm -f signal-below-stage >/dev/null 2>&1 || true
docker run -d --name signal-below-stage -p 127.0.0.1:5175:8080 --read-only --tmpfs /tmp \
  --cap-drop ALL --security-opt no-new-privileges --pids-limit 100 --memory 256m --user 101 \
  -v "$HERE/web:/lab:ro" -v "$CONF:/etc/nginx/conf.d/default.conf:ro" "$IMG" >/dev/null
sleep 2
curl -s http://127.0.0.1:5175/ | grep -q '__lab/lab.js' && echo "Lab is on: http://127.0.0.1:5175  (build: $LABEL)" || { echo "Lab did not inject"; exit 1; }
