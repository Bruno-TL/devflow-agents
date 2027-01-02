import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { argumentos, escolher, nomear } from '../plugins/devflow/skills/devflow-herdr/scripts/sessao.mjs'

const script = path.resolve('plugins/devflow/skills/devflow-herdr/scripts/sessao.mjs')
// Responde o que o teste gravou em respostas.json; lista = uma resposta por chamada, e a última se repete.
const falso = `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path')
const pasta = path.dirname(__filename), args = process.argv.slice(2)
fs.appendFileSync(path.join(pasta,'chamadas.jsonl'),JSON.stringify(args)+'\\n')
const arquivo = path.join(pasta,'respostas.json'), todas = JSON.parse(fs.readFileSync(arquivo,'utf8'))
if (args[0] === 'wait' && todas.criarNoWait) fs.writeFileSync(todas.criarNoWait,'Objetivo')
let r = todas[args[0]]
if (Array.isArray(r)) {
  r = r.length > 1 ? r.shift() : r[0]
  fs.writeFileSync(arquivo,JSON.stringify(todas))
}
console.log(JSON.stringify(r ?? {}))
process.exit(r?.error ? 1 : 0)
`

// Quase todos os testes tratam de sessões, que só existem para papéis do Codex.
const todosCodex = {enabled:true,sessions:{'plan-reviewer':'codex',builder:'codex',reviewer:'codex','dev-reviewer':'codex'}}
function fixture(t,herdr=todosCodex) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(),'devflow sessão '))
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}))
  const bin = path.join(home,'bin'), cwd = path.join(home,'loja ação'), exec = path.join(home,'docs/sdd/2026-12-30-loja-filtro-implementation')
  for (const dir of [bin,cwd,exec,path.join(home,'system-design')]) fs.mkdirSync(dir,{recursive:true})
  const config = path.join(home,'system-design/devflow.json')
  fs.writeFileSync(config,JSON.stringify({version:1,projects:[],mode:'dev',herdr}))
  fs.writeFileSync(path.join(bin,'hc'),falso,{mode:0o755})
  const git = (...args)=>execFileSync('git',['-C',cwd,'-c','user.name=t','-c','user.email=t@example.com',...args],{encoding:'utf8'})
  git('init','-qb','feat/filtro')
  fs.writeFileSync(path.join(cwd,'a.txt'),'a')
  git('add','.')
  git('commit','-qm','início')
  const {HC_TERMINAL_ID,DEVFLOW_SESSAO,...clean} = process.env
  const base = {...clean,HOME:home,USERPROFILE:home,PATH:bin+path.delimiter+process.env.PATH,HC_TERMINAL_ID:'t3'}
  const f = {
    home,bin,cwd,exec,git,config,
    hc: respostas=>fs.writeFileSync(path.join(bin,'respostas.json'),JSON.stringify({get:{labels:{'herdr.space':'sp1'}},run:{address:'t7'},ls:{terminals:[]},...respostas})),
    chamadas: sub=>{
      const log = path.join(bin,'chamadas.jsonl')
      const all = fs.existsSync(log) ? fs.readFileSync(log,'utf8').trim().split('\n').map(l=>JSON.parse(l)) : []
      return sub ? all.filter(a=>a[0] === sub) : all
    },
    instruir: (n,papel)=>fs.writeFileSync(path.join(exec,n+'-'+papel+'-instrucoes.md'),'Objetivo'),
    estado: ()=>JSON.parse(fs.readFileSync(path.join(exec,'estado.json'),'utf8')),
    runIn: (env,...args)=>spawnSync(process.execPath,[script,...args],{encoding:'utf8',env:{...base,...env}}),
    run: (...args)=>f.runIn({},...args),
    abrir: (papel,...args)=>f.run('abrir',papel,'medium','1','--cwd',cwd,'--exec',exec,...args)
  }
  f.hc({})
  return f
}
const saida = r=>{
  assert.equal(r.status,0,r.stderr)
  return JSON.parse(r.stdout)
}
const recusa = (r,motivo)=>{
  assert.equal(r.status,1,r.stdout)
  assert.match(r.stderr,/^DevFlow: /)
  assert.match(r.stderr,motivo)
}

