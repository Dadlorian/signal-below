#!/usr/bin/env bash
# scripts/start-tunnel.sh [port]   (default port: 5173)
# Opens a Cloudflare Quick Tunnel to a local server so a phone or another
# computer can open the printed trycloudflare.com URL.
# Owner-approved for local multi-device testing only:
#   - never tunnel anything containing secrets or personal data
#   - stop the tunnel (Ctrl+C) when testing ends
set -eu

PORT="${1:-5173}"

# Fail early with a clear message if no dev server is running on this port.
# (bash can probe a TCP port directly, so no extra tools are needed.)
if ! (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then
  echo "Nothing is listening on http://localhost:$PORT." >&2
  echo "Start your dev server first, or pass a different port: $0 8080" >&2
  exit 1
fi

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "cloudflared is not installed (or not on PATH)." >&2
  exit 1
fi

echo "Tunneling http://localhost:$PORT — copy the trycloudflare.com URL printed below."
# Runs in the foreground so the URL stays visible; Ctrl+C stops the tunnel.
exec cloudflared tunnel --url "http://localhost:$PORT"
