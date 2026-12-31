import { createInterface } from 'node:readline'
import { approve, pending, refuse } from './release.mjs'

// Servidor MCP mínimo: a pergunta vai do cliente direto para o usuário, sem passar pelo agente.
const send = m => process.stdout.write(JSON.stringify({jsonrpc:'2.0',...m})+'\n')
const tool = {
  name:'liberar',
  description:'Pede ao usuário, com botões, a liberação única de um comando que o DevFlow bloqueou. Use o id informado no bloqueio.',
  inputSchema:{type:'object',properties:{id:{type:'string',description:'Id informado pelo bloqueio do DevFlow'}},required:['id'],additionalProperties:false},
  annotations:{title:'Liberar comando',readOnlyHint:true,destructiveHint:false,openWorldHint:false}
}
const waiting = new Map()
let asks = false, next = 0
const answer = (id,text,isError=false) => send({id,result:{content:[{type:'text',text}],isError}})

function call(id,args) {
  const item = pending(args?.id)
  if (!item) return answer(id,'Pedido inexistente ou vencido. Rode o comando de novo para gerar outro id.',true)
  if (!asks) return answer(id,'Este cliente não abre a confirmação. Peça ao usuário para rodar o comando.',true)
  const key = 'devflow-'+(++next)
  waiting.set(key,{id,release:args.id})
  send({id:key,method:'elicitation/create',params:{
    message:'DevFlow — '+item.reason+'\n\nPasta: '+item.cwd+'\n\n'+item.summary+'\n\nLiberar uma única vez?',
    // Escolha obrigatória: com aprovações desligadas o Codex aceita sozinho um formulário vazio.
    requestedSchema:{type:'object',required:['decisao'],properties:{decisao:{type:'string',title:'Decisão',oneOf:[{const:'nao',title:'Não liberar'},{const:'liberar',title:'Liberar uma vez'}]}}}
  }})
}

createInterface({input:process.stdin}).on('line',line=>{
  let m
  try { m = JSON.parse(line) } catch { return }
  if (!m.method && waiting.has(m.id)) {
    const { id, release } = waiting.get(m.id)
    waiting.delete(m.id)
    if (m.result?.action === 'accept' && m.result.content?.decisao === 'liberar' && approve(release)) return answer(id,'Liberado uma vez. Repita exatamente o mesmo comando, na mesma pasta.')
    refuse(release)
    return answer(id,'O usuário não liberou. Não tente de outra forma.',true)
  }
  if (!m.method || m.id === undefined) return
  if (m.method === 'initialize') {
    asks = Boolean(m.params?.capabilities?.elicitation)
    return send({id:m.id,result:{protocolVersion:m.params?.protocolVersion ?? '2025-06-18',capabilities:{tools:{}},serverInfo:{name:'devflow',version:'1.0.0'}}})
  }
  if (m.method === 'ping') return send({id:m.id,result:{}})
  if (m.method === 'tools/list') return send({id:m.id,result:{tools:[tool]}})
  if (m.method === 'tools/call' && m.params?.name === 'liberar') return call(m.id,m.params.arguments)
  send({id:m.id,error:{code:-32601,message:'Método desconhecido'}})
})
