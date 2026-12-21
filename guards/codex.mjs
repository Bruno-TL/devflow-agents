import { readFileSync } from 'node:fs'
let reason
try {
  const { check } = await import('./check.mjs')
  const e = JSON.parse(readFileSync(0,'utf8'))
  reason = check(e.tool_name,e.tool_input,e.cwd)
} catch {
  reason = 'Falha ao validar ação. Confira a configuração do DevFlow.'
}
if (reason) console.log(JSON.stringify({hookSpecificOutput:{
  hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:reason
}}))
