import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { dispor, escolherExec, montar, montarSessoes } from '../plugins/devflow/skills/devflow-setup/painel/modelo.js'

const AGORA = 10_000_000_000, MIN = 60_000, exec = '/docs/2026-12-31-loja-filtro-implementation'
const term = (address,name,extra={})=>({address,name,state:'live',status:'idle',parent:null,labels:{},program:{agent:true,name:'Claude Code',icon:'icons/claude.svg'},created_ms:1,...extra})
const orq = extra=>term('t1','orq',{labels:{'devflow.exec':exec,'herdr.space':'sp1','herdr.tab':'tb1'},...extra})
const papeis = ['planner','plan-reviewer','builder','reviewer','dev-reviewer']
const sessao = (papel,extra={})=>({n:papeis.indexOf(papel)+1,papel,nome:'loja-'+papel,endereco:'e-'+papel,cliente:papel === 'planner' ? 'codex' : 'claude',modelo:papel === 'planner' ? 'gpt-6.3-astra' : 'opus',aberta:true,...extra})
const viva = (papel,extra)=>term('e-'+papel,'loja-'+papel,extra)
const estado = (etapa,...sessoes)=>({versao:1,etapa,orquestrador:'t1',projetos:[],sessoes})
const no = (g,id)=>g.nos.find(n=>n.id === id)
const sub = (e,i,extra={})=>JSON.stringify({t:'Explore',e,i,...extra})

test('feature nova mostra os oito nós, com a tarefa pronta e o planner trabalhando',()=>{
  const g = montar(estado(1,sessao('planner')),[orq(),viva('planner',{status:'working',desde:AGORA-20_000})],AGORA,exec)
  assert.equal(g.titulo,'Estágio 1/9 · Brainstorm')
  assert.deepEqual(g.nos.map(n=>[n.id,n.situacao]),[['tarefa','pronto'],['planner','trabalhando'],['plan-reviewer','futuro'],['builder','futuro'],['reviewer','futuro'],['corrigir','futuro'],['dev-reviewer','futuro'],['finalizar','futuro']])
  assert.equal(no(g,'planner').detalhe,'gpt-6.3-astra · 20 s')
  assert.equal(no(g,'planner').icone,'icons/codex.svg')
  assert.deepEqual([no(g,'tarefa').detalhe,no(g,'tarefa').terminal],['loja-filtro','t1'])
})

test('as ligações formam a linha principal, os dois ramos e a volta',()=>{
  assert.deepEqual(montar(estado(1),[orq()],AGORA).ligas,[['tarefa','planner','normal'],['planner','plan-reviewer','normal'],['plan-reviewer','builder','normal'],['builder','reviewer','normal'],
    ['reviewer','corrigir','normal'],['corrigir','reviewer','volta'],['reviewer','dev-reviewer','normal'],['dev-reviewer','finalizar','normal']])
})

test('a situação vem da sessão viva e da etapa',()=>{
  const em = (etapa,papel,status)=>no(montar(estado(etapa,sessao(papel)),[orq(),viva(papel,{status})],AGORA),papel).situacao
  assert.equal(em(5,'reviewer','working'),'trabalhando')
  assert.equal(em(5,'reviewer','blocked'),'permissao')
  assert.equal(em(5,'reviewer','error'),'erro')
  assert.equal(em(1,'planner','idle'),'parada')
  assert.equal(em(3,'planner','done'),'pronto')
  assert.equal(em(4,'builder','idle'),'parada')
  assert.equal(em(5,'builder','idle'),'pronto')
  assert.deepEqual([5,6,7,8,9].map(e=>em(e,'reviewer','idle')),['parada','parada','pronto','parada','pronto'])
  assert.deepEqual([7,8].map(e=>em(e,'dev-reviewer','idle')),['parada','pronto'])
})

