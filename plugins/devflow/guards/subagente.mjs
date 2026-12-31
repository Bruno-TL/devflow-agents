import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

// Marca no terminal do Herdr cada subagente que começa e termina, para o mapa do DevFlow.
// É só um aviso: qualquer falha termina em silêncio, sem atrapalhar a sessão.
const hc = (...args) => execFileSync('hc',args,{encoding:'utf8',timeout:5000,stdio:['ignore','pipe','ignore']})
const tentar = fn => { try { return fn() } catch {} }

tentar(()=>{
  const e = JSON.parse(readFileSync(0,'utf8')), eu = process.env.HC_TERMINAL_ID
  const id = String(e.agent_id ?? '').replace(/[^\w-]/g,''), fim = e.hook_event_name === 'SubagentStop'
  // O Claude Code também avisa agentes internos dele, sem tipo: não são subagentes da tarefa.
  if (!eu || !id || !e.agent_type || !(fim || e.hook_event_name === 'SubagentStart')) return
  // Hora em que o aviso nasceu: início e fim rodam em segundo plano e podem chegar trocados.
  const agora = Math.round(performance.timeOrigin), chave = 'devflow.sub.'+id
  // Arquivo do Claude Code sem formato documentado, escrito logo depois do aviso de início. Sem ele, o mapa só perde a descrição.
  const ler = () => tentar(()=>JSON.parse(readFileSync(e.transcript_path.replace(/\.jsonl$/,'')+'/subagents/agent-'+id+'.meta.json','utf8')))
  let meta = ler()
  // turn_id só existe no Codex, que não tem o arquivo.
  for (let i = 0; !meta && !fim && !e.turn_id && i < 4; i++) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,120); meta = ler() }
  const antes = tentar(()=>JSON.parse(JSON.parse(hc('get',eu)).labels[chave]))
  if (!fim && antes?.e === 'done' && antes.f >= agora) return
  const m = (fim && e.model) || meta?.model, d = String(meta?.description ?? '').replace(/\s+/g,' ').trim().slice(0,80)
  hc('label',eu,chave+'='+JSON.stringify({t:String(e.agent_type).slice(0,40),e:fim ? 'done' : 'working',
    i:fim ? antes?.i ?? agora : agora,...fim ? {f:agora} : {},...m ? {m:String(m).slice(0,40)} : {},...d ? {d} : {}}))
})
