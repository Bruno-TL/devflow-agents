import { readFileSync } from 'node:fs'

// --claude e --codex dizem qual cliente chamou. Sem opção (instalação antiga), só bloqueia.
const client = process.argv[2]
const reply = (permissionDecision,permissionDecisionReason) => console.log(JSON.stringify({hookSpecificOutput:{
  hookEventName:'PreToolUse',permissionDecision,permissionDecisionReason
}}))
const manual = ' Peça ao usuário para rodar.'
try {
  const { decide } = await import('./check.mjs')
  const e = JSON.parse(readFileSync(0,'utf8'))
  const v = decide(e.tool_name,e.tool_input,e.cwd)
  if (v && !v.ask) reply('deny',v.reason)
  // O Codex ignora "ask" e executa. turn_id só existe nele.
  else if (v && client === '--claude' && !e.turn_id && e.permission_mode !== 'bypassPermissions') reply('ask','DevFlow: '+v.reason)
  else if (v && client === '--codex') {
    const { consume, request } = await import('./release.mjs')
    if (!consume(e)) {
      const id = request(e,v.reason)
      reply('deny',v.reason+(id ? ` Chame a ferramenta "liberar" do servidor devflow com o id ${id}. Se o usuário liberar, repita o mesmo comando. Sem essa ferramenta, peça ao usuário para rodar.` : manual))
    }
  } else if (v) reply('deny',v.reason+manual)
} catch {
  reply('deny','Falha ao validar ação. Confira a configuração do DevFlow.')
}