test('modelo por papel, complexidade e tentativa',()=>{
  assert.deepEqual(escolher({},'planner','codex','medium',1),{tier:'advanced',model:'gpt-6.3-astra'})
  assert.deepEqual(escolher({},'builder','claude','simple',1),{tier:'fast',model:'haiku'})
  assert.deepEqual(escolher({},'builder','claude','simple',4),{tier:'standard',model:'sonnet'})
  // O reviewer faz review, Big O e security na mesma sessão: vale o nível mais alto dos três.
  assert.deepEqual(escolher({},'reviewer','claude','simple',1),{tier:'advanced',model:'opus'})
  // O Code Review Dev é sempre Sonnet, seja qual for a complexidade.
  for (const c of ['simple','medium','complex']) assert.deepEqual(escolher({},'dev-reviewer','claude',c,1),{tier:'standard',model:'sonnet'})
  assert.equal(escolher({models:{claude:{enabled:false}}},'reviewer','claude','simple',1).model,null)
})

test('nome cabe no limite do hc',()=>{
  assert.equal(nomear('/x/2026-12-30-loja-filtro-implementation','builder'),'loja-filtro-builder')
  assert.equal(nomear('/x/2026-12-30-Loja_X-filtro-implementation','builder'),'loja-x-filtro-builder')
  const longo = nomear('/x/2026-12-30-loja-frontend-gerenciamento-pedidos-implementation','plan-reviewer')
  assert.ok(longo.length <= 32 && /^[a-z0-9-]+-plan-reviewer$/.test(longo) && !longo.includes('--'),longo)
})

test('argumentos do hc para abrir o Codex',()=>{
  const base = {papel:'planner',model:'m',cwd:'/p',add:['/q'],nome:'n',espaco:'sp1',aba:'tb1',exec:'/e',prompt:'oi'}
  assert.deepEqual(argumentos(base),['run','--bg','--name','n','--cwd','/p','--label','herdr.space=sp1','--label','herdr.tab=tb1','--label','devflow.exec=/e','--','env','DEVFLOW_SESSAO=planner',
    'codex','--no-daemon','--model','m','-c','model_reasoning_effort=high','--sandbox','workspace-write','--ask-for-approval','on-request','--add-dir','/q','oi'])
  assert.ok(!argumentos({...base,model:null}).includes('--model'))
  assert.ok(argumentos({...base,espaco:undefined}).includes('devflow.exec=/e'))
})

test('sem o arquivo de instruções, mostra o caminho e não abre nada',t=>{
  const f = fixture(t)
  const r = f.abrir('planner')
  recusa(r,/01-planner-instrucoes\.md/)
  assert.ok(r.stderr.includes(f.exec))
  assert.equal(f.chamadas('run').length,0)
  assert.equal(fs.existsSync(path.join(f.exec,'estado.json')),false)
})

test('abre a sessão, monta o prompt e registra o estado',t=>{
  const f = fixture(t)
  f.instruir('01','planner')
  const out = saida(f.abrir('planner'))
  const instrucoes = path.join(f.exec,'01-planner-instrucoes.md'), resultado = path.join(f.exec,'01-planner-resultado.md')
  assert.deepEqual(out,{nome:'loja-filtro-planner',onde:'sessao',endereco:'t7',cliente:'codex',modelo:'gpt-6.3-astra',instrucoes,resultado})
  assert.deepEqual(f.chamadas('get'),[['get','t3']])
  const [args,...resto] = f.chamadas('run')
  assert.equal(resto.length,0)
  assert.equal(args[args.indexOf('--cwd')+1],f.cwd)
  assert.equal(args[args.indexOf('--add-dir')+1],f.exec)
  const prompt = args.at(-1)
  assert.match(prompt.split('\n')[0],/^DevFlow \| modo=dev .*herdr=sessao:planner$/)
  for (const parte of ['Orquestrador: t3',instrucoes,resultado,'STATUS: PRONTO','hc send t3 ']) assert.ok(prompt.includes(parte),parte)
  const {versao,etapa,orquestrador,projetos,sessoes:[s]} = f.estado()
  assert.deepEqual({versao,etapa,orquestrador,projetos},{versao:1,etapa:1,orquestrador:'t3',projetos:[{pasta:f.cwd,branch:'feat/filtro'}]})
  assert.deepEqual([s.n,s.papel,s.nome,s.endereco,s.cliente,s.modelo,s.nivel,s.tentativa,s.pasta,s.aberta],[1,'planner','loja-filtro-planner','t7','codex','gpt-6.3-astra','advanced',1,f.cwd,true])
})

