const PADRAO = {planner:'codex','plan-reviewer':'claude',builder:'claude',reviewer:'claude','dev-reviewer':'claude'}
export const papeis = Object.keys(PADRAO)
const objeto = v => v !== null && typeof v === 'object' && !Array.isArray(v)

export function herdrConfig(cfg) {
  const bloco = cfg?.herdr
  if (bloco === undefined) return {enabled:false,sessions:{...PADRAO}}
  if (!objeto(bloco) || ![undefined,true,false].includes(bloco.enabled) || (bloco.sessions !== undefined && !objeto(bloco.sessions)))
    throw new Error('DevFlow: bloco herdr inválido no devflow.json.')
  for (const [papel,cliente] of Object.entries(bloco.sessions ?? {})) {
    if (!papeis.includes(papel)) throw new Error('DevFlow: papel desconhecido em herdr.sessions: '+papel)
    if (cliente === 'opencode') throw new Error('DevFlow: OpenCode ainda não disponível em herdr.sessions.')
    if (!['codex','claude'].includes(cliente)) throw new Error('DevFlow: cliente inválido em herdr.sessions.'+papel)
  }
  return {enabled:bloco.enabled === true,sessions:{...PADRAO,...bloco.sessions}}
}

// Decidido por sessão: a filha guarda seu papel mesmo se o modo for desligado no meio.
export function herdrState(cfg,env) {
  if ((cfg.mode ?? 'dev') !== 'dev') return 'off'
  if (env.DEVFLOW_SESSAO) {
    if (!papeis.includes(env.DEVFLOW_SESSAO)) throw new Error('DevFlow: DEVFLOW_SESSAO inválida: '+env.DEVFLOW_SESSAO)
    return 'sessao:'+env.DEVFLOW_SESSAO
  }
  return herdrConfig(cfg).enabled && env.HC_TERMINAL_ID ? 'orquestrador' : 'off'
}
