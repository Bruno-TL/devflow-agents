// Calcula o mapa: dados do Herdr e do DevFlow viram nós, ligações e posições.
// Não importa nada do Herdr, para ser testado fora dele.
const ETAPAS = ['Brainstorm','Plano','Build','TDD','Code review','Big O','Code Review Dev','Security','Finalizar']
const NOMES = {planner:'Planner','plan-reviewer':'Revisor do plano',builder:'Builder',reviewer:'Reviewer','dev-reviewer':'Dev-reviewer'}
const PASSOU = {planner:e=>e > 2,'plan-reviewer':e=>e > 2,builder:e=>e > 4,reviewer:e=>e === 7 || e === 9,'dev-reviewer':e=>e > 7}
const ATIVA = {working:'trabalhando',blocked:'permissao',error:'erro'}
const LIGAS = [['tarefa','planner','normal'],['planner','plan-reviewer','normal'],['plan-reviewer','builder','normal'],['builder','reviewer','normal'],
  ['reviewer','corrigir','normal'],['corrigir','reviewer','volta'],['reviewer','dev-reviewer','normal'],['dev-reviewer','finalizar','normal']]
const SEM_NOTICIA = 30*60_000

const acabou = t => t.state === 'finished'
const curto = modelo => /haiku|sonnet|opus|fable/.exec(modelo ?? '')?.[0] ?? modelo
function tempo(ms) {
  const s = Math.max(0,Math.floor(ms/1000)), min = Math.floor(s/60)
  return s < 60 ? s+' s' : min < 60 ? min+' min' : Math.floor(min/60)+' h '+min%60+' min'
}
const detalhar = (texto,t,agora) => [texto,t?.status === 'working' && t.desde ? tempo(agora-t.desde) : ''].filter(Boolean).join(' · ')

function subagentes(t,agora) {
  const subs = [], encerrados = []
  for (const [chave,valor] of Object.entries(t.labels ?? {})) {
    if (!chave.startsWith('devflow.sub.')) continue
    let s
    try { s = JSON.parse(valor) } catch {}
    if (!['working','done'].includes(s?.e)) continue
    // Sessão interrompida não avisa o fim, e o subagente em segundo plano pode seguir com ela parada: daí o prazo.
    // Além dele, só conta se a sessão trabalha sem parar desde antes do subagente.
    const ativo = s.e === 'working' && !acabou(t) && (agora-s.i < SEM_NOTICIA || t.status === 'working' && t.desde != null && t.desde <= s.i)
    ;(ativo ? subs : encerrados).push({id:chave.slice(12),nome:String(s.t ?? 'subagente'),detalhe:String(s.d ?? curto(s.m) ?? ''),situacao:ativo ? 'trabalhando' : 'pronto'})
  }
  return {subs,encerrados}
}

export function escolherExec(terminais,{terminal,espaco,aba,fixa}) {
  const com = terminais.filter(t=>!acabou(t) && t.labels?.['devflow.exec']).sort((a,b)=>(b.created_ms ?? 0)-(a.created_ms ?? 0))
  const t = com.find(t=>fixa && t.labels['devflow.exec'] === fixa) ?? com.find(t=>t.address === terminal) ?? (aba && com.find(t=>t.labels['herdr.tab'] === aba)) ?? (espaco && com.find(t=>t.labels['herdr.space'] === espaco))
  return t?.labels['devflow.exec'] ?? null
}

