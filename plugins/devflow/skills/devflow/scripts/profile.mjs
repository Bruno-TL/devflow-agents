import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { herdrState } from './herdr.mjs'

function readConfig() {
  try {
    const raw = readFileSync(join(homedir(),'system-design','devflow.json'),'utf8')
    const cfg = JSON.parse(raw.replace(/^\uFEFF/,''))
    if (cfg?.version !== 1 || !Array.isArray(cfg.projects)) return
    return {mode:'dev',...cfg}
  } catch (error) {
    if (error.code === 'ENOENT') return {mode:'dev'}
  }
}

const [expected,...flags] = process.argv.slice(2)
const cfg = readConfig(), mode = cfg?.mode
if (!['dev','po','qa'].includes(mode) || (expected !== 'auto' && expected !== mode) ||
    flags.some(f=>!['--stop-caveman','--stop-ponytail'].includes(f))) {
  console.error('DevFlow: modo inválido ou divergente. Pare e confira a configuração e o pedido.')
  process.exit(1)
}
let herdr = 'off'
try {
  herdr = herdrState(cfg,process.env)
} catch (error) {
  console.error(error.message)
  process.exit(1)
}
const short = mode === 'dev' && !flags.includes('--stop-caveman')
const full = mode === 'dev' && !flags.includes('--stop-ponytail')
console.log([
  'DevFlow | modo='+mode+' | Caveman='+(short?'on':'off')+' | Ponytail='+(full?'full':'off')+(mode === 'dev' ? ' | herdr='+herdr : ''),
  'Este perfil substitui o anterior e vale só nesta tarefa. Encerre os estilos ao terminar.',
  short ? 'Carregue caveman:caveman. Responda em pt-BR de forma curta e direta.' :
    'Desative Caveman e não o invoque. Use frases completas em pt-BR.',
  full ? 'Carregue ponytail:ponytail no nível full. Prefira a menor mudança completa, reutilize recursos existentes, evite abstrações prematuras e verifique o resultado.' :
    'Desative Ponytail e não o invoque. Use linguagem profissional com detalhes suficientes.',
  mode === 'po' ? 'PO: preserve o código e documentos assinados. Não altere o GitHub.' :
  mode === 'qa' ? 'QA: não acesse banco ou produção. Escreva apenas nos documentos e testes permitidos.' :
    'Dev: preserve aprovações, qualidade, testes e documentação completa.',
  ...herdr === 'orquestrador' ? ['No Claude Code, conduza o fluxo pela skill devflow-herdr. Em outro cliente, siga sem Herdr.'] :
    herdr === 'off' ? [] : ['Sessão '+herdr.slice(7)+' do Herdr: faça só este papel e devolva o resultado ao orquestrador. Não abra outras sessões.'],
  'Se a skill ativa estiver indisponível, informe e siga a orientação textual. Não altere preferências globais.',
  'Em toda subdelegação autorizada, confira o modo e repasse integralmente este bloco antes da tarefa. Se o modo mudou, pare e devolva ao responsável.'
].join('\n'))
