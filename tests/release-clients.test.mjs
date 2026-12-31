import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { request, pending, approve, consume } from '../plugins/devflow/guards/release.mjs'

const home = fs.mkdtempSync(path.join(os.tmpdir(),'devflow clients '))
const root = path.join(home,'project')
fs.mkdirSync(root)
test.after(()=>fs.rmSync(home,{recursive:true,force:true}))
const env = {...process.env,HOME:home,USERPROFILE:home}
const event = (over={})=>({tool_name:'Bash',tool_input:{command:'rm -rf dist'},cwd:root,turn_id:'t1',...over})
const file = id=>path.join(home,'.devflow/liberacoes',id+'.json')

test('a liberação só passa aprovada, uma vez e para a mesma chamada',()=>{
  const id = request(event(),'motivo',home)
  assert.match(id,/^[0-9a-f]{32}$/)
  assert.equal(consume(event(),home),false)
  assert.deepEqual([pending(id,home).summary,pending(id,home).reason],['rm -rf dist','motivo'])
  assert.equal(approve(id,home),true)
  assert.equal(consume(event({tool_input:{command:'rm -rf src'}}),home),false)
  assert.equal(consume(event({cwd:home}),home),false)
  assert.equal(consume(event({tool_name:'mcp__x__delete'}),home),false)
  assert.equal(consume(event(),home),true)
  assert.equal(consume(event(),home),false)
})
test('liberação vencida, inexistente ou com id forjado não vale',()=>{
  const id = request(event(),'motivo',home)
  const age = ()=>fs.writeFileSync(file(id),JSON.stringify({...JSON.parse(fs.readFileSync(file(id))),at:Date.now()-11*60_000}))
  age()
  assert.equal(pending(id,home),undefined)
  assert.equal(approve(id,home),false)
  request(event(),'motivo',home)
  approve(id,home)
  age()
  assert.equal(consume(event(),home),false)
  request(event({cwd:home}),'motivo',home)
  assert.equal(fs.existsSync(file(id)),false)
  for (const bad of ['../../system-design/devflow','',undefined,'a'.repeat(32)]) {
    assert.equal(pending(bad,home),undefined)
    assert.equal(approve(bad,home),false)
  }
})
test('o pedido mostra tudo, não guarda conteúdo de arquivo e recusa texto longo demais',()=>{
  const patch = '*** Update File: .env\n+SENHA=segredo123\n*** Delete File: a.js'
  const id = request(event({tool_name:'apply_patch',tool_input:{command:patch}}),'motivo',home)
  assert.equal(pending(id,home).summary,'*** Update File: .env\n*** Delete File: a.js')
  assert.doesNotMatch(fs.readFileSync(file(id),'utf8'),/segredo123/)
  assert.equal(request(event({tool_input:{command:'rm '+'x'.repeat(5000)}}),'motivo',home),undefined)
})

const hook = (args,e)=>{
  const r = spawnSync(process.execPath,['plugins/devflow/guards/codex.mjs',...args],{input:JSON.stringify(e),env,encoding:'utf8'})
  assert.equal(r.status,0,r.stderr)
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : undefined
}
test('Claude Code recebe a pergunta, e só ele',()=>{
  const claude = event({turn_id:undefined,permission_mode:'auto'})
  assert.equal(hook(['--claude'],claude).permissionDecision,'ask')
  assert.match(hook(['--claude'],claude).permissionDecisionReason,/confirmação/)
  assert.equal(hook(['--claude'],{...claude,permission_mode:'bypassPermissions'}).permissionDecision,'deny')
  assert.equal(hook(['--claude'],event()).permissionDecision,'deny')
  assert.equal(hook([],claude).permissionDecision,'deny')
  assert.equal(hook(['--claude'],{...claude,tool_input:{command:'ssh a@b'}}).permissionDecision,'ask')
  assert.equal(hook(['--claude'],{...claude,tool_input:{command:'ssh-add'}}).permissionDecision,'deny')
  assert.equal(hook(['--claude'],{...claude,tool_input:{command:'ls'}}),undefined)
})
test('Codex bloqueia, indica a liberação e deixa passar uma vez',()=>{
  const e = event({tool_input:{command:'rm -rf build'}})
  const first = hook(['--codex'],e)
  assert.equal(first.permissionDecision,'deny')
  const id = first.permissionDecisionReason.match(/[0-9a-f]{32}/)[0]
  assert.equal(hook(['--codex'],e).permissionDecision,'deny')
  approve(id,home)
  assert.equal(hook(['--codex'],e),undefined)
  assert.equal(hook(['--codex'],e).permissionDecision,'deny')
  for (const [command,released] of [['ssh a@b',true],['ssh-add',false]]) {
    const v = hook(['--codex'],event({tool_input:{command}}))
    assert.equal(v.permissionDecision,'deny')
    assert.equal(/[0-9a-f]{32}/.test(v.permissionDecisionReason),released,command)
  }
})