test('a pasta de execução dentro do projeto não é liberada à parte',t=>{
  const f = fixture(t)
  const exec = path.join(f.cwd,'docs/2026-12-30-loja-filtro-implementation')
  fs.mkdirSync(exec,{recursive:true})
  fs.writeFileSync(path.join(exec,'01-builder-instrucoes.md'),'x')
  saida(f.run('abrir','builder','simple','1','--cwd',f.cwd,'--exec',exec,'--stop-caveman'))
  const [args] = f.chamadas('run')
  assert.ok(!args.includes('--add-dir'))
  assert.match(args.at(-1),/Caveman=off/)
})

test('a numeração segue, e nome vivo ou falha do hc não registram sessão',t=>{
  const f = fixture(t)
  f.instruir('01','planner')
  f.instruir('02','builder')
  saida(f.abrir('planner'))
  f.hc({ls:{terminals:[{address:'t9',name:'loja-filtro-builder',state:'live'}]}})
  recusa(f.abrir('builder'),/loja-filtro-builder/)
  assert.equal(f.chamadas('run').length,1)
  f.hc({run:{error:{message:'sem espaço'}}})
  const r = f.abrir('builder')
  recusa(r,/sem espaço/)
  assert.doesNotMatch(r.stderr,/Orquestrador:/)
  assert.equal(f.estado().sessoes.length,1)
  f.hc({})
  assert.match(saida(f.abrir('builder')).instrucoes,/02-builder-instrucoes\.md$/)
  assert.equal(f.estado().sessoes.length,2)
})

test('só o orquestrador abre sessões',t=>{
  const f = fixture(t)
  f.instruir('01','planner')
  const args = ['abrir','planner','medium','1','--cwd',f.cwd,'--exec',f.exec]
  recusa(f.runIn({DEVFLOW_SESSAO:'builder'},...args),/orquestrador/)
  recusa(f.runIn({HC_TERMINAL_ID:''},...args),/Herdr/)
  fs.writeFileSync(f.config,JSON.stringify({version:1,projects:[],mode:'dev'}))
  recusa(f.run(...args),/devflow-mode dev\/herdr/)
  assert.equal(f.chamadas().length,0)
})

test('sessões da mesma feature dividem uma aba, e outra feature usa outra',t=>{
  const f = fixture(t)
  const outra = path.join(f.home,'docs/sdd/2026-12-30-loja-busca-implementation')
  fs.mkdirSync(outra)
  fs.writeFileSync(path.join(outra,'01-planner-instrucoes.md'),'x')
  f.instruir('01','planner')
  f.instruir('02','builder')
  saida(f.abrir('planner'))
  saida(f.abrir('builder'))
  saida(f.run('abrir','planner','medium','1','--cwd',f.cwd,'--exec',outra))
  const [a,b,c] = f.chamadas('run').map(args=>args.find(x=>x.startsWith('herdr.tab=')))
  assert.match(a,/^herdr\.tab=tb[0-9a-f]{32}$/)
  assert.equal(a,b)
  assert.notEqual(a,c)
})

test('sem space no terminal, abre sem rótulo e avisa',t=>{
  const f = fixture(t)
  f.instruir('01','planner')
  f.hc({get:{labels:{}}})
  assert.match(saida(f.abrir('planner')).aviso,/space/)
  assert.ok(!f.chamadas('run')[0].some(a=>a.startsWith('herdr.')))
})

