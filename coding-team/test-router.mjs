// Optional offline check with Node 22.18+ or 24. Uses the local hook with a stub SDK.
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import assert from 'node:assert/strict'
const code=readFileSync(new URL('../.opencode/plugins/router.ts',import.meta.url),'utf8')
const js=stripTypeScriptTypes(code.replace('import { Plugin } from "@opencode/plugin"','const Plugin={define:p=>p}'))
const plugin=(await import('data:text/javascript,'+encodeURIComponent(js))).default
let hook
await plugin.setup({session:{hook:(name,f)=>{assert.equal(name,'context');hook=f}}})
const cases=[
 [['teach me loops'],'coach'],[['plan a game'],'architect'],[['build a counter'],'builder'],
 [['fix this bug'],'debugger'],[['review this fix'],'reviewer'],[['one hint only'],'hint'],
 [['still broken','same error'],'pause'],[['still broken','same error','New task. Build a menu'],'builder'],
 [['teach me','<background-result>build'],'coach'],[['hello'],'auto']]
for(const [messages,expected] of cases){
 const event={agent:'captain',messages:messages.map(text=>({role:'user',content:[{type:'text',text}]})),tools:{subagent:{}},system:[]}
 hook(event)
 assert.ok(event.system[0].text.includes('['+expected+']'))
 assert.equal('subagent' in event.tools,!['hint','pause'].includes(expected))
}
console.log('Passed '+cases.length+' routing checks')
