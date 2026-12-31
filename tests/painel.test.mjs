import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { comPainel } from '../plugins/devflow/skills/devflow-setup/scripts/painel.mjs'

const script = path.resolve('plugins/devflow/skills/devflow-setup/scripts/painel.mjs')
const origem = path.resolve('plugins/devflow/skills/devflow-setup/painel')
const padrao = ()=>({id:'root',type:'row',titlebar:'none',preview:'x.svg',children:[
  {id:'sidebar',type:'column',size:{px:268},children:[]},
  {id:'work',type:'column',children:[{id:'tabs',type:'block',size:{px:46}},{id:'work-body',type:'row',children:[{id:'main',type:'block'}]},{id:'work-bottom',type:'row',size:{px:8},children:[]}]}]})
const falso = `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path'), pasta = path.dirname(__filename), args = process.argv.slice(2)
fs.appendFileSync(path.join(pasta,'chamadas.jsonl'),JSON.stringify(args)+'\\n')
if (args[0] === 'check') {
  if (!fs.existsSync(path.join(args[1],'main.js'))) process.exit(3)
  fs.writeFileSync(path.join(args[1],'jsconfig.json'),'{}')
  if (fs.existsSync(path.join(pasta,'reprova'))) { console.log('foo is not defined'); process.exit(1) }
}
`
function fixture(t,layout=padrao()) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'devflow painel ')), home = path.join(dir,'herdr app')
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  fs.mkdirSync(path.join(home,'layouts'),{recursive:true})
  fs.mkdirSync(path.join(home,'mods'))
  fs.writeFileSync(path.join(home,'layouts/main.json'),JSON.stringify(layout))
  const app = path.join(dir,'herdr-app')
  fs.writeFileSync(app,falso,{mode:0o755})
  return {
    dir,home,app,mod:path.join(home,'mods/devflow-mapa'),layout:path.join(home,'layouts/devflow.json'),
    chamadas:()=>fs.existsSync(path.join(dir,'chamadas.jsonl')) ? fs.readFileSync(path.join(dir,'chamadas.jsonl'),'utf8').trim().split('\n').map(l=>JSON.parse(l)) : [],
    run:(comando,env={})=>{
      const r = spawnSync(process.execPath,[script,comando],{encoding:'utf8',env:{...process.env,HERDR_APP_HOME:home,DEVFLOW_HERDR_APP:app,...env}})
      return {...r,json:r.status === 0 ? JSON.parse(r.stdout) : null}
    }
  }
}

test('comPainel divide a área de trabalho em 4 para 1',()=>{
  const antes = padrao(), novo = comPainel(antes)
  assert.deepEqual(antes,padrao())
  const work = novo.children[1], corpo = work.children[1]
  assert.deepEqual(work.children.map(c=>c.id),['tabs','devflow-corpo','work-bottom'])
  assert.equal(corpo.type,'column')
  assert.deepEqual(corpo.children.map(c=>[c.id,c.size]),[['work-body',{weight:4}],['devflow-painel',{weight:1}]])
  assert.deepEqual(corpo.children[0].children,padrao().children[1].children[1].children)
  const painel = corpo.children[1], blocos = painel.children.filter(c=>c.type === 'block')
  assert.deepEqual([painel.type,painel.min],['row',120])
  assert.deepEqual(painel.children.at(-1).size,{px:0},'alinha com a margem direita dos terminais')
  assert.deepEqual(blocos.map(c=>[c.id,c.size,c.content]),[['devflow-pastas',{weight:1},{mod:'files',props:{bare:true}}],['devflow-mapa',{weight:3},{mod:'devflow-mapa'}]])
  // O Herdr recusa o layout inteiro se um row, column ou stack não tiver children.
  const conferir = no => { if (no.type !== 'block') assert.ok(Array.isArray(no.children),no.id); no.children?.forEach(conferir) }
  conferir(corpo)
  assert.deepEqual(novo.children[0],padrao().children[0])
  assert.equal(novo.titlebar,'none')
})

test('instalar copia o painel e cria o layout, sem trocar o layout em uso',t=>{
  const f = fixture(t), {json,stderr} = f.run('instalar')
  assert.ok(json,stderr)
  assert.deepEqual(json.gravados,[f.mod,f.layout])
  assert.match(json.ativar,/layout\.switch/)
  assert.match(json.ativar,/devflow/)
  assert.deepEqual(fs.readdirSync(f.mod).sort(),fs.readdirSync(origem).sort())
  assert.deepEqual(JSON.parse(fs.readFileSync(f.layout,'utf8')),comPainel(padrao()))
  assert.deepEqual(f.chamadas().map(a=>a[0]),['check'])
  assert.equal(fs.existsSync(path.join(origem,'jsconfig.json')),false)
})

test('instalar de novo atualiza o painel e preserva o layout alterado',t=>{
  const f = fixture(t)
  f.run('instalar')
  fs.writeFileSync(f.layout,'{"meu":1}')
  fs.writeFileSync(path.join(f.mod,'main.js'),'velho')
  const {json} = f.run('instalar')
  assert.deepEqual([json.gravados,json.layout],[[f.mod],'preservado'])
  assert.equal(fs.readFileSync(f.layout,'utf8'),'{"meu":1}')
  assert.equal(fs.readFileSync(path.join(f.mod,'main.js'),'utf8'),fs.readFileSync(path.join(origem,'main.js'),'utf8'))
})

test('layout padrão que mudou é recusado, sem gravar nada',t=>{
  const f = fixture(t,{id:'root',type:'row',children:[]}), r = f.run('instalar')
  assert.equal(r.status,1)
  assert.match(r.stderr,/layout padrão do Herdr mudou/)
  assert.deepEqual([fs.existsSync(f.mod),fs.existsSync(f.layout)],[false,false])
})

test('painel reprovado pelo Herdr não é instalado',t=>{
  const f = fixture(t)
  fs.writeFileSync(path.join(f.dir,'reprova'),'')
  const r = f.run('instalar')
  assert.equal(r.status,1)
  assert.match(r.stderr,/foo is not defined/)
  assert.deepEqual([fs.existsSync(f.mod),fs.existsSync(f.layout)],[false,false])
})

test('verificar mostra o estado sem gravar nada',t=>{
  const f = fixture(t)
  assert.deepEqual(f.run('verificar').json,{pasta:f.home,painel:'ausente',layout:'ausente'})
  assert.deepEqual(fs.readdirSync(path.join(f.home,'mods')),[])
  f.run('instalar')
  assert.deepEqual(f.run('verificar').json,{pasta:f.home,painel:'atual',layout:'presente'})
  fs.writeFileSync(path.join(f.mod,'main.js'),'velho')
  assert.equal(f.run('verificar').json.painel,'desatualizado')
})

test('sem Herdr desktop, diz o que falta',t=>{
  const f = fixture(t)
  for (const env of [{HERDR_APP_HOME:path.join(f.dir,'nada')},{DEVFLOW_HERDR_APP:path.join(f.dir,'nada')}]) {
    const r = f.run('instalar',env)
    assert.equal(r.status,1)
    assert.match(r.stderr,/Herdr desktop/)
  }
  assert.equal(f.run('outro').status,1)
})