test('--cliente troca o cliente só nesta sessão',t=>{
  const f = fixture(t)
  f.instruir('01','planner')
  const antes = fs.readFileSync(f.config,'utf8')
  const out = saida(f.abrir('planner','--cliente','claude'))
  assert.deepEqual([out.cliente,out.onde],['claude','conversa'])
  assert.equal(fs.readFileSync(f.config,'utf8'),antes)
  recusa(f.abrir('planner','--cliente','opencode'),/cliente/)
})

test('pastas e argumentos inválidos são recusados',t=>{
  const f = fixture(t)
  const errada = path.join(f.home,'qualquer')
  fs.mkdirSync(errada)
  recusa(f.run('abrir','planner','medium','1','--cwd',f.cwd,'--exec',errada),/YYYY-MM-DD/)
  recusa(f.run('abrir','planner','medium','1','--cwd',f.cwd,'--exec',path.join(f.home,'2026-12-30-x-implementation')),/não existe/)
  recusa(f.run('abrir','planner','medium','1','--cwd',path.join(f.home,'nada'),'--exec',f.exec),/não existe/)
  recusa(f.run('abrir','planner','medium','1','--exec',f.exec),/--cwd/)
  recusa(f.run('abrir','chefe','medium','1','--cwd',f.cwd,'--exec',f.exec),/papel/)
  recusa(f.run('abrir','planner','facil','1','--cwd',f.cwd,'--exec',f.exec),/complexity/)
  recusa(f.abrir('planner','--force'),/--force/)
  recusa(f.run('dancar','--exec',f.exec),/comando/)
  assert.equal(f.chamadas('run').length,0)
})

const nome = 'loja-filtro-reviewer', viva = [{address:'t7',name:nome,state:'live'}]
function comSessao(t,papel='reviewer') {
  const f = fixture(t)
  f.instruir('01',papel)
  saida(f.abrir(papel))
  return f
}

test('vigiar confere apenas o resultado da rodada atual',t=>{
  const f = comSessao(t)
  const gravar = arquivo=>fs.writeFileSync(path.join(f.exec,arquivo),'x')
  const vigiar = ()=>saida(f.run('vigiar',nome,'--exec',f.exec)).resultado
  f.hc({get:{status:'blocked',state:'live'}})
  gravar('01-reviewer-resultado.md')
  gravar('02-reviewer-instrucoes-20.md')
  gravar('01-builder-instrucoes-21.md')
  gravar('01-reviewer-resultado-22.md')
  gravar('01-reviewer-instrucoes-23.md.bak')
  assert.equal(vigiar(),true)
  for (const n of [2,10]) {
    gravar(`01-reviewer-instrucoes-${n}.md`)
    assert.equal(vigiar(),false)
    gravar(`01-reviewer-resultado-${n}.md`)
    assert.equal(vigiar(),true)
  }
})

test('vigiar considera instruções criadas durante a espera',t=>{
  const f = comSessao(t)
  fs.writeFileSync(path.join(f.exec,'01-reviewer-resultado.md'),'STATUS: PRONTO')
  f.hc({get:{status:'working',turn:1,state:'live'},wait:{reason:'status',status:'done'},criarNoWait:path.join(f.exec,'01-reviewer-instrucoes-2.md')})
  assert.deepEqual(saida(f.run('vigiar',nome,'--exec',f.exec)),{nome,status:'done',resultado:false})
})

test('retomar indica a rodada atual ao gravar e avisar',t=>{
  const f = comSessao(t)
  f.hc({ls:{terminals:viva}})
  for (const [eu,sufixo] of [['t30',''],['t31','-2'],['t32','-10']]) {
    if (sufixo) fs.writeFileSync(path.join(f.exec,`01-reviewer-instrucoes${sufixo}.md`),'x')
    saida(f.runIn({HC_TERMINAL_ID:eu},'retomar','--exec',f.exec))
    const resultado = path.join(f.exec,`01-reviewer-resultado${sufixo}.md`)
    const [,destino,texto] = f.chamadas('send').at(-1)
    assert.equal(destino,nome)
    assert.ok(texto.includes(`hc send ${eu} "reviewer: <STATUS> ${resultado}"`),texto)
    assert.ok(texto.includes(`grave o resultado em ${resultado}`),texto)
  }
  assert.equal(f.estado().sessoes[0].resultado,path.join(f.exec,'01-reviewer-resultado.md'))
})

