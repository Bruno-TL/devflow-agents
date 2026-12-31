import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const base = 'plugins/devflow/skills'
const script = path.resolve(base,'devflow/scripts/profile.mjs')
function fixture(t){
  const home = fs.mkdtempSync(path.join(os.tmpdir(),'devflow profile '))
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}))
  const file = path.join(home,'system-design/devflow.json')
  fs.mkdirSync(path.dirname(file))
  const {HC_TERMINAL_ID,DEVFLOW_SESSAO,...clean} = process.env
  const runIn = (env,...args)=>spawnSync(process.execPath,[script,...args],{
    encoding:'utf8',env:{...clean,HOME:home,USERPROFILE:home,...env}
  })
  return {
    set: (mode,herdr)=>fs.writeFileSync(file,JSON.stringify({version:1,projects:[],mode,herdr})),
    run: (...args)=>runIn({},...args),
    runIn
  }
}

test('cada skill resolve o gerador e orienta o repasse integral',()=>{
  for(const dir of fs.readdirSync(base)){
    const text=fs.readFileSync(path.join(base,dir,'SKILL.md'),'utf8')
    const [,rel,mode]=text.match(/node "<base>\/(.+?\.mjs)" (auto|po|qa)/)
    assert.equal(path.resolve(base,dir,rel),script)
    assert.equal(mode,({'devflow-po':'po','devflow-qa':'qa'})[dir]??'auto')
    assert.match(text,/saída integral/)
  }
})

test('sem config, transições e divergência de modo',t=>{
  const {run,set}=fixture(t)
  assert.match(run('auto').stdout,/modo=dev .* Caveman=on .* Ponytail=full/)
  for(const mode of ['po','qa','dev']){
    set(mode)
    const result=run('auto')
    assert.equal(result.status,0)
    assert.match(result.stdout,mode==='dev'?/Caveman=on .* Ponytail=full/:/Caveman=off .* Ponytail=off/)
    assert.equal(result.stdout,run(mode).stdout)
    if(mode!=='dev') assert.doesNotMatch(result.stdout,/Carregue /)
    assert.equal(run(mode==='po'?'qa':'po').status,1)
  }
  set('invalid')
  assert.equal(run('auto').status,1)
})

test('paradas independentes e combinadas',t=>{
  const {run}=fixture(t)
  assert.match(run('dev','--stop-caveman').stdout,/Caveman=off .* Ponytail=full/)
  assert.match(run('dev','--stop-ponytail').stdout,/Caveman=on .* Ponytail=off/)
  assert.match(run('dev','--stop-caveman','--stop-ponytail').stdout,/Caveman=off .* Ponytail=off/)
})

test('em Dev, a primeira linha diz o papel da sessão no Herdr',t=>{
  const {set,run,runIn}=fixture(t)
  const first=result=>result.stdout.split('\n')[0]
  assert.match(first(run('auto')),/ \| herdr=off$/)
  set('dev',{enabled:true})
  const boss=runIn({HC_TERMINAL_ID:'t3'},'auto')
  assert.match(first(boss),/ \| herdr=orquestrador$/)
  assert.match(boss.stdout,/devflow-herdr/)
  const child=runIn({HC_TERMINAL_ID:'t9',DEVFLOW_SESSAO:'builder'},'auto')
  assert.match(first(child),/ \| herdr=sessao:builder$/)
  assert.match(child.stdout,/Sessão builder do Herdr.*Não abra outras sessões/)
  assert.doesNotMatch(child.stdout,/devflow-herdr/)
  assert.equal(runIn({DEVFLOW_SESSAO:'chefe'},'auto').status,1)
})

test('bloco herdr inválido para o modo Dev e não atrapalha PO e QA',t=>{
  const {set,run,runIn}=fixture(t)
  for(const mode of ['dev','po','qa']){
    set(mode,{enabled:'sim'})
    const result=runIn({HC_TERMINAL_ID:'t3'},'auto')
    assert.equal(result.status,mode==='dev'?1:0)
    if(mode==='dev') assert.match(result.stderr,/herdr/)
    else assert.doesNotMatch(result.stdout,/herdr=/)
  }
  assert.equal(run('auto').status,0)
})