test('papel sem terminal acompanha o orquestrador, e o clique leva a ele',()=>{
  const local = (papel,extra)=>sessao(papel,{endereco:null,...extra})
  const em = (etapa,papel,o,extra)=>no(montar(estado(etapa,local(papel,extra)),[orq(o)],AGORA),papel)
  assert.deepEqual([em(5,'reviewer',{status:'working'}).situacao,em(5,'reviewer',{status:'working'}).terminal],['trabalhando','t1'])
  assert.equal(em(6,'reviewer',{status:'working'}).detalhe,'Big O')
  assert.equal(em(5,'reviewer',{status:'blocked'}).situacao,'permissao')
  assert.equal(em(7,'dev-reviewer',{status:'idle'}).situacao,'parada')
  assert.equal(em(5,'builder',{status:'idle'}).situacao,'pronto')
  assert.equal(em(3,'builder',{status:'working'},{aberta:false}).situacao,'pronto')
  assert.equal(no(montar(estado(5,local('reviewer')),[],AGORA),'reviewer').situacao,'erro','sem orquestrador, parou antes da hora')
  // Subagente em segundo plano: o orquestrador está parado, mas há trabalho. Ele aparece uma vez só, na tarefa.
  const labels = {...orq().labels,'devflow.sub.a':sub('working',AGORA-MIN)}
  const g = montar(estado(5,local('reviewer')),[orq({labels})],AGORA)
  assert.deepEqual([no(g,'reviewer').situacao,no(g,'reviewer').subs.length,no(g,'tarefa').subs.length],['trabalhando',0,1])
})

test('builder subagente aberto depois do build acende o Corrigir, com o reviewer parado',()=>{
  const local = (papel,extra)=>sessao(papel,{endereco:null,...extra})
  const g = montar(estado(5,local('reviewer'),local('builder',{n:5})),[orq({status:'working'})],AGORA)
  assert.deepEqual(['corrigir','reviewer','builder'].map(id=>no(g,id).situacao),['trabalhando','parada','pronto'])
  assert.deepEqual([no(g,'corrigir').terminal,no(g,'corrigir').subs],['t1',[]])
})

test('vale a última sessão do papel, conferida por nome e endereço',()=>{
  const antiga = sessao('plan-reviewer',{n:2,endereco:'x',aberta:false}), nova = sessao('plan-reviewer',{n:3})
  const g = montar(estado(2,antiga,nova),[orq(),viva('plan-reviewer',{status:'working'})],AGORA)
  assert.equal(no(g,'plan-reviewer').situacao,'trabalhando')
  const outro = montar(estado(2,nova),[orq(),term('e-plan-reviewer','outra coisa',{status:'working'})],AGORA)
  assert.deepEqual([no(outro,'plan-reviewer').situacao,no(outro,'plan-reviewer').terminal],['erro',null])
})

test('sessão que fechou antes da hora aparece como erro, não como pronta',()=>{
  const em = (etapa,extra,...vivas)=>no(montar(estado(etapa,sessao('planner',extra)),[orq(),...vivas],AGORA),'planner').situacao
  assert.equal(em(1,{}),'erro')
  assert.equal(em(1,{},viva('planner',{state:'finished'})),'erro')
  assert.equal(em(3,{}),'pronto')
  assert.equal(em(1,{aberta:false}),'pronto')
})

test('a tarefa leva o nome da feature mostrada, não da atual do orquestrador',()=>{
  const outra = orq({labels:{'devflow.exec':'/docs/2026-12-31-loja-outra-implementation'}})
  assert.equal(no(montar(estado(3),[outra],AGORA,exec),'tarefa').detalhe,'loja-filtro')
  assert.equal(no(montar(estado(3),[],AGORA,exec),'tarefa').detalhe,'loja-filtro')
})

test('do estágio 5 ao 8, builder trabalhando acende o Corrigir',()=>{
  for (const etapa of [5,6,7,8]) {
    const g = montar(estado(etapa,sessao('builder'),sessao('reviewer')),[orq(),viva('builder',{status:'working'}),viva('reviewer')],AGORA)
    assert.deepEqual([no(g,'corrigir').situacao,no(g,'corrigir').terminal,no(g,'builder').situacao],['trabalhando','e-builder','pronto'])
  }
  const g = montar(estado(5,sessao('builder'),sessao('reviewer')),[orq(),viva('builder',{status:'blocked'})],AGORA)
  assert.equal(no(g,'corrigir').situacao,'permissao')
  const depois = montar(estado(6,sessao('builder',{aberta:false}),sessao('reviewer'),sessao('builder',{n:5,aberta:false})),[orq()],AGORA)
  assert.equal(no(depois,'corrigir').situacao,'pronto')
  assert.equal(no(montar(estado(6,sessao('builder'),sessao('reviewer')),[orq()],AGORA),'corrigir').situacao,'futuro')
})

