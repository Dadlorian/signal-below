#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
oc="${1:-opencode}"
version=$("$oc" --version)
echo "$version"
case "$version" in *" 2."*|*" v2."*|2.*|v2.*) ;; *) echo 'OpenCode 2 required. Try bash coding-team/check.sh opencode2'; exit 1;; esac
for file in AGENTS.md opencode.jsonc .opencode/plugins/router.ts .opencode/agents/{captain,coach,architect,builder,reviewer,debugger,expert}.md; do
  test -s "$file" || { echo "Missing $file"; exit 1; }
done
agents=$("$oc" debug agents --standalone)
for f in .opencode/agents/*.md; do
  name=$(basename "$f" .md)
  grep -Eq "\"id\":[[:space:]]*\"$name\"" <<<"$agents" || { echo "Role missing: $name"; exit 1; }
done
echo "Project files and agent IDs found. Check live routing with the exercise in coding-team/SETUP.md."
