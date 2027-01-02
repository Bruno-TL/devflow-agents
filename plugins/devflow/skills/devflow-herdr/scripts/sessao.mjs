import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { setTimeout as pausa } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { herdrConfig, herdrState, papeis } from '../../devflow/scripts/herdr.mjs'
import { readConfig, route } from '../../devflow/scripts/models.mjs'

const PERFIL = fileURLToPath(new URL('../../devflow/scripts/profile.mjs',import.meta.url))
const ETAPAS = {planner:['plan'],'plan-reviewer':['plan-review'],builder:['build'],reviewer:['review','big-o','security'],
  'dev-reviewer':['finish']} // nível standard: Sonnet no Claude Code
const CONVERSA = ['planner','dev-reviewer'] // falam com o usuário: no Claude, quem faz é o próprio orquestrador
const NIVEIS = ['inherit','fast','standard','advanced']
const EXEC = /^\d{4}-\d{2}-\d{2}-(.+)-implementation$/
const falha = texto => { throw new Error('DevFlow: '+texto) }

export function escolher(cfg,papel,cliente,complexidade,tentativa) {
  const [{tier,model}] = ETAPAS[papel].map(etapa=>route(cfg,cliente,etapa,complexidade,tentativa))
    .sort((a,b)=>NIVEIS.indexOf(b.tier)-NIVEIS.indexOf(a.tier))
  return {tier,model}
}

export function nomear(exec,papel) {
  const slug = EXEC.exec(path.basename(exec))[1].toLowerCase().replace(/[^a-z0-9]+/g,'-')
  // O hc aceita até 32 caracteres.
  return slug.slice(0,31-papel.length).replace(/^-|-$/g,'')+'-'+papel
}

export function argumentos({papel,model,cwd,add,nome,espaco,aba,exec,prompt}) {
  return ['run','--bg','--name',nome,'--cwd',cwd,...espaco ? ['--label','herdr.space='+espaco,'--label','herdr.tab='+aba] : [],'--label','devflow.exec='+exec,'--','env','DEVFLOW_SESSAO='+papel,
    'codex','--no-daemon',...model ? ['--model',model] : [],'-c','model_reasoning_effort=high','--sandbox','workspace-write','--ask-for-approval','on-request',...add.flatMap(p=>['--add-dir',p]),prompt]
}

function hc(...args) {
  try {
    return JSON.parse(execFileSync('hc',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}))
  } catch (error) {
    // Sem error.message: ela repete o comando inteiro, com o prompt.
    falha('hc '+args[0]+' falhou: '+((error.stderr || error.stdout || '').trim() || error.code || 'resposta inesperada'))
  }
}
// O mapa do DevFlow no Herdr acha a feature por este rótulo. Sem ele, só o mapa perde.
const marcar = exec => { try { hc('label',process.env.HC_TERMINAL_ID,'devflow.exec='+exec) } catch {} }
const sumiu = error => /not_found/.test(error.message)
const vivos = () => hc('ls').terminals
// O endereço também conta: outro terminal pode ter pegado o mesmo nome depois.
const viva = (s,lista) => lista.some(t=>t.name === s.nome && t.address === s.endereco)
const git = (pasta,...args) => execFileSync('git',['-C',pasta,...args],{encoding:'utf8',stdio:['ignore','pipe','ignore'],maxBuffer:1<<28})
const dentro = (p,raiz) => p === raiz || p.startsWith(raiz+path.sep)
const pasta = (p,campo) => {
  if (!p) falha('informe '+campo)
  const abs = path.resolve(p)
  return fs.statSync(abs,{throwIfNoEntry:false})?.isDirectory() ? abs : falha('a pasta de '+campo+' não existe: '+abs)
}

const arquivo = exec => path.join(exec,'estado.json')
function ler(exec) {
  if (!fs.existsSync(arquivo(exec))) return
  try {
    const estado = JSON.parse(fs.readFileSync(arquivo(exec),'utf8'))
    if (Array.isArray(estado.sessoes) && Array.isArray(estado.projetos)) return estado
  } catch {}
  falha('estado inválido, confira o arquivo: '+arquivo(exec))
}
function obrigatorio(exec) {
  return ler(exec) ?? falha('nenhuma execução nesta pasta: '+exec)
}
function aberta(estado,nome) {
  return estado.sessoes.findLast(s=>s.nome === nome && s.aberta) ?? falha('nenhuma sessão aberta com o nome '+nome+' nesta execução.')
}
function gravar(exec,estado) {
  const tmp = arquivo(exec)+'.'+process.pid
  fs.writeFileSync(tmp,JSON.stringify(estado,null,2)+'\n')
  fs.renameSync(tmp,arquivo(exec))
}