test('a vigia só espera depois que a sessão começa',t=>{
  const f = comSessao(t)
  const parada = {status:'idle',turn:0,state:'live'}
  f.hc({get:[parada,parada,{status:{app:'codex',state:'working'},turn:0,state:'live'}],wait:[{ended:false,reason:'timeout',status:'working'},{ended:true,reason:'message',status:'working'},{ended:true,reason:'status',status:'done'}]})
  assert.deepEqual(saida(f.runIn({DEVFLOW_PASSO_MS:'5'},'vigiar',nome,'--exec',f.exec)),{nome,status:'done',resultado:false})
  assert.equal(f.chamadas('get').length,1+3)
  assert.deepEqual(f.chamadas('wait'),Array(3).fill(['wait',nome,'--timeout','3600']))
})

test('a vigia avisa pergunta na abertura, sessão que não começa e sessão que acabou',t=>{
  const f = comSessao(t)
  const vigiar = ()=>saida(f.runIn({DEVFLOW_PASSO_MS:'5',DEVFLOW_ESPERA_MS:'40'},'vigiar',nome,'--exec',f.exec))
  f.hc({get:{status:'blocked',turn:0,state:'live'}})
  assert.equal(vigiar().status,'blocked')
  // hc 0.1.23: em get, o status é um objeto; em ls e wait, um texto.
  f.hc({get:{status:{app:'codex',state:'blocked'},turn:0,state:'live'}})
  assert.equal(vigiar().status,'blocked')
  f.hc({get:{status:'idle',turn:0,state:'live'}})
  assert.equal(vigiar().status,'não iniciou')
  f.hc({get:{status:null,turn:0,state:'finished'}})
  assert.equal(vigiar().status,'encerrada')
  f.hc({get:{error:{kind:'not_found'}}})
  assert.equal(vigiar().status,'encerrada')
  assert.equal(f.chamadas('wait').length,0)
  // No hc real, ended diz que a espera acabou, não a sessão.
  f.hc({get:{status:'working',turn:0,state:'live'},wait:{ended:true,reason:'status',status:'blocked'}})
  assert.equal(vigiar().status,'blocked')
  fs.writeFileSync(path.join(f.exec,'01-reviewer-resultado.md'),'STATUS: PRONTO')
  f.hc({get:{status:'done',turn:1,state:'live'},wait:{ended:true,reason:'exit',status:null}})
  assert.deepEqual(vigiar(),{nome,status:'encerrada',resultado:true})
})

test('conferir aponta qualquer mudança no projeto feita durante a revisão',t=>{
  const f = fixture(t)
  const exec = path.join(f.cwd,'docs/2026-12-30-loja-filtro-implementation')
  fs.mkdirSync(exec,{recursive:true})
  fs.writeFileSync(path.join(exec,'01-reviewer-instrucoes.md'),'x')
  fs.writeFileSync(path.join(f.cwd,'solto.txt'),'1')
  saida(f.run('abrir','reviewer','medium','1','--cwd',f.cwd,'--exec',exec))
  const conferir = (...args)=>saida(f.run('conferir',nome,'--exec',exec,...args)).mudou
  assert.deepEqual(conferir(),[])
  fs.writeFileSync(path.join(exec,'01-reviewer-resultado.md'),'STATUS: PRONTO')
  assert.deepEqual(conferir(),[])
  for (const mudar of [
    ()=>fs.writeFileSync(path.join(f.cwd,'a.txt'),'b'),
    ()=>fs.writeFileSync(path.join(f.cwd,'novo.txt'),'n'),
    ()=>fs.writeFileSync(path.join(f.cwd,'solto.txt'),'12'),
    ()=>{ f.git('add','a.txt'); f.git('commit','-qm','b') }
  ]) {
    mudar()
    assert.deepEqual(conferir(),[f.cwd],String(mudar))
    assert.deepEqual(conferir('--renovar'),[])
    assert.deepEqual(conferir(),[])
  }
})