export function montar(estado,terminais,agora,exec) {
  if (estado?.versao !== 1 || !Number.isInteger(estado.etapa) || !ETAPAS[estado.etapa-1] || !Array.isArray(estado.sessoes) || !estado.sessoes.every(s=>s && typeof s === 'object')) return null
  const {etapa,sessoes} = estado, orq = terminais.find(t=>t.address === estado.orquestrador && !acabou(t))
  const ultima = papel => sessoes.findLast(s=>s.papel === papel)
  const terminalDe = s => s && terminais.find(t=>t.address === s.endereco && t.name === s.nome)
  const no = (id,nome,icone,t,situacao,detalhe,extra={}) => ({id,nome,icone,detalhe,situacao,terminal:t && !acabou(t) ? t.address : null,...t ? subagentes(t,agora) : {subs:[],encerrados:[]},...extra})

  const builder = ultima('builder'), tb = terminalDe(builder)
  // Papel do Claude não tem terminal: roda dentro do orquestrador, às vezes em segundo plano com ele parado.
  const semTerminal = s => s?.aberta && !s.endereco
  const noOrq = !orq ? 'erro' : ATIVA[orq.status] ?? (subagentes(orq,agora).subs.length ? 'trabalhando' : 'parada')
  const corrigindo = etapa > 4 && etapa < 9 && (semTerminal(builder) ? orq && noOrq !== 'parada' && noOrq : tb && !acabou(tb) && ATIVA[tb.status])
  const papel = id => {
    const s = ultima(id), t = terminalDe(s), icone = `icons/${s?.cliente ?? (id === 'planner' ? 'codex' : 'claude')}.svg`
    if (!s) return no(id,NOMES[id],icone,null,'futuro','')
    const texto = id === 'reviewer' && (t?.status === 'working' || semTerminal(s)) && {6:'Big O',8:'Security'}[etapa] || (curto(s.modelo) ?? s.cliente)
    if (id === 'builder' && corrigindo) return no(id,NOMES[id],icone,null,'pronto',texto)
    const passou = PASSOU[id](etapa)
    if (semTerminal(s)) {
      const situacao = passou ? 'pronto' : id === 'reviewer' && corrigindo ? 'parada' : noOrq
      return {...no(id,NOMES[id],icone,null,situacao,texto),terminal:orq?.address ?? null}
    }
    // Aberta no estado, mas sem terminal: fechou antes de a etapa ser aceita.
    const situacao = !t || acabou(t) ? (s.aberta && !passou ? 'erro' : 'pronto') : ATIVA[t.status] ?? (passou ? 'pronto' : 'parada')
    return no(id,NOMES[id],icone,t,situacao,detalhar(texto,t,agora),t ? {} : {encerrados:s.subagentes ?? 0})
  }
  const revisao = sessoes.find(s=>s.papel === 'reviewer')
  const feature = /^\d{4}-\d{2}-\d{2}-(.+)-implementation$/.exec((exec ?? '').split('/').at(-1))?.[1]
  const meu = nome => `mods/devflow-mapa/${nome}.svg`, noFim = etapa === 9
  return {titulo:`Estágio ${etapa}/9 · ${ETAPAS[etapa-1]}`,ligas:LIGAS,nos:[
    no('tarefa','Tarefa',meu('tarefa'),orq,!noFim && orq?.status === 'blocked' ? 'permissao' : 'pronto',feature ?? 'você'),
    ...['planner','plan-reviewer','builder','reviewer'].map(papel),
    corrigindo ? {...no('corrigir','Corrigir',meu('corrigir'),tb,corrigindo,detalhar('builder',tb,agora)),terminal:(tb ?? orq).address} :
      no('corrigir','Corrigir',meu('corrigir'),null,revisao && builder?.n > revisao.n ? 'pronto' : 'futuro','builder'),
    papel('dev-reviewer'),
    no('finalizar','Finalizar',meu('finalizar'),noFim ? orq : null,noFim ? ATIVA[orq?.status] ?? 'parada' : 'futuro','você decide',{subs:[],encerrados:[]})
  ]}
}

export function montarSessoes(terminais,espaco,agora) {
  const vivos = terminais.filter(t=>!acabou(t)), por = new Map(vivos.map(t=>[t.address,t]))
  const agente = t => t.status != null || t.program?.agent === true
  // Sobe pelos pais; o conjunto evita laço se os dados vierem em círculo.
  const acima = t => {
    const lista = [], vistos = new Set([t])
    for (let p = por.get(t.parent); p && !vistos.has(p); p = por.get(p.parent)) { vistos.add(p); lista.push(p) }
    return lista
  }
  const deste = t => [t,...acima(t)].some(x=>x.labels?.['herdr.space'] === espaco)
  const mostrados = vivos.filter(t=>agente(t) && deste(t))
  return {
    titulo:mostrados.length ? 'Sessões abertas' : 'Nenhuma sessão de agente aberta neste espaço',
    nos:mostrados.map(t=>({id:t.address,nome:t.name || t.program?.name || t.address,icone:t.program?.icon ?? null,detalhe:detalhar(t.program?.name ?? '',t,agora),
      situacao:ATIVA[t.status] ?? 'parada',terminal:t.address,...subagentes(t,agora)})),
    ligas:mostrados.flatMap(t=>{
      const pai = acima(t).find(p=>mostrados.includes(p))
      return pai ? [[pai.address,t.address,'normal']] : []
    })
  }
}

