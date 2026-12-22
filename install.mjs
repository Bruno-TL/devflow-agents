import { openCodeAgents, readConfig } from './plugins/devflow/skills/devflow/scripts/models.mjs'
import os from 'node:os'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const [folder, target='all'] = process.argv.slice(2)
const globalV2 = folder==='--global' && target==='opencode'
if ((folder==='--global' && !globalV2) || !folder || !['codex','opencode','opencode-v1','all'].includes(target) || (!globalV2 && !fs.statSync(folder).isDirectory()))
  throw Error('Uso: node install.mjs --global opencode ou node install.mjs <pasta existente> [codex|opencode|opencode-v1|all]')
const source = fileURLToPath(new URL('.',import.meta.url))
const configDir = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(),'.config'),'opencode')
if (globalV2) fs.mkdirSync(configDir,{recursive:true})
const root = fs.realpathSync(globalV2?configDir:folder)
const files = new Map()
function copy(from,to) {
  const src = path.join(source,from)
  if (fs.statSync(src).isDirectory()) {
    for (const name of fs.readdirSync(src)) copy(path.join(from,name),path.join(to,name))
  } else files.set(to,fs.readFileSync(src))
}
copy('plugins/devflow/skills',target.startsWith('opencode') ? '.opencode/skills' : '.agents/skills')
copy('plugins/devflow/guards','.devflow/guards')
if (!target.startsWith('opencode')) {
  copy('agents/devflow.toml','.codex/agents/devflow.toml')
  const hook = '.codex/hooks.json'
  const dst = path.join(root,hook)
  const config = fs.existsSync(dst) ? JSON.parse(fs.readFileSync(dst,'utf8').replace(/^\uFEFF/,'')) : {}
  const list = (config.hooks ??= {}).PreToolUse ??= []
  const script = path.join(root,'.devflow','guards','codex.mjs').replaceAll('\\','/')
  if (/["$`%\r\n]/.test(script)) throw Error('Caminho incompatível com o shell')
  const command = 'node "'+script+'"'
  if (!list.some(g=>g.hooks.some(h=>h.command===command))) {
    list.push({matcher:'.*',hooks:[{type:'command',command}]})
    files.set(hook,Buffer.from(JSON.stringify(config,null,2)+'\n'))
  }
}
if (target === 'opencode') {
  const relative = globalV2 ? '..' : '../..'
  files.set('.opencode/plugins/devflow.js',Buffer.from("export { default } from '"+relative+"/.devflow/guards/opencode-v2.mjs'\n"))
  copy('agents/devflow.md','.opencode/agents/devflow.md')
  for (const [name,{description,system,model,permissions}] of Object.entries(openCodeAgents(readConfig(),true))) {
    const lines=['---','description: '+JSON.stringify(description),'mode: subagent']
    if(model) lines.push('model: '+JSON.stringify(model))
    lines.push('permissions:')
    for(const p of permissions) lines.push('  - action: '+JSON.stringify(p.action),'    resource: '+JSON.stringify(p.resource),'    effect: '+p.effect)
    lines.push('---','',system,'')
    files.set('.opencode/agents/'+name+'.md',Buffer.from(lines.join('\n')))
  }
} else if (target !== 'codex') {
  copy('plugins/devflow/skills/devflow/scripts/roles.mjs','.devflow/skills/devflow/scripts/roles.mjs')
  copy('plugins/devflow/skills/devflow/scripts/models.mjs','.devflow/skills/devflow/scripts/models.mjs')
  copy('agents/devflow.md','.opencode/agents/devflow.md')
  files.set('.opencode/plugins/devflow.js',Buffer.from("export { DevFlow } from '../../.devflow/guards/opencode.mjs'\n"))
}
if (globalV2) {
  for (const [file,data] of [...files]) {
    if (file.replaceAll('\\','/').startsWith('.opencode/')) {
      files.delete(file)
      files.set(file.slice('.opencode/'.length),data)
    }
  }
}
for (const [file,data] of files) {
  const dst = path.join(root,file)
  for(let p=dst;p!==root;p=path.dirname(p))
    if(fs.lstatSync(p,{throwIfNoEntry:false})?.isSymbolicLink()) throw Error('Link encontrado: '+p)
  if (file!=='.codex/hooks.json' && fs.existsSync(dst) && !fs.readFileSync(dst).equals(data))
    throw Error('Conflito, preserve ou mova antes de instalar: '+dst)
}
for (const [file,data] of files) {
  const dst = path.join(root,file)
  fs.mkdirSync(path.dirname(dst),{recursive:true})
  fs.writeFileSync(dst,data)
}
console.log('DevFlow instalado em '+root+' ('+target+'). Revise os hooks antes de ativar.')