test('o detalhe mostra modelo, etapa do reviewer e tempo',()=>{
  const em = (etapa,ms)=>no(montar(estado(etapa,sessao('reviewer')),[orq(),viva('reviewer',{status:'working',desde:AGORA-ms})],AGORA),'reviewer').detalhe
  assert.equal(em(5,2*MIN),'opus · 2 min')
  assert.equal(em(6,65*MIN),'Big O · 1 h 5 min')
  assert.equal(em(8,1000),'Security · 1 s')
  const semTempo = montar(estado(5,sessao('reviewer',{modelo:null})),[orq(),viva('reviewer',{status:'working',desde:null})],AGORA)
  assert.equal(no(semTempo,'reviewer').detalhe,'claude')
})

test('o orquestrador responde pela tarefa e, no fim, por Finalizar',()=>{
  assert.equal(no(montar(estado(3),[orq({status:'blocked'})],AGORA),'tarefa').situacao,'permissao')
  const fim = montar(estado(9),[orq({status:'idle'})],AGORA)
  assert.deepEqual([no(fim,'finalizar').situacao,no(fim,'finalizar').terminal,no(fim,'tarefa').situacao],['parada','t1','pronto'])
})

test('subagente aparece no agente que o criou, e o encerrado vai para o contador',()=>{
  const labels = {'devflow.sub.a':sub('working',AGORA-MIN,{d:'Achar rotas'}),'devflow.sub.b':sub('done',1,{m:'claude-haiku-5-5'})}
  const g = montar(estado(5,sessao('builder'),sessao('reviewer')),[orq(),viva('builder'),viva('reviewer',{status:'working',labels})],AGORA)
  assert.deepEqual(no(g,'reviewer').subs,[{id:'a',nome:'Explore',detalhe:'Achar rotas',situacao:'trabalhando'}])
  assert.deepEqual(no(g,'reviewer').encerrados,[{id:'b',nome:'Explore',detalhe:'haiku',situacao:'pronto'}])
  assert.equal(g.nos.filter(n=>n.subs.length).length,1)
})

test('subagente sem aviso de fim não fica preso',()=>{
  const labels = {'devflow.sub.a':sub('working',AGORA-31*MIN)}
  const com = extra=>no(montar(estado(5,sessao('reviewer')),[orq(),viva('reviewer',{labels,...extra})],AGORA),'reviewer')
  assert.equal(com({status:'working',desde:AGORA-32*MIN}).subs.length,1,'trabalha sem parar desde antes dele')
  assert.equal(com({status:'working',desde:AGORA-MIN}).subs.length,0,'parou e voltou a trabalhar depois dele')
  assert.equal(com({status:'working',desde:null}).subs.length,0)
  assert.deepEqual([com({status:'idle'}).subs.length,com({status:'idle'}).encerrados.length],[0,1])
  assert.deepEqual([com({state:'finished'}).subs.length,com({state:'finished'}).encerrados.length],[0,1])
  const recente = no(montar(estado(5,sessao('reviewer')),[orq(),viva('reviewer',{labels:{'devflow.sub.a':sub('working',AGORA-MIN)}})],AGORA),'reviewer')
  assert.equal(recente.subs.length,1)
})

test('rótulo de subagente estragado é ignorado, e sessão encerrada usa o total salvo',()=>{
  const labels = {'devflow.sub.a':'{','devflow.sub.b':'null','devflow.sub.c':'{"e":"outro"}','devflow.sub.d':'[]'}
  const g = montar(estado(5,sessao('builder',{aberta:false,subagentes:4}),sessao('reviewer')),[orq(),viva('reviewer',{labels})],AGORA)
  assert.deepEqual([no(g,'reviewer').subs,no(g,'reviewer').encerrados],[[],[]])
  assert.equal(no(g,'builder').encerrados,4)
})