test('conferir funciona em projeto ainda sem commit e recusa quem não é revisor',t=>{
  const f = fixture(t)
  const novo = path.join(f.home,'novo')
  execFileSync('git',['init','-q',novo])
  f.instruir('01','plan-reviewer')
  f.instruir('02','builder')
  saida(f.run('abrir','plan-reviewer','medium','1','--cwd',novo,'--exec',f.exec))
  assert.deepEqual(saida(f.run('conferir','loja-filtro-plan-reviewer','--exec',f.exec)).mudou,[])
  saida(f.abrir('builder'))
  recusa(f.run('conferir','loja-filtro-builder','--exec',f.exec),/revis/)
})

test('encerrar fecha só sessões desta execução',t=>{
  const f = comSessao(t)
  recusa(f.run('encerrar','outra','--exec',f.exec),/outra/)
  assert.equal(f.chamadas('kill').length,0)
  f.hc({ls:{terminals:viva}})
  assert.deepEqual(saida(f.run('encerrar',nome,'--exec',f.exec)),{encerrada:nome})
  assert.deepEqual([...f.chamadas('kill'),...f.chamadas('rm')],[['kill',nome],['rm',nome]])
  assert.equal(f.estado().sessoes[0].aberta,false)
  recusa(f.run('encerrar',nome,'--exec',f.exec),/aberta/)
})

test('encerrar aceita sessão que já acabou e não toca em outra com o mesmo nome',t=>{
  const f = comSessao(t)
  f.hc({ls:{terminals:[{address:'t20',name:nome,state:'live'}]}})
  assert.deepEqual(saida(f.run('encerrar',nome,'--exec',f.exec)),{encerrada:nome})
  assert.equal(f.chamadas('kill').length+f.chamadas('rm').length,0)
  const g = comSessao(t)
  g.hc({rm:{error:{kind:'not_found'}}})
  assert.deepEqual(saida(g.run('encerrar',nome,'--exec',g.exec)),{encerrada:nome})
})

test('se o hc falhar ao encerrar, a sessão continua registrada como aberta',t=>{
  const f = comSessao(t)
  f.hc({ls:{terminals:viva},kill:{error:{kind:'io'}}})
  recusa(f.run('encerrar',nome,'--exec',f.exec),/kill/)
  assert.equal(f.estado().sessoes[0].aberta,true)
})

test('retomar adota as vivas e lista as que precisam ser reabertas',t=>{
  const f = comSessao(t)
  f.instruir('02','builder')
  f.hc({run:{address:'t8'}})
  saida(f.abrir('builder'))
  saida(f.run('etapa','5','--exec',f.exec))
  f.hc({ls:{terminals:viva}})
  assert.deepEqual(saida(f.runIn({HC_TERMINAL_ID:'t30'},'retomar','--exec',f.exec)),{etapa:5,vivas:[nome],reabrir:['loja-filtro-builder']})
  const [send,...resto] = f.chamadas('send')
  assert.equal(resto.length,0)
  assert.equal(send[1],nome)
  assert.match(send[2],/hc send t30 /)
  const estado = f.estado()
  assert.equal(estado.orquestrador,'t30')
  assert.deepEqual(estado.sessoes.map(s=>s.aberta),[true,false])
  // Mesmo terminal: a filha já tem o endereço certo, e um aviso gastaria um turno dela.
  saida(f.runIn({HC_TERMINAL_ID:'t30'},'retomar','--exec',f.exec))
  assert.equal(f.chamadas('send').length,1)
})

test('retomar continua quando uma sessão viva não pode receber o aviso',t=>{
  const f = comSessao(t)
  f.hc({ls:{terminals:viva},send:{error:{kind:'blocked'}}})
  const out = saida(f.runIn({HC_TERMINAL_ID:'t30'},'retomar','--exec',f.exec))
  assert.deepEqual(out.vivas,[nome])
  assert.match(out.aviso,new RegExp(nome))
})