// Medidas na escala 1. Posições são o canto do quadrado; o nome fica centrado embaixo.
export const LADO = 36, SUB = 24, ALTURA = 67, ALTURA_SUB = 52
export const TEXTO = 94
const TEXTO_SUB = 76, COLUNA = 97
const COLUNAS = {tarefa:0,planner:1,'plan-reviewer':2,builder:3,reviewer:4,corrigir:5.2,'dev-reviewer':5.2,finalizar:6.2}
const FILEIRAS = {corrigir:0,'dev-reviewer':2,finalizar:2}
const caixaNo = p => ({x:p.x-(TEXTO-LADO)/2,y:p.y,w:TEXTO,h:ALTURA})
const caixaSub = p => ({x:p.x-(TEXTO_SUB-SUB)/2,y:p.y,w:TEXTO_SUB,h:ALTURA_SUB})
const cruza = (a,b) => a.x < b.x+b.w && b.x < a.x+a.w && a.y < b.y+b.h && b.y < a.y+a.h

function fluxo(nos,alturas,comSubs) {
  const pos = {}, caixas = []
  for (const {id} of nos) caixas.push(caixaNo(pos[id] = {x:COLUNAS[id]*COLUNA,y:alturas[FILEIRAS[id] ?? 1]}))
  if (comSubs) for (const {id,subs} of nos) subs.forEach((s,i)=>{
    // Abaixo do nó, da direita para a esquerda. O Corrigir usa o espaço de cima, porque a volta passa embaixo dele.
    const sobe = id === 'corrigir', p = {x:pos[id].x+(LADO-SUB)/2-i*TEXTO_SUB,y:pos[id].y+(sobe ? -ALTURA_SUB-18 : ALTURA+18)}
    while (caixas.some(c=>cruza(c,caixaSub(p)))) p.y += (sobe ? -1 : 1)*(ALTURA_SUB+8)
    caixas.push(caixaSub(pos['sub:'+s.id] = p))
  })
  // Sobra para a linha de volta, à direita do Corrigir.
  return fechar(pos,caixas,16)
}

function arvore(nos,ligas,limite) {
  const pos = {}, caixas = [], pai = new Map(ligas.map(([a,b])=>[b,a]))
  let y = 0, x0 = 0
  const por = (no,nivel) => {
    if (pos[no.id]) return
    const p = pos[no.id] = {x:x0+nivel*(COLUNA+18),y}
    caixas.push(caixaNo(p))
    const antes = y
    for (const s of no.subs) {
      caixas.push(caixaSub(pos['sub:'+s.id] = {x:p.x+COLUNA+18,y}))
      y += ALTURA+8
    }
    for (const filho of nos.filter(n=>pai.get(n.id) === no.id)) por(filho,nivel+1)
    if (y === antes) y += ALTURA+8
  }
  const raiz = no => {
    if (pos[no.id]) return
    const topo = y, antes = caixas.length, ids = new Set(Object.keys(pos))
    por(no,0)
    // Passou da altura: a árvore inteira vai para o alto de uma coluna nova.
    if (!topo || y-8 <= limite) return
    const novo = Math.max(...caixas.slice(0,antes).map(c=>c.x+c.w))+24+(TEXTO-LADO)/2, dx = novo-x0
    for (const p of [...Object.keys(pos).filter(id=>!ids.has(id)).map(id=>pos[id]),...caixas.slice(antes)]) { p.x += dx; p.y -= topo }
    x0 = novo
    y -= topo
  }
  for (const no of nos) if (!pai.has(no.id)) raiz(no)
  // Sobra só quem está em um círculo de pais.
  for (const no of nos) raiz(no)
  return fechar(pos,caixas,0)
}

function fechar(pos,caixas,folga) {
  const x0 = Math.min(0,...caixas.map(c=>c.x)), y0 = Math.min(0,...caixas.map(c=>c.y))
  for (const p of Object.values(pos)) { p.x -= x0; p.y -= y0 }
  return {pos,tamanho:{w:Math.max(0,...caixas.map(c=>c.x+c.w))-x0+folga,h:Math.max(0,...caixas.map(c=>c.y+c.h))-y0}}
}

export function dispor({nos,ligas},{largura,altura}) {
  const caber = d => Math.min(1,(largura-16)/(d.tamanho.w || 1),(altura-4)/(d.tamanho.h || 1))
  const pronto = (d,compacto) => ({...d,compacto,escala:Math.max(0.6,caber(d))})
  if (nos[0]?.id !== 'tarefa') return pronto(arvore(nos,ligas,altura-4),false)
  const amplo = fluxo(nos,[0,90,190],true)
  return caber(amplo) >= 0.8 ? pronto(amplo,false) : pronto(fluxo(nos,[0,58,104],false),true)
}