function projetos(pastas) {
  return pastas.flatMap(p=>{
    try {
      return [{pasta:p,branch:git(p,'branch','--show-current').trim() || null}]
    } catch {
      return [] // pasta de documentos, fora do git
    }
  })
}

// Muda quando alguém altera, cria ou commita algo no projeto. A pasta de execução não conta.
function impressao(projeto,exec) {
  const raiz = git(projeto,'rev-parse','--show-toplevel').trim(), real = fs.realpathSync(exec)
  const fora = dentro(real,raiz) ? ['--','.',':(exclude,literal)'+path.relative(raiz,real)] : []
  let head = ''
  try { head = git(raiz,'rev-parse','--verify','HEAD').trim() } catch {} // projeto ainda sem commit
  const soltos = git(raiz,'ls-files','-oz','--exclude-standard',...fora).split('\0').filter(Boolean).map(f=>{
    const st = fs.lstatSync(path.join(raiz,f),{throwIfNoEntry:false})
    return [f,st?.size,st?.mtimeMs]
  })
  const rastreados = head ? git(raiz,'diff','--no-ext-diff','--full-index','HEAD',...fora) : git(raiz,'ls-files','-s',...fora)
  return createHash('sha256').update(JSON.stringify([head,git(raiz,'status','--porcelain','-uno',...fora),rastreados,soltos])).digest('hex')
}

// Só papel do Codex abre terminal. O do Claude é registrado e roda dentro do orquestrador, sem endereço.
function abrir({exec,opcoes,args:[papel,complexidade,tentativa],cfg}) {
  if (!papeis.includes(papel)) falha('papel inválido. Use '+papeis.join(', '))
  const cliente = opcoes.cliente ?? herdrConfig(cfg).sessions[papel]
  if (!['codex','claude'].includes(cliente)) falha('cliente inválido: '+cliente)
  const cwd = pasta(opcoes.cwd,'--cwd'), extras = (opcoes.add ?? []).map(p=>pasta(p,'--add'))
  const onde = cliente === 'codex' ? 'sessao' : CONVERSA.includes(papel) ? 'conversa' : 'subagente'
  const {tier,model:escolhido} = escolher(cfg,papel,cliente,complexidade,Number(tentativa))
  const model = onde === 'conversa' ? null : escolhido // a conversa segue com o modelo que já tem
  const estado = ler(exec) ?? {versao:1,etapa:1,projetos:[],sessoes:[]}
  const n = Math.max(0,...estado.sessoes.map(s=>s.n))+1
  const prefixo = path.join(exec,String(n).padStart(2,'0')+'-'+papel)
  const instrucoes = prefixo+'-instrucoes.md', resultado = prefixo+'-resultado.md'
  if (onde !== 'conversa' && !fs.existsSync(instrucoes)) falha('escreva antes as instruções em '+instrucoes)
  const nome = nomear(exec,papel)
  if (vivos().some(t=>t.name === nome) || estado.sessoes.some(s=>s.nome === nome && s.aberta && !s.endereco)) falha('já existe uma sessão viva com o nome '+nome+'. Encerre-a ou continue nela.')
  const eu = process.env.HC_TERMINAL_ID
  const estilos = ['stop-caveman','stop-ponytail'].filter(o=>opcoes[o]).map(o=>'--'+o)
  const perfil = execFileSync(process.execPath,[PERFIL,'auto',...estilos],{encoding:'utf8',env:{...process.env,DEVFLOW_SESSAO:papel}})
  const prompt = `${perfil}
Papel: ${papel}. ${onde === 'sessao' ? `Orquestrador: ${eu}.` : `Você é um subagente do orquestrador. Ao rodar profile.mjs, use DEVFLOW_SESSAO=${papel} antes do comando. Não rode sessao.mjs.
Trabalhe em: ${[cwd,...extras].join(', ')}.`}
Leia as instruções em ${instrucoes}.
Ao terminar, ou se travar, grave o resultado em ${resultado}: primeira linha "STATUS: PRONTO", "STATUS: PERGUNTA" ou "STATUS: BLOQUEADO"; depois "## Resumo" com até 10 linhas; depois os detalhes. Não escreva credenciais nem endereços de servidor.
${onde === 'sessao' ? `Depois rode: hc send ${eu} "${papel}: <STATUS> ${resultado}"` : 'Depois responda só com o STATUS e o resumo.'}`
  const novos = projetos([cwd,...extras])
  const antes = papel.endsWith('reviewer') ? Object.fromEntries(novos.map(p=>[p.pasta,impressao(p.pasta,exec)])) : undefined
  let endereco = null, espaco
  if (onde === 'sessao') {
    espaco = hc('get',eu).labels?.['herdr.space']
    const add = [cwd,...extras].some(p=>dentro(exec,p)) ? extras : [...extras,exec]
    // O mesmo id sempre: as sessões da feature abrem lado a lado, em uma aba só delas.
    const aba = 'tb'+createHash('sha256').update(exec).digest('hex').slice(0,32)
    endereco = hc(...argumentos({papel,model,cwd,add,nome,espaco,aba,exec,prompt})).address
  }
  estado.orquestrador = eu
  marcar(exec)
  estado.projetos = [...estado.projetos.filter(p=>!novos.some(q=>q.pasta === p.pasta)),...novos]
  estado.sessoes.push({n,papel,nome,endereco,cliente,modelo:model,nivel:tier,tentativa:Number(tentativa),pasta:cwd,instrucoes,resultado,aberta:true,antes})
  gravar(exec,estado)
  if (onde === 'conversa') return {nome,onde,cliente,modelo:model}
  if (onde === 'subagente') return {nome,onde,cliente,modelo:model,instrucoes,resultado,prompt}
  return {nome,onde,endereco,cliente,modelo:model,instrucoes,resultado,...espaco ? {} : {aviso:'Terminal sem space do Herdr: a sessão pode não aparecer como aba ao lado desta.'}}
}