const mcp = async (id,action,content={},capabilities={elicitation:{}})=>{
  const child = spawn(process.execPath,['plugins/devflow/guards/release-mcp.mjs'],{env})
  const send = m=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',...m})+'\n')
  const seen = {}
  send({id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities}})
  for await (const line of createInterface({input:child.stdout})) {
    const m = JSON.parse(line)
    if (m.method==='elicitation/create') { seen.form = m.params; send({id:m.id,result:{action,content}}) }
    else if (m.id===1) { send({method:'notifications/initialized'}); send({id:2,method:'tools/list'}) }
    else if (m.id===2) { seen.tools = m.result.tools; send({id:3,method:'tools/call',params:{name:'liberar',arguments:{id}}}) }
    else if (m.id===3) { seen.result = m.result; child.stdin.end() }
  }
  return seen
}
test('o servidor mostra o comando real e só o aceite do usuário libera',async()=>{
  const e = event({tool_input:{command:'rm -rf tmp'}})
  // Codex sem aprovações aceita sozinho, mas não preenche a escolha.
  const yes = {decisao:'liberar'}
  for (const [action,content,ok] of [['decline',null,false],['cancel',yes,false],['accept',{},false],['accept',null,false],['accept',{decisao:'nao'},false],['accept',yes,true]]) {
    const id = request(e,'motivo',home)
    const seen = await mcp(id,action,content)
    // O texto do pedido pode ter endereço de servidor: recusado, não fica em disco.
    assert.equal(fs.existsSync(file(id)),ok)
    assert.deepEqual(seen.tools.map(t=>t.name),['liberar'])
    assert.match(seen.form.message,/rm -rf tmp/)
    assert.ok(seen.form.message.includes(root))
    assert.deepEqual(seen.form.requestedSchema.required,['decisao'])
    assert.equal(seen.form.requestedSchema.properties.decisao.default,undefined)
    assert.equal(Boolean(seen.result.isError),!ok)
    assert.equal(consume(e,home),ok)
  }
  const none = await mcp('a'.repeat(32),'accept',yes)
  assert.equal(none.form,undefined)
  assert.equal(none.result.isError,true)
  const mute = await mcp(request(e,'motivo',home),'accept',yes,{})
  assert.equal(mute.form,undefined)
  assert.equal(mute.result.isError,true)
  assert.equal(consume(e,home),false)
})
test('OpenCode V2 pergunta por formulário, que o --auto não responde',async()=>{
  const { default:plugin } = await import('../plugins/devflow/guards/opencode-v2.mjs')
  const run = async (state,command='rm x')=>{
    let before, reads = 0
    const forms = []
    const form = state && {create:async f=>{forms.push(f);return {id:'f1'}},get:async()=>({state:reads++ ? state : {status:'pending'}})}
    await plugin.setup({location:{directory:root},tool:{hook:async(n,f)=>{before=f}},session:{form}})
    return {forms,call:()=>before({tool:'shell',input:{command},sessionID:'s'})}
  }
  const accepted = {status:'answered',answer:{decisao:'liberar'}}
  const yes = await run(accepted)
  await yes.call()
  assert.equal(yes.forms[0].sessionID,'s')
  assert.equal(yes.forms[0].fields[0].description,'rm x')
  assert.deepEqual(yes.forms[0].fields[0].options.map(o=>o.value),['nao','liberar'])
  for (const state of [{status:'answered',answer:{decisao:'nao'}},{status:'answered',answer:{}},{status:'cancelled'},undefined])
    await assert.rejects((await run(state)).call(),/não liberou/)
  for (const command of ['ssh-add','rm '+'x'.repeat(5000)]) {
    const r = await run(accepted,command)
    await assert.rejects(r.call(),/DevFlow/)
    assert.equal(r.forms.length,0)
  }
})
test('cada cliente carrega o hook certo',()=>{
  const read = f=>JSON.parse(fs.readFileSync('plugins/devflow/'+f,'utf8'))
  assert.match(read('hooks/hooks.json').hooks.PreToolUse[0].hooks[0].command,/codex\.mjs" --claude$/)
  assert.match(read('hooks/codex.json').hooks.PreToolUse[0].hooks[0].command,/codex\.mjs" --codex$/)
  const manifest = read('.codex-plugin/plugin.json')
  assert.equal(manifest.hooks,'./hooks/codex.json')
  // Com plugin.json na raiz, o Codex 0.172 ignora os hooks sem avisar e a trava fica desligada.
  assert.equal(fs.existsSync('plugins/devflow/plugin.json'),false)
  const { args, cwd } = read(manifest.mcpServers).mcpServers.devflow
  // O Codex não expande variáveis aqui: o caminho é relativo à raiz do plugin.
  assert.equal(cwd,'.')
  assert.ok(fs.existsSync(path.join('plugins/devflow',args[0])))
  assert.equal(fs.existsSync('plugins/devflow/.mcp.json'),false)
})