test('etapa e estado inválidos param sem estragar o arquivo',t=>{
  const f = fixture(t)
  recusa(f.run('retomar','--exec',f.exec),/nenhuma execução nesta pasta/)
  f.instruir('01','planner')
  saida(f.abrir('planner'))
  assert.deepEqual(saida(f.run('etapa','3','--exec',f.exec)),{etapa:3})
  for (const n of ['10','0','x','1.5']) recusa(f.run('etapa',n,'--exec',f.exec),/1 a 9/)
  const arquivo = path.join(f.exec,'estado.json')
  fs.writeFileSync(arquivo,'{quebrado')
  recusa(f.run('retomar','--exec',f.exec),/estado\.json/)
  recusa(f.abrir('planner'),/estado\.json/)
  assert.equal(fs.readFileSync(arquivo,'utf8'),'{quebrado')
})

test('verificar lista o que falta, também fora do Herdr',t=>{
  const f = fixture(t)
  const falso = (nome,ajuda)=>fs.writeFileSync(path.join(f.bin,nome),`#!${process.execPath}\nconsole.log(${JSON.stringify(ajuda)})`,{mode:0o755})
  const verificar = ()=>saida(f.runIn({HC_TERMINAL_ID:'',PATH:f.bin},'verificar'))
  let out = verificar()
  assert.deepEqual(out.pronto,['hc'])
  assert.match(out.falta.join('\n'),/^codex/m)
  assert.match(out.falta.join('\n'),/plugin DevFlow no Codex/)
  assert.match(out.aviso,/login/)
  falso('codex','--sandbox')
  assert.match(verificar().falta.join('\n'),/^codex/m)
  falso('codex','--no-daemon')
  fs.mkdirSync(path.join(f.home,'.codex'))
  fs.writeFileSync(path.join(f.home,'.codex/config.toml'),'[plugins."devflow@devflow-agents"]\nenabled = true\n')
  out = verificar()
  assert.deepEqual([out.pronto.length,out.falta],[3,[]])
})

test('abrir, etapa e retomar marcam a execução no orquestrador, e a falha não impede nada',t=>{
  const f = fixture(t), marca = ['label','t3','devflow.exec='+f.exec]
  f.instruir('01','builder')
  f.instruir('02','reviewer')
  saida(f.abrir('builder'))
  assert.deepEqual(f.chamadas('label'),[marca])
  saida(f.run('etapa','3','--exec',f.exec))
  saida(f.run('retomar','--exec',f.exec))
  assert.deepEqual(f.chamadas('label'),[marca,marca,marca])
  f.hc({label:{error:{kind:'internal'}}})
  assert.equal(saida(f.abrir('reviewer')).nome,'loja-filtro-reviewer')
})

test('encerrar guarda quantos subagentes a sessão usou',t=>{
  const f = comSessao(t)
  f.hc({ls:{terminals:viva},get:{labels:{'devflow.sub.a':'{}','devflow.sub.b':'{}','herdr.space':'sp1'}}})
  saida(f.run('encerrar',nome,'--exec',f.exec))
  assert.equal(f.estado().sessoes[0].subagentes,2)
  const ordem = f.chamadas().map(a=>a[0])
  assert.ok(ordem.lastIndexOf('get') < ordem.indexOf('kill'))
  const g = comSessao(t)
  g.hc({ls:{terminals:viva},get:{error:{kind:'not_found'}}})
  saida(g.run('encerrar',nome,'--exec',g.exec))
  assert.equal(g.estado().sessoes[0].subagentes,0)
})

test('concluir tira a feature do mapa, sem tocar em outra',t=>{
  // O hc ls não devolve rótulos: quem filtra é o próprio Herdr, com --label.
  const f = comSessao(t)
  f.hc({ls:{terminals:[{address:'t3',name:'orq',state:'live'},viva[0]]}})
  const antes = f.chamadas('label').length
  assert.deepEqual(saida(f.run('concluir','--exec',f.exec)),{concluida:f.exec,terminais:2})
  assert.deepEqual(f.chamadas('label').slice(antes),[['label','t3','devflow.exec='],['label',viva[0].address,'devflow.exec=']])
  assert.deepEqual(f.chamadas('ls').at(-1),['ls','--label','devflow.exec='+f.exec])
  assert.equal(f.chamadas('kill').length,0)
})