// Maior rodada com instruções `-N.md` desta sessão; a rodada 1 usa o caminho original.
function resultadoAtual(sessao) {
  const base = path.basename(sessao.instrucoes, '.md') + '-'
  let rodada = 1
  for (const e of fs.readdirSync(path.dirname(sessao.instrucoes), {withFileTypes:true})) {
    if (!e.isFile() || !e.name.startsWith(base)) continue
    const m = /^([1-9]\d*)\.md$/.exec(e.name.slice(base.length))
    if (m && Number.isSafeInteger(Number(m[1])) && Number(m[1]) > rodada) rodada = Number(m[1])
  }
  return rodada === 1 ? sessao.resultado : sessao.resultado.replace(/\.md$/, `-${rodada}.md`)
}

async function vigiar({exec,args:[nome]}) {
  const sessao = aberta(obrigatorio(exec),nome)
  if (!sessao.endereco) falha(nome+' não tem terminal: o Claude Code avisa quando o subagente termina.')
  const fim = status => ({nome,status,resultado:fs.existsSync(resultadoAtual(sessao))})
  const limite = Date.now()+Number(process.env.DEVFLOW_ESPERA_MS ?? 60_000)
  for (;;) {
    let t
    try {
      t = hc('get',nome)
    } catch (error) {
      if (!sumiu(error)) throw error
    }
    if (!t || t.state === 'finished') return fim('encerrada')
    const status = t.status?.state ?? t.status
    if (['blocked','error'].includes(status)) return fim(status)
    // Ao abrir, os clientes informam idle com turn 0 antes de receber a tarefa: ainda não é o fim.
    if (status === 'working' || t.turn > 0) break
    if (Date.now() > limite) return fim('não iniciou')
    await pausa(Number(process.env.DEVFLOW_PASSO_MS ?? 1000))
  }
  for (;;) {
    const w = hc('wait',nome,'--timeout','3600')
    if (w.reason === 'exit') return fim('encerrada')
    // Uma mensagem para o orquestrador também encerra a espera, com a filha ainda trabalhando.
    if (w.reason !== 'timeout' && w.status !== 'working') return fim(w.status)
    await pausa(Number(process.env.DEVFLOW_PASSO_MS ?? 1000))
  }
}

function conferir({exec,opcoes,args:[nome]}) {
  const estado = obrigatorio(exec), {antes} = aberta(estado,nome)
  if (!antes) falha('só sessões de revisão são conferidas.')
  const mudou = []
  for (const projeto of Object.keys(antes)) {
    const agora = impressao(projeto,exec)
    if (opcoes.renovar) antes[projeto] = agora
    else if (antes[projeto] !== agora) mudou.push(projeto)
  }
  if (opcoes.renovar) gravar(exec,estado)
  return {mudou}
}

function encerrar({exec,args:[nome]}) {
  const estado = obrigatorio(exec), sessao = aberta(estado,nome)
  if (sessao.endereco) fechar(sessao)
  sessao.aberta = false
  gravar(exec,estado)
  return {encerrada:nome}
}

function fechar(sessao) {
  const {nome} = sessao, lista = vivos(), minha = viva(sessao,lista)
  sessao.subagentes = 0
  try {
    sessao.subagentes = Object.keys(hc('get',sessao.endereco).labels ?? {}).filter(k=>k.startsWith('devflow.sub.')).length
  } catch {}
  if (minha) hc('kill',nome)
  try {
    if (minha || !lista.some(t=>t.name === nome)) hc('rm',nome)
  } catch (error) {
    if (!sumiu(error)) throw error
  }
}

