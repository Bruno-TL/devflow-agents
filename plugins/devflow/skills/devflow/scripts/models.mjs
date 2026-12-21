import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const tiers = ['fast','standard','advanced']
const defaults = {
  codex: {fast:'gpt-6.1-terra',standard:'gpt-6.2-sol',advanced:'gpt-6.3-astra'},
  claude: {fast:'haiku',standard:'sonnet',advanced:'opus'},
  opencode: {}
}
const tasks = {
  brainstorm:'advanced',plan:'advanced','plan-review':'advanced',
  build:'auto',tdd:'standard',review:'auto','big-o':'advanced',
  security:'advanced',docs:'fast',qa:'standard',po:'standard',finish:'standard'
}
function check(ok,field) {
  if (!ok) throw Error('DevFlow: valor inválido em '+field)
}
function object(x) { return !!x && typeof x==='object' && !Array.isArray(x) }
function validate(models) {
  check(object(models),'models')
  for (const [client,m] of Object.entries(models)) {
    check(Object.hasOwn(defaults,client) && object(m),client)
    for (const [key,value] of Object.entries(m)) {
      if (key==='enabled') check(typeof value==='boolean',key)
      else if (key==='tasks') {
        check(object(value),key)
        for(const [task,tier] of Object.entries(value))
          check(Object.hasOwn(tasks,task) && [...tiers,'auto','inherit'].includes(tier),task)
      } else {
        check(tiers.includes(key) && typeof value==='string',key)
        if(value==='inherit') continue
        const pattern = client==='claude' ? /^(haiku|sonnet|opus|fable)$/ :
          client==='opencode' ? /^[\w.-]+\/[\w.:/-]+(#[\w.-]+)?$/ : /^[a-z0-9][\w.-]*$/i
        check(pattern.test(value) && !/\s/.test(value),client+'.'+key)
      }
    }
  }
}

export function readConfig() {
  try {
    const cfg=JSON.parse(readFileSync(join(homedir(),'system-design/devflow.json'),'utf8').replace(/^\uFEFF/,''))
    check(cfg?.version===1 && Array.isArray(cfg.projects),'devflow.json')
    return cfg
  } catch (error) {
    if(error.code==='ENOENT') return {version:1,projects:[]}
    throw error
  }
}

export function mergeModels(cfg,patch) {
  validate(patch)
  if (cfg.models!==undefined) validate(cfg.models)
  const models={...cfg.models}
  for(const [client,changes] of Object.entries(patch)) {
    const before=models[client]??{}
    models[client]={...before,...changes}
    if(changes.tasks) models[client].tasks={...before.tasks,...changes.tasks}
  }
  validate(models)
  return {...cfg,models}
}

export function route(cfg,client,task,complexity='medium',attempt=1) {
  validate(cfg.models??{})
  check(Object.hasOwn(defaults,client),'client')
  check(Object.hasOwn(tasks,task),'task')
  const index=['simple','medium','complex'].indexOf(complexity)
  check(index>=0,'complexity')
  check(Number.isSafeInteger(attempt)&&attempt>0,'attempt')
  const m={...defaults[client],...cfg.models?.[client]}
  let tier=m.enabled===false?'inherit':m.tasks?.[task]??tasks[task]
  if(tier==='auto') tier=tiers[index]
  if(attempt>=4 && tier!=='inherit') tier=tiers[Math.min(2,tiers.indexOf(tier)+1)]
  const model=tier==='inherit'||m[tier]==='inherit'?null:m[tier]??null
  const result={client,task,complexity,attempt,tier,model}
  if(client==='opencode') result.agent='devflow-'+(task==='plan-review'?'reviewer-':'worker-')+(model?tier:'inherit')
  return result
}

export function openCodeAgents(cfg) {
  validate(cfg.models??{})
  const out={}
  for(const tier of [...tiers,'inherit']) {
    const model=cfg.models?.opencode?.[tier]
    if(tier!=='inherit' && (!model || model==='inherit' || cfg.models.opencode.enabled===false)) continue
    for(const reviewer of [false,true]) {
      const name='devflow-'+(reviewer?'reviewer-':'worker-')+tier
      out[name]={
        mode:'subagent',
        description:reviewer?'DevFlow: revisão independente do plano, somente leitura':'DevFlow: tarefa delegada com perfil explícito',
        ...(model?{model}:{}),
        ...(reviewer?{permission:{'*':'deny',read:'allow',glob:'allow',grep:'allow',edit:'deny',task:'deny'}}:{})
      }
    }
  }
  return out
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [client,task,complexity,attempt]=process.argv.slice(2)
  const cfg=readConfig()
  const result=client==='preview'
    ? mergeModels(cfg,JSON.parse(readFileSync(0,'utf8'))).models
    : route(cfg,client,task,complexity,attempt===undefined?1:Number(attempt))
  console.log(JSON.stringify(result,null,2))
}
