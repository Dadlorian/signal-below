import { Plugin } from "@opencode/plugin"

// Pure rules. Recompute from visible history so retries never increment a counter.
function route(history: string[]) {
  const latest = history.at(-1) || ""
  let failures = 0
  for (const text of history) {
    if (/^(?:new task|reset route|fixed|it works)\b/i.test(text)) failures = 0
    else if (/^(?:still broken|still fails|same error|fix failed|that didn't work|it still doesn't work)\b/i.test(text)) failures++
  }
  if (failures >= 2) return "pause"
  if (/\b(?:only a hint|hint only|no spoilers|one hint|just a hint)\b/i.test(latest)) return "hint"
  if (/\b(?:review|check my code|reviewer)\b/i.test(latest)) return "reviewer"
  if (/\b(?:debugger|debug|broken|crash(?:es)?|error|bug|fix|fails?|doesn't work|didn't work)\b/i.test(latest)) return "debugger"
  if (/\b(?:architect|plan|milestones|roadmap|design a game)\b/i.test(latest)) return "architect"
  if (/\b(?:coach|explain|teach|learn|quiz me|how does|what is)\b/i.test(latest)) return "coach"
  if (/\b(?:builder|build|implement|add|create|make|write)\b/i.test(latest)) return "builder"
  return "auto"
}

export default Plugin.define({
  id: "captain-router",
  async setup(ctx) {
    await ctx.session.hook("context", event => {
      if (event.agent !== "captain") return
      const history = event.messages.filter(m => m.role === "user").map(m =>
        m.content.map(p => p.type === "text" ? p.text : "").join(" ").trim()).filter(s => !s.startsWith("<background-result"))
      const choice = route(history)
      if (choice === "pause" || choice === "hint") delete event.tools.subagent
      const instruction = choice === "pause"
        ? "Pause. Two failure reports received. Summarize the evidence. Tell the user to send 'Reset route. Ask Expert for a diagnosis' to request approval, or 'New task' to start over."
        : choice === "hint" ? "Give one short hint directly. No solution."
        : choice === "auto" ? "Answer directly or choose a specialist based on context."
        : "Prefer "+choice+" as first specialist. Honor explicit role, scope and no-edit requests. Do not repeat a completed handoff."
      event.system.push({type:"text", text:"Captain route ["+choice+"]. "+instruction})
    })
  }
})