test('papel do Claude vira subagente: registra e devolve o prompt, sem abrir terminal',t=>{
  const f = fixture(t,{enabled:true})
  recusa(f.abrir('reviewer'),/01-reviewer-instrucoes\.md/)
  f.instruir('01','reviewer')
  const out = saida(f.abrir('reviewer','--add',f.home,'--stop-caveman'))
  const instrucoes = path.join(f.exec,'01-reviewer-instrucoes.md'), resultado = path.join(f.exec,'01-reviewer-resultado.md')
  const {prompt,...resto} = out
  assert.deepEqual(resto,{nome,onde:'subagente',cliente:'claude',modelo:'opus',instrucoes,resultado})
  assert.match(prompt.split('\n')[0],/^DevFlow \| modo=dev \| Caveman=off .*herdr=sessao:reviewer$/)
  for (const parte of [instrucoes,resultado,f.cwd,f.home,'STATUS: PRONTO','DEVFLOW_SESSAO=reviewer']) assert.ok(prompt.includes(parte),parte)
  assert.doesNotMatch(prompt,/hc send/)
  assert.equal(f.chamadas('run').length,0)
  assert.deepEqual(f.chamadas('label'),[['label','t3','devflow.exec='+f.exec]])
  const [s] = f.estado().sessoes
  assert.deepEqual([s.papel,s.endereco,s.cliente,s.modelo,s.aberta],['reviewer',null,'claude','opus',true])
})

test('planner e dev-reviewer do Claude ficam na conversa do orquestrador, sem instruções',t=>{
  const f = fixture(t,{enabled:true,sessions:{planner:'claude'}})
  for (const papel of ['planner','dev-reviewer'])
    assert.deepEqual(saida(f.abrir(papel)),{nome:'loja-filtro-'+papel,onde:'conversa',cliente:'claude',modelo:null})
  assert.equal(f.chamadas('run').length,0)
  assert.deepEqual(f.estado().sessoes.map(s=>[s.papel,s.endereco,s.modelo]),[['planner',null,null],['dev-reviewer',null,null]])
})

test('conferir, vigiar e encerrar com subagente não mexem em terminais',t=>{
  const f = fixture(t,{enabled:true})
  f.instruir('01','reviewer')
  f.instruir('02','reviewer')
  saida(f.abrir('reviewer'))
  recusa(f.abrir('reviewer'),/Encerre/)
  recusa(f.abrir('reviewer','--cliente','codex'),/Encerre/)
  const conferir = ()=>saida(f.run('conferir',nome,'--exec',f.exec)).mudou
  assert.deepEqual(conferir(),[])
  fs.writeFileSync(path.join(f.cwd,'a.txt'),'b')
  assert.deepEqual(conferir(),[f.cwd])
  recusa(f.run('vigiar',nome,'--exec',f.exec),/subagente/)
  // Um terminal alheio com o mesmo nome não pode ser fechado.
  f.hc({ls:{terminals:viva}})
  assert.deepEqual(saida(f.run('encerrar',nome,'--exec',f.exec)),{encerrada:nome})
  assert.equal(f.chamadas('kill').length+f.chamadas('rm').length,0)
  assert.equal(f.estado().sessoes[0].aberta,false)
  f.hc({})
  assert.match(saida(f.abrir('reviewer')).instrucoes,/02-reviewer/)
})

test('retomar lista para reabrir o subagente que estava em andamento',t=>{
  const f = fixture(t,{enabled:true})
  f.instruir('01','builder')
  saida(f.abrir('builder'))
  assert.deepEqual(saida(f.runIn({HC_TERMINAL_ID:'t30'},'retomar','--exec',f.exec)),{etapa:1,vivas:[],reabrir:['loja-filtro-builder']})
  assert.equal(f.chamadas('send').length,0)
})
