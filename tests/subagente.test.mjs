import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const script = path.resolve('plugins/devflow/guards/subagente.mjs')
const falso = `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path')
const pasta = path.dirname(__filename), args = process.argv.slice(2)
fs.appendFileSync(path.join(pasta,'chamadas.jsonl'),JSON.stringify(args)+'\\n')
if (fs.existsSync(path.join(pasta,'quebrado'))) { console.error('quebrou'); process.exit(1) }
console.log(args[0] === 'get' ? fs.readFileSync(path.join(pasta,'get.json'),'utf8') : '{}')
`
function fixture(t,rotulos={}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'devflow sub '))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  fs.writeFileSync(path.join(dir,'hc'),falso,{mode:0o755})
  fs.writeFileSync(path.join(dir,'get.json'),JSON.stringify({labels:rotulos}))
  const {HC_TERMINAL_ID,DEVFLOW_SESSAO,...limpo} = process.env
  const f = {
    dir,
    meta: dados=>{
      fs.mkdirSync(path.join(dir,'s1/subagents'),{recursive:true})
      fs.writeFileSync(path.join(dir,'s1/subagents/agent-a1.meta.json'),JSON.stringify(dados))
    },
    chamadas: ()=>fs.existsSync(path.join(dir,'chamadas.jsonl')) ? fs.readFileSync(path.join(dir,'chamadas.jsonl'),'utf8').trim().split('\n').map(l=>JSON.parse(l)) : [],
    avisar: (evento,extra={},env={HC_TERMINAL_ID:'t7'})=>{
      const entrada = typeof evento === 'string' ? {hook_event_name:evento,agent_id:'a1',agent_type:'Explore',transcript_path:path.join(dir,'s1.jsonl'),...extra} : evento
      const r = spawnSync(process.execPath,[script],{encoding:'utf8',input:entrada === null ? 'não é json' : JSON.stringify(entrada),
        env:{...limpo,PATH:dir+path.delimiter+process.env.PATH,...env}})
      assert.deepEqual([r.status,r.stdout,r.stderr],[0,'',''])
    },
    rotulo: ()=>{
      const chamada = f.chamadas().findLast(a=>a[0] === 'label')
      if (!chamada) return
      assert.deepEqual(chamada.slice(0,2),['label','t7'])
      const [,chave,valor] = /^([^=]+)=(.*)$/s.exec(chamada[2])
      return {chave,...JSON.parse(valor)}
    }
  }
  return f
}
const chave = 'devflow.sub.a1'

test('início grava o subagente como trabalhando',t=>{
  const f = fixture(t), antes = Date.now()
  f.avisar('SubagentStart')
  const {i,...resto} = f.rotulo()
  assert.deepEqual(resto,{chave,t:'Explore',e:'working'})
  assert.ok(i >= antes-50 && i <= Date.now())
})

test('fim preserva o início e guarda modelo e descrição',t=>{
  const f = fixture(t,{[chave]:JSON.stringify({t:'Explore',e:'working',i:1000})})
  f.meta({description:'Contar testes',model:'claude-haiku-5-5'})
  f.avisar('SubagentStop',{model:'claude-haiku-5-5'})
  const {f:fim,...resto} = f.rotulo()
  assert.deepEqual(resto,{chave,t:'Explore',e:'done',i:1000,m:'claude-haiku-5-5',d:'Contar testes'})
  assert.ok(Math.abs(fim-Date.now()) < 5000)
})

test('sem meta.json, segue sem descrição',t=>{
  const f = fixture(t)
  f.avisar('SubagentStop')
  assert.equal('d' in f.rotulo(),false)
})

test('descrição longa é cortada e perde quebra de linha',t=>{
  const f = fixture(t)
  f.meta({description:'linha um\n'+'x'.repeat(200)})
  f.avisar('SubagentStart')
  assert.equal(f.rotulo().d.length,80)
  assert.match(f.rotulo().d,/^linha um x+$/)
})

test('no início, espera um pouco pela descrição, que chega logo depois do aviso',t=>{
  const f = fixture(t), pasta = path.join(f.dir,'s1/subagents')
  const depois = spawn(process.execPath,['-e',`setTimeout(()=>{fs.mkdirSync(${JSON.stringify(pasta)},{recursive:true});fs.writeFileSync(${JSON.stringify(pasta+'/agent-a1.meta.json')},'{"description":"Contar"}')},150)`])
  t.after(()=>depois.kill())
  f.avisar('SubagentStart')
  assert.equal(f.rotulo().d,'Contar')
})

test('agente interno do cliente, sem tipo, não entra no mapa',t=>{
  const f = fixture(t)
  f.avisar('SubagentStop',{agent_type:''})
  assert.deepEqual(f.chamadas(),[])
})

test('nunca leva a resposta do agente',t=>{
  const f = fixture(t)
  f.avisar('SubagentStop',{last_assistant_message:'segredo'})
  assert.doesNotMatch(JSON.stringify(f.chamadas()),/segredo/)
})

test('início atrasado não reabre um subagente que já terminou, mas retomar reabre',t=>{
  const f = fixture(t,{[chave]:JSON.stringify({t:'Explore',e:'done',i:1000,f:Date.now()+60_000})})
  f.avisar('SubagentStart')
  assert.equal(f.rotulo(),undefined)
  const g = fixture(t,{[chave]:JSON.stringify({t:'Explore',e:'done',i:1000,f:2000})})
  g.avisar('SubagentStart')
  assert.equal(g.rotulo().e,'working')
})

test('id estranho não sai da pasta nem quebra o rótulo',t=>{
  const f = fixture(t)
  f.avisar('SubagentStart',{agent_id:'../../a=1 b'})
  assert.equal(f.rotulo().chave,'devflow.sub.a1b')
})

test('fora do Herdr, sem id ou em outro evento não chama o hc',t=>{
  const f = fixture(t)
  f.avisar('SubagentStart',{},{})
  f.avisar('SubagentStart',{agent_id:undefined})
  f.avisar('Stop')
  assert.deepEqual(f.chamadas(),[])
})

test('entrada inválida ou hc com erro não atrapalha',t=>{
  const f = fixture(t)
  f.avisar(null)
  fs.writeFileSync(path.join(f.dir,'quebrado'),'')
  f.avisar('SubagentStart')
  f.avisar('SubagentStop')
})

test('os dois clientes registram os avisos em segundo plano',()=>{
  for (const arquivo of ['hooks','codex']) {
    const {hooks} = JSON.parse(fs.readFileSync(`plugins/devflow/hooks/${arquivo}.json`,'utf8'))
    assert.match(hooks.PreToolUse[0].hooks[0].command,/guards\/codex\.mjs/)
    for (const evento of ['SubagentStart','SubagentStop'])
      assert.deepEqual(hooks[evento],[{hooks:[{type:'command',command:'node "${CLAUDE_PLUGIN_ROOT}/guards/subagente.mjs"',async:true}]}],arquivo+' '+evento)
  }
})
