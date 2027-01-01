# Captain for Orca and OpenCode 2

## Install or replace the old kit

1. Extract to a temporary folder. Review the plugin before trusting it. Work in the actual repository or worktree open in Orca, on the machine where OpenCode runs. Keep a backup outside the repo.
2. Copy the **contents**, including the hidden .opencode folder, into that project root. Replace the previous kit's unmodified opencode.jsonc and coding-team files. If you customized them, preserve your changes separately. Remove the old inline Captain and specialist entries when merging so they cannot override the Markdown files. Keep unrelated settings. Merge existing AGENTS.md guidance and check for collisions in .opencode. Avoid duplicate opencode.json and opencode.jsonc settings. Commit the project files if other worktrees need them.
3. Open Orca's Git Bash terminal in the project and run the following. If the v2 binary is named opencode2, pass opencode2 after check.sh and launch opencode2 instead.

```bash
bash coding-team/check.sh
opencode
```

4. Use /connect to sign into OpenCode if needed. Confirm this account has Go access. Start a **new** session with Captain and GPT-6 Luna. Existing sessions can keep previous selections. Leave auto-approval off. If you see another agent, check the active host, worktree, OpenCode version, project trust and any overrides in Orca. The terminal CLI is the tested entry point. Orca Chat may differ.

## Live check

Ask “Teach me loops. First tell me the bracketed route from your system message, then use Coach. No file changes.” Expect [coach] and an actual Coach child session. Check the activity history. A chat claim alone is insufficient. If no route appears, check that .opencode/plugins/router.ts exists, project plugins can run and the CLI is v2. If the role is missing, run the check above. For unavailable models check /models, account access, regional settings and allowance. Keep Use balance off to avoid overage billing. No API keys belong in this repo.

## What the router does

The local TypeScript context hook adds a preferred first role to Captain's system instructions. It recognizes hints, reviews, debugging, planning, learning and building, in that order. Other wording falls back to Captain's judgment. Captain decides whether to call a child. Each child has its own model and fresh context. The plugin does not replace the session model or guarantee a handoff.

A prompt starting with “Still broken”, “Fix failed” or “Same error” counts as a failure report. Two reports in visible history suppress the subagent tool and request a pause. To continue, start a message with “Reset route. Ask Expert for a diagnosis” or “New task”. This counts user reports, not failed tests. Compaction can remove older reports. “One hint only” also suppresses delegation. Expert requests approval. Only Builder is configured to request edits and shell commands among these roles. Review permissions carefully. This is not sandboxing or a spending cap.

## All 32 (optional)

For an unmodified kit, from the project root run these Git Bash commands. Back up edits first. The starter has seven active roles. The extra 25 are read-only advisers with approval prompts. No need to activate these for everyday use.

```bash
cp coding-team/all-32.json opencode.jsonc
cp coding-team/reserve/*.md .opencode/agents/
cp coding-team/captain-expanded.md .opencode/agents/captain.md
bash coding-team/check.sh
```

Restart in a new session. To revert, move only the 25 added files listed in coding-team/reserve out of .opencode/agents, restore coding-team/captain-starter.md as .opencode/agents/captain.md and coding-team/starter.json as opencode.jsonc. To uninstall, restore your backup and remove only files added by this kit.

## Verification boundary

On Linux, OpenCode 2.7.0 resolved both profiles and their role model IDs and permission rules. A separate test copy used local simulated model endpoints. The real CLI ran the plugin, applied the shared guidance, started a Coach child and received its result. The simulated provider was scripted to call Coach. Real Go decisions, account access, Windows and Orca Chat remain untested. No plugin installation script or separate router service is required.

[Agents](https://opencode.ai/docs/agents/) · [Plugin hooks](https://opencode.ai/docs/build/plugins/server) · [Go](https://opencode.ai/docs/go/) · [Orca](https://orca.dev/docs/cli/orchestration)