test('a feature vem do terminal em foco, da aba e, por fim, da mais recente do espaço',()=>{
  const t = (address,exec,tab,created_ms,extra={})=>term(address,address,{created_ms,labels:{...exec ? {'devflow.exec':exec} : {},'herdr.space':'sp1','herdr.tab':tab},...extra})
  const lista = [t('a','/e1','tb1',1),t('b','/e2','tb2',5),t('c',null,'tb2',6),t('d',null,'tb3',7),t('z','/e9','tb9',99,{state:'finished'})]
  assert.equal(escolherExec(lista,{terminal:'a',espaco:'sp1',aba:'tb2'}),'/e1')
  assert.equal(escolherExec(lista,{terminal:'c',espaco:'sp1',aba:'tb2'}),'/e2')
  assert.equal(escolherExec(lista,{terminal:'d',espaco:'sp1',aba:'tb3'}),'/e2')
  assert.equal(escolherExec(lista,{terminal:null,espaco:'sp2',aba:null}),null)
  assert.equal(escolherExec([],{terminal:null,espaco:null,aba:null}),null)
  const fixo = {terminal:null,espaco:'sp1',aba:null,fixa:'/e1'}
  assert.equal(escolherExec(lista,fixo),'/e1','aba própria fica na feature em que foi aberta')
  assert.equal(escolherExec(lista,{...fixo,fixa:'/acabou'}),'/e2')
})

test('estado ausente, pela metade ou de outra versão devolve null',()=>{
  for (const ruim of [null,undefined,[],'x',{},{versao:1,etapa:1},{versao:2,etapa:1,sessoes:[]},{versao:1,etapa:12,sessoes:[]},{versao:1,etapa:'3',sessoes:[]},{versao:1,etapa:3,sessoes:[null]}])
    assert.equal(montar(ruim,[orq()],AGORA),null,JSON.stringify(ruim))
})

test('sem feature, liga quem abriu quem, pulando terminais que não são agentes',()=>{
  const lab = {'herdr.space':'sp1'}, shell = {agent:false,name:'bash',icon:null}
  const g = montarSessoes([term('a','principal',{labels:lab,status:'working',desde:AGORA-MIN}),term('b',null,{parent:'a',status:null,program:shell}),term('c','ajudante',{parent:'b'}),
    term('d','de outro espaço',{labels:{'herdr.space':'sp2'}}),term('e','acabou',{labels:lab,state:'finished'})],'sp1',AGORA)
  assert.deepEqual(g.nos.map(n=>[n.id,n.nome,n.detalhe,n.situacao]),[['a','principal','Claude Code · 1 min','trabalhando'],['c','ajudante','Claude Code','parada']])
  assert.deepEqual(g.ligas,[['a','c','normal']])
  const vazio = montarSessoes([],'sp1',AGORA)
  assert.deepEqual([vazio.nos,vazio.titulo],[[],'Nenhuma sessão de agente aberta neste espaço'])
})

test('pais em círculo não travam o mapa',()=>{
  const g = montarSessoes([term('a','a',{parent:'b',labels:{'herdr.space':'s'}}),term('b','b',{parent:'a',labels:{'herdr.space':'s'}})],'s',AGORA)
  assert.equal(Object.keys(dispor(g,{largura:900,altura:176}).pos).length,2)
})

const caixas = (g,d)=>g.nos.map(n=>({id:n.id,x:d.pos[n.id].x-29,y:d.pos[n.id].y,w:94,h:67}))
  .concat(d.compacto ? [] : g.nos.flatMap(n=>n.subs).map(s=>({id:'sub:'+s.id,x:d.pos['sub:'+s.id].x-26,y:d.pos['sub:'+s.id].y,w:76,h:52})))
function semCruzar(g,d) {
  const c = caixas(g,d)
  for (const a of c) {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x+a.w <= d.tamanho.w && a.y+a.h <= d.tamanho.h,'fora da área: '+a.id)
    for (const b of c) if (a !== b) assert.ok(a.x+a.w <= b.x || b.x+b.w <= a.x || a.y+a.h <= b.y || b.y+b.h <= a.y,a.id+' cruza '+b.id)
  }
}
const cheio = papel=>montar(estado(papel === 'builder' ? 3 : 5,sessao('builder'),sessao('reviewer')),[orq(),viva('reviewer',papel === 'reviewer' ? {status:'working',labels:{'devflow.sub.a':sub('working',AGORA),'devflow.sub.b':sub('working',AGORA),'devflow.sub.c':sub('working',AGORA)}} : {}),
  viva('builder',papel === 'reviewer' ? {} : {status:'working',labels:{'devflow.sub.d':sub('working',AGORA),'devflow.sub.e':sub('working',AGORA)}})],AGORA)