function retomar({exec}) {
  const estado = obrigatorio(exec), lista = vivos(), eu = process.env.HC_TERMINAL_ID
  const vivas = [], reabrir = [], surdas = []
  for (const s of estado.sessoes.filter(s=>s.aberta)) {
    if (!viva(s,lista)) {
      s.aberta = false
      reabrir.push(s.nome)
      continue
    }
    vivas.push(s.nome)
    if (estado.orquestrador === eu) continue
    const resultado = resultadoAtual(s)
    try {
      hc('send',s.nome,`O orquestrador mudou para ${eu}. Continue a sua tarefa e, ao terminar, grave o resultado em ${resultado} e rode: hc send ${eu} "${s.papel}: <STATUS> ${resultado}"`)
    } catch {
      surdas.push(s.nome)
    }
  }
  estado.orquestrador = eu
  marcar(exec)
  gravar(exec,estado)
  return {etapa:estado.etapa,vivas,reabrir,...surdas.length ? {aviso:'Não receberam o endereço novo: '+surdas.join(', ')} : {}}
}

function etapa({exec,args:[numero]}) {
  if (!/^[1-9]$/.test(numero ?? '')) falha('a etapa vai de 1 a 9.')
  const estado = obrigatorio(exec)
  estado.etapa = Number(numero)
  marcar(exec)
  gravar(exec,estado)
  return {etapa:estado.etapa}
}

// Fim da feature: sem o rótulo, o mapa volta a mostrar as sessões abertas.
function concluir({exec}) {
  obrigatorio(exec)
  const marcados = hc('ls','--label','devflow.exec='+exec).terminals
  for (const t of marcados) hc('label',t.address,'devflow.exec=')
  return {concluida:exec,terminais:marcados.length}
}

function verificar() {
  const roda = (programa,...args) => {
    try {
      return execFileSync(programa,args,{encoding:'utf8',timeout:10_000,stdio:['ignore','pipe','ignore']})
    } catch {}
  }
  // codex plugin list consulta a internet e demora: basta o registro no config.toml.
  const config = path.join(homedir(),'.codex','config.toml')
  const itens = [
    ['hc',roda('hc','ls') !== undefined,'o Herdr não respondeu'],
    ['codex',roda('codex','--help')?.includes('--no-daemon'),'ausente ou antigo: precisa aceitar --no-daemon (testado no 0.180)'],
    ['plugin DevFlow no Codex',fs.existsSync(config) && /^\[plugins\."?devflow@/m.test(fs.readFileSync(config,'utf8')),'não registrado em '+config]
  ]
  return {pronto:itens.filter(i=>i[1]).map(i=>i[0]),falta:itens.filter(i=>!i[1]).map(i=>i[0]+': '+i[2]),
    aviso:'O login do Codex só se confirma ao abrir a sessão.'}
}

const COMANDOS = {abrir,vigiar,conferir,encerrar,retomar,etapa,concluir}

async function principal() {
  const {values:opcoes,positionals:[comando,...args]} = parseArgs({allowPositionals:true,options:{
    cwd:{type:'string'},exec:{type:'string'},add:{type:'string',multiple:true},cliente:{type:'string'},
    'stop-caveman':{type:'boolean'},'stop-ponytail':{type:'boolean'},renovar:{type:'boolean'}
  }})
  if (comando === 'verificar') return verificar()
  if (!Object.hasOwn(COMANDOS,comando ?? '')) falha('comando inválido. Use '+[...Object.keys(COMANDOS),'verificar'].join(', '))
  if (process.env.DEVFLOW_SESSAO) falha('só o orquestrador controla sessões. Esta sessão é '+process.env.DEVFLOW_SESSAO+'.')
  if (!process.env.HC_TERMINAL_ID) falha('rode dentro de um terminal do Herdr.')
  const cfg = readConfig()
  if (herdrState(cfg,process.env) !== 'orquestrador') falha('modo desligado. Ligue com devflow-mode dev/herdr.')
  const exec = pasta(opcoes.exec,'--exec')
  if (!EXEC.test(path.basename(exec))) falha('--exec precisa ter o nome YYYY-MM-DD-<projeto>-<feature>-implementation')
  return COMANDOS[comando]({exec,opcoes,args,cfg})
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  try {
    console.log(JSON.stringify(await principal(),null,2))
  } catch (error) {
    console.error(error.message.startsWith('DevFlow: ') ? error.message : 'DevFlow: '+error.message)
    process.exitCode = 1
  }
}
