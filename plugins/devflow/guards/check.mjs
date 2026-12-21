import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseConfig, qaTargets, projectDocs } from './projects.mjs'
import { poWrite, poMcp, poBash, isSigned, bashTargets } from './po-guards.mjs'
import { qaWrite, qaMcp, qaBash, qaTool } from './qa-guards.mjs'
import { isSecretFile, readsSecret, secretLiteral, tokenIn } from './secrets.mjs'
import { outbound, sendBlocked, sendRule } from './connectors.mjs'
import { SSH_CMD, RSYNC_REMOTE, KEY_PATH, isDelete, MCP_DELETE } from './shell.mjs'

const norm = s => s.replaceAll('\\','/').replace(/^([A-Za-z]):\//, (_,drive)=>'/'+drive.toLowerCase()+'/')
const manual = 'Ação restrita. Solicite execução manual ao usuário.'
const inside = (p,root) => p === root || p.startsWith(root+'/')

export function check(tool, args, cwd=process.cwd(), base=os.homedir()) {
  const home = norm(base)
  const config = path.join(base,'system-design','devflow.json')
  const raw = fs.existsSync(config) ? JSON.parse(fs.readFileSync(config,'utf8').replace(/^\uFEFF/,'')) : {version:1,projects:[]}
  for (const p of raw.projects ?? []) p.path = norm(p.path)
  for (const map of [raw.qa?.cypress,raw.qa?.postman])
    for (const key in map) map[key] = norm(map[key])
  const cfg = parseConfig(JSON.stringify(raw))
  if (!cfg) return 'Configuração DevFlow inválida.'
  const qa = cfg.mode === 'qa', po = cfg.mode === 'po'
  const targets = qaTargets(cfg)
  const dir = norm(cwd)
  const paths = [...cfg.projects.map(p=>p.path),dir]
  const restricted = qa || po
  const name = tool.toLowerCase()
  const inspect = (file, content, write=true) => {
    if (!file) return manual
    const abs = path.resolve(cwd,file.replace(/^~(?=[/\\])/,base))
    const p = norm(abs)
    if (KEY_PATH.test(p) || isSecretFile(p)) return manual
    if (!write) return
    if (secretLiteral(content,p) || tokenIn(content)) return 'Credencial detectada.'
    if (/\/docs\/superpowers\/(specs|plans|sdd)\//.test(p) &&
        ![home+'/docs/superpowers',...projectDocs(cfg)].some(root=>inside(p,root))) return 'Use a pasta de documentos configurada.'
    if (!restricted) return
    if (p === norm(config)) return manual
    if (/\.md$/i.test(p) && fs.existsSync(abs) && isSigned(fs.readFileSync(abs,'utf8'))) return 'Documento assinado. Crie uma nova versão.'
    return (qa ? qaWrite(p,home,targets,content) : poWrite(p,home))?.reason
  }
  if (name === 'apply_patch') {
    const patch = args.command ?? args.patchText ?? args.patch ?? ''
    const files = [...patch.matchAll(/^\*\*\* (Add File|Update File|Delete File|Move to): (.+)$/gm)]
    if (!files.length) return manual
    for (const [i,f] of files.entries()) {
      if (f[1] === 'Delete File') return manual
      const body = patch.slice(f.index,files[i+1]?.index).split('\n').filter(l=>l.startsWith('+')).map(l=>l.slice(1)).join('\n')
      const reason = inspect(f[2].trim(),body)
      if (reason) return reason
    }
    return
  }
  if (['read','write','edit','multiedit','notebookedit'].includes(name))
    return inspect(args.filePath ?? args.file_path ?? args.notebook_path ?? args.path,args.content ?? args.newString ?? args.new_string ?? args.new_source ?? JSON.stringify(args.edits ?? []),name !== 'read')
  if (['bash','shell','powershell','exec_command'].includes(name)) {
    const cmd = args.command ?? args.cmd
    if (!cmd || SSH_CMD.test(cmd) || RSYNC_REMOTE.test(cmd) || KEY_PATH.test(cmd) || isDelete(cmd) ||
        /\b(remove-item|del|erase|rd|ssh\.exe|scp\.exe)\s/i.test(cmd) ||
        readsSecret(cmd) || tokenIn(cmd) || /\b(Get-Content|gc|type)\s.*(\.env\b|credentials\.json|auth\.json)/i.test(cmd)) return manual
    if (!restricted) return
    if (/devflow\.json.*>|>.*devflow\.json|\b(set-content|out-file|add-content|move-item|copy-item|new-item|rename-item)\b/i.test(cmd)) return manual
    for (const file of bashTargets(cmd,dir,home)) {
      if (/devflow\.json$/i.test(file)) return manual
      const reason = inspect(file,'')
      if (reason) return reason
    }
    return (qa ? qaBash(cmd,dir,home,paths,targets) : poBash(cmd,dir,home,paths))?.reason
  }
  const mcp = name.startsWith('mcp__') ? tool : 'mcp__'+tool.replace('_','__')
  if (MCP_DELETE.test(mcp)) return manual
  if (outbound(mcp) && sendBlocked(dir,paths.slice(0,-1),sendRule(cfg))) return 'Projeto sem destino autorizado.'
  if (qa) return (qaTool(/webfetch|browser|chrome/i.test(tool)?'WebFetch':mcp,args,targets) || qaMcp(mcp))?.reason
  if (po) return poMcp(mcp)?.reason
}