test('com 20% da altura, o fluxo cabe inteiro, compacto e sem cruzar',()=>{
  const g = cheio('reviewer'), d = dispor(g,{largura:900,altura:176})
  assert.equal(d.compacto,true)
  assert.ok(d.escala > 0.9 && d.tamanho.h*d.escala <= 176 && d.tamanho.w*d.escala <= 900,JSON.stringify([d.escala,d.tamanho]))
  semCruzar(g,d)
})

test('com mais altura, os subagentes aparecem sem cruzar nenhum nó',()=>{
  for (const papel of ['builder','reviewer','corrigir']) {
    const g = cheio(papel), d = dispor(g,{largura:900,altura:420})
    assert.equal(d.compacto,false,papel)
    semCruzar(g,d)
  }
})

test('área pequena reduz só até o mínimo legível',()=>{
  assert.equal(dispor(cheio('reviewer'),{largura:200,altura:60}).escala,0.6)
  assert.equal(dispor(cheio('reviewer'),{largura:0,altura:0}).escala,0.6)
})

test('sessões soltas também ficam sem cruzar, com subagentes como folhas',()=>{
  const lab = {'herdr.space':'s'}
  const g = montarSessoes([term('a','a',{labels:{...lab,'devflow.sub.x':sub('working',AGORA)}}),term('b','b',{parent:'a'}),term('c','c',{parent:'a'}),term('d','d',{labels:lab})],'s',AGORA)
  const d = dispor(g,{largura:900,altura:176})
  assert.equal(d.compacto,false)
  semCruzar(g,d)
})

const painel = 'plugins/devflow/skills/devflow-setup/painel/'
test('o painel não fixa cor nem age sobre sessões',()=>{
  const main = fs.readFileSync(painel+'main.js','utf8')
  assert.doesNotMatch(main,/#[0-9a-f]{3,8}\b/i)
  assert.doesNotMatch(main,/terminal\.(kill|run|write|new|send)|writeTextFile|\bexec\(|\bhc\(/)
  assert.deepEqual([...main.matchAll(/run\('([^']+)'/g)].map(m=>m[1]).sort(),['pane.focus','tab.new','terminal.peek'])
  assert.match(main,/props:\{aba:true,exec:this\.exec\}/)
  // No Herdr, working e done mudam de cor conforme o tema; o desenho aprovado usa verde, azul, âmbar e vermelho.
  assert.match(main,/pronto:t\.ansi2,trabalhando:t\.ansi4,permissao:t\.ansi3,erro:t\.ansi1/)
  const mod = JSON.parse(fs.readFileSync(painel+'mod.json','utf8'))
  assert.equal(mod.place,'none')
  assert.deepEqual(mod.palette.map(p=>[p.command,p.args]),[['layout.toggle',{id:'devflow-painel'}]])
})

test('os ícones próprios do mapa existem',()=>{
  for (const {icone} of montar(estado(1),[orq()],AGORA).nos) {
    const nome = /^mods\/devflow-mapa\/(.+)$/.exec(icone)?.[1]
    if (nome) assert.match(fs.readFileSync(painel+nome,'utf8'),/^<svg /)
  }
})

test('muitas sessões soltas usam a largura e cabem no painel baixo',()=>{
  const lab = {'herdr.space':'s'}, filhos = ['g','h'].map(id=>term(id,id,{parent:'a'}))
  const g = montarSessoes([...['a','b','c','d','e','f'].map(id=>term(id,id,{labels:lab})),...filhos],'s',AGORA), d = dispor(g,{largura:1100,altura:176})
  assert.ok(d.escala > 0.9 && d.tamanho.h*d.escala <= 176,JSON.stringify([d.escala,d.tamanho]))
  semCruzar(g,d)
  assert.ok(d.pos.g.x > d.pos.a.x && d.pos.h.x > d.pos.a.x,'filhos à direita de quem os abriu')
})
