import test from 'node:test'
import assert from 'node:assert/strict'
import {route,mergeModels,openCodeAgents} from '../plugins/devflow/skills/devflow/scripts/models.mjs'
const config={version:1,projects:[{name:'shop',path:'/shop'}],mode:'dev',custom:{x:1}}
const prefs={codex:{fast:'fast-v1',standard:'std-v1',advanced:'max-v1'},opencode:{advanced:'local/large'}}
const cfg=mergeModels(config,prefs)

test('setup preserva projetos, extensões, outras plataformas e níveis anteriores',()=>{
  const next=mergeModels(cfg,{codex:{fast:'fast-v2',tasks:{docs:'advanced'}}})
  assert.deepEqual(next.projects,config.projects)
  assert.deepEqual(next.custom,config.custom)
  assert.equal(next.models.opencode.advanced,'local/large')
  assert.equal(route(next,'codex','docs').model,'max-v1')
  assert.equal(route(cfg,'codex','docs').model,'fast-v1')
  assert.equal(config.models,undefined)
})
test('complexidade e reexecução em cada cliente',()=>{
  assert.equal(route(cfg,'codex','build','simple').model,'fast-v1')
  assert.equal(route(cfg,'codex','build','medium').model,'std-v1')
  assert.equal(route(cfg,'codex','build','complex').model,'max-v1')
  assert.equal(route(cfg,'codex','build','simple',4).model,'std-v1')
  assert.equal(route(cfg,'claude','plan-review').model,'opus')
  assert.equal(route(cfg,'claude','docs').model,'haiku')
  assert.equal(route(cfg,'claude','tdd').model,'sonnet')
})
test('OpenCode resolve o mesmo agente e restringe o revisor',()=>{
  const selected=route(cfg,'opencode','plan-review')
  const agent=openCodeAgents(cfg)[selected.agent]
  assert.equal(agent.model,'local/large')
  assert.equal(agent.permission.edit,'deny')
  assert.equal(agent.permission.task,'deny')
  assert.equal(agent.mode,'subagent')
})
test('herança, desativação e rejeição de entradas inválidas',()=>{
  assert.equal(route(config,'opencode','docs').model,null)
  assert.equal(route(mergeModels(cfg,{codex:{enabled:false}}),'codex','build').model,null)
  for(const patch of [{other:{}},{codex:{fast:'a b'}},{opencode:{advanced:'bad'}},{claude:{fast:'bad'}},{claude:{tasks:{build:'x'}}}])
    assert.throws(()=>mergeModels(cfg,patch))
  assert.throws(()=>route(cfg,'codex','bogus'))
  assert.throws(()=>route(cfg,'codex','build','unknown'))
})
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawnSync} from 'node:child_process'

test('preview não grava, mantém campos e não cria tasks vazio',t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'devflow models '))
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}))
  const file=path.join(home,'system-design/devflow.json')
  fs.mkdirSync(path.dirname(file))
  const raw=JSON.stringify({...config,models:prefs})
  fs.writeFileSync(file,raw)
  const run=(args,input)=>spawnSync(process.execPath,['plugins/devflow/skills/devflow/scripts/models.mjs',...args],{
    input,encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home}
  })
  const next=run(['preview'],'{"codex":{"fast":"custom"}}')
  assert.equal(next.status,0,next.stderr)
  assert.deepEqual(JSON.parse(next.stdout),{...prefs,codex:{...prefs.codex,fast:'custom'}})
  assert.equal(run(['preview'],'{"codex":{"fast":"bad id"}}').status,1)
  assert.equal(fs.readFileSync(file,'utf8'),raw)
  assert.equal(JSON.parse(run(['codex','build','simple']).stdout).model,'fast-v1')
  fs.writeFileSync(file,'{')
  assert.equal(run(['codex','plan-review']).status,1)
})

test('todas as skills orientam a delegação e o plano exige revisão anterior ao build',()=>{
  const base='plugins/devflow/skills'
  for(const name of fs.readdirSync(base)){
    const dir=path.join(base,name)
    const text=fs.readFileSync(path.join(dir,'SKILL.md'),'utf8')
    const link=text.match(/\[Seleção de modelos\]\(([^)]+)\)/)
    assert.ok(fs.existsSync(path.join(dir,link[1])))
    if(name==='devflow') {
      assert.match(text,/plan-review/)
      assert.match(text,/novo revisor/)
      assert.match(text,/revisão PENDENTE/)
      assert.match(text,/Aguarde aprovação humana/)
    }
  }
})

test('Codex usa Terra por padrão nas tarefas rápidas e respeita o setup',()=>{
  assert.equal(route(config,'codex','build','simple').model,'gpt-6.1-terra')
  assert.equal(route(config,'codex','docs').model,'gpt-6.1-terra')
  assert.equal(route(cfg,'codex','build','simple').model,'fast-v1')
})

test('status usa o nível rápido e só libera a leitura dos docs fora do projeto',()=>{
  assert.equal(route(config,'claude','status').model,'haiku')
  assert.equal(route(config,'codex','status').model,'gpt-6.1-terra')
  const agent=openCodeAgents(config,true)['devflow-status']
  const rule=action=>agent.permissions.filter(p=>p.action===action).at(-1)
  assert.equal(rule('read').effect,'allow')
  assert.equal(rule('edit').effect,'deny')
  assert.equal(rule('shell').effect,'deny')
  assert.deepEqual(rule('external_directory'),{action:'external_directory',resource:'~/docs/superpowers/*',effect:'allow'})
  assert.ok(agent.permissions.findIndex(p=>p.action==='*') < agent.permissions.findIndex(p=>p.action==='external_directory'))
  assert.deepEqual(openCodeAgents(config)['devflow-status'].permission.external_directory,{'~/docs/superpowers/*':'allow'})
  assert.equal(openCodeAgents(config,true)['devflow-review'].permissions.some(p=>p.action==='external_directory'),false)
})

test('devflow-status é somente leitura e não presume o que não tem evidência',()=>{
  const text=fs.readFileSync('plugins/devflow/skills/devflow-status/SKILL.md','utf8')
  assert.match(text,/próximos passos/)
  for(const rule of [/somente leitura/i,/sem registro/,/não há plano/,/não é repositório git/,/outra branch/,/outro repositório/,/outro projeto/,/--not HEAD/,/Só citar o caminho não basta/,/Commit posterior ao registro/])
    assert.match(text,rule)
})

test('o formato da resposta não força "não feito" nem inventa próximo passo',()=>{
  const text=fs.readFileSync('plugins/devflow/skills/devflow-status/SKILL.md','utf8')
  const format=text.match(/```text\n([\s\S]*?)```/)[1]
  assert.match(format,/^Plano: .*não há plano/m)
  assert.match(format,/^Sem registro: /m)
  assert.match(format,/^Falta: .*\[commit: <hash> <assunto>\].*\[commit: nenhum na saída recebida\]/m)
  assert.match(format,/^Próximo passo: .*não há plano/m)
  assert.match(fs.readFileSync('agents/devflow.md','utf8'),/^Exceção:.*devflow-status/m)
})
