import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseConfig, qaTargets, projectDocs } from './projects.mjs'
import { poWrite, poMcp, poBash, isSigned, bashTargets } from './po-guards.mjs'
import { qaWrite, qaMcp, qaBash, qaTool } from './qa-guards.mjs'
import { isSecretFile, readsSecret, secretLiteral, tokenIn } from './secrets.mjs'
import { outbound, sendBlocked, sendRule } from './connectors.mjs'
import { KEY_PATH, isDelete, MCP_DELETE } from './shell.mjs'
import { classify, sshAccess, worstTarget } from './remote.mjs'
import { hcAccess } from './hc.mjs'

const norm = s => s.replaceAll('\\','/').replace(/^([A-Za-z]):\//, (_,drive)=>'/'+drive.toLowerCase()+'/')
const inside = (p,root) => p === root || p.startsWith(root+'/')
const block = reason => ({ask:false,reason})
const confirm = reason => ({ask:true,reason})
const manual = block('Ação restrita. Solicite execução manual ao usuário.')
const deletion = confirm('Exclusão: precisa da confirmação do usuário.')
const secret = confirm('Arquivo de segredos: precisa da confirmação do usuário.')
const access = (what,{kind,env}) => kind === 'restricted' ? confirm(what+' para '+env+': precisa da permissão do usuário.') :
  kind === 'unknown' ? confirm(what+': ambiente não reconhecido. Precisa da permissão do usuário.') : undefined
const verdict = v => v ? {ask:v.decision === 'ask',reason:v.reason} : undefined
// Proibição vence confirmação: liberar uma parte não pode liberar o resto.
const worst = list => list.find(v=>v && !v.ask) || list.find(Boolean) || undefined
// O agente não pode fabricar a própria liberação (release.mjs).
const RELEASES = /\.devflow\b[\s\S]*liberacoes/
const FORGE = /\bnode\b[\s\S]*\brelease(-mcp)?\.mjs(?![\w.])/

export const check = (...args) => decide(...args)?.reason

export function decide(tool, args, cwd=process.cwd(), base=os.homedir()) {
  const home = norm(base)
  const config = path.join(base,'system-design','devflow.json')
  const raw = fs.existsSync(config) ? JSON.parse(fs.readFileSync(config,'utf8').replace(/^\uFEFF/,'')) : {version:1,projects:[]}
  for (const p of raw.projects ?? []) p.path = norm(p.path)
  for (const map of [raw.qa?.cypress,raw.qa?.postman])
    for (const key in map) map[key] = norm(map[key])
  const cfg = parseConfig(JSON.stringify(raw))
  if (!cfg) return block('Configuração DevFlow inválida.')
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
    if (KEY_PATH.test(p) || RELEASES.test(p)) return manual
    const asks = isSecretFile(p) && secret
    if (!write) return asks || undefined
    if (!asks && (secretLiteral(content,p) || tokenIn(content))) return block('Credencial detectada.')
    if (/\/docs\/superpowers\/(specs|plans|sdd)\//.test(p) &&
        ![home+'/docs/superpowers',...projectDocs(cfg)].some(root=>inside(p,root))) return block('Use a pasta de documentos configurada.')
    if (!restricted) return asks || undefined
    if (p === norm(config)) return manual
    if (/\.md$/i.test(p) && fs.existsSync(abs) && isSigned(fs.readFileSync(abs,'utf8'))) return block('Documento assinado. Crie uma nova versão.')
    return worst([asks,verdict(qa ? qaWrite(p,home,targets,content) : poWrite(p,home))])
  }
  if (name === 'apply_patch') {
    const patch = args.command ?? args.patchText ?? args.patch ?? ''
    const files = [...patch.matchAll(/^\*\*\* (Add File|Update File|Delete File|Move to): (.+)$/gm)]
    if (!files.length) return manual
    return worst(files.flatMap((f,i)=>{
      const body = patch.slice(f.index,files[i+1]?.index).split('\n').filter(l=>l.startsWith('+')).map(l=>l.slice(1)).join('\n')
      return [f[1] === 'Delete File' && deletion,inspect(f[2].trim(),body)]
    }))
  }
  if (['read','write','edit','multiedit','notebookedit'].includes(name))
    return inspect(args.filePath ?? args.file_path ?? args.notebook_path ?? args.path,args.content ?? args.newString ?? args.new_string ?? args.new_source ?? JSON.stringify(args.edits ?? []),name !== 'read')
  if (['bash','shell','powershell','exec_command'].includes(name)) {
    const cmd = args.command ?? args.cmd
    if (!cmd) return manual
    const ssh = sshAccess(cmd), hc = hcAccess(cmd)
    if (restricted && (hc.acts || hc.hosts.length)) return manual
    // A chave usada na conexão (-i) é aceita uma vez: outra menção à mesma chave continua bloqueada.
    const rest = (ssh?.keys ?? []).filter(key=>!/\$\(|`/.test(key)).reduce((text,key)=>text.replace(key,()=>''),cmd)
    if (ssh && (restricted || ssh.kind === 'forbidden') || KEY_PATH.test(rest) || RELEASES.test(cmd) || FORGE.test(cmd) || tokenIn(cmd)) return manual
    const deletes = isDelete(cmd) || /\b(remove-item|del|erase|rd)\s/i.test(cmd)
    const reads = readsSecret(cmd) || /\b(Get-Content|gc|type)\s.*(\.env\b|credentials\.json|auth\.json)/i.test(cmd)
    const inner = [...ssh?.inner ?? [],...hc.inner].map(command=>decide('bash',{command},cwd,base))
    const found = [hc.deny && block(hc.deny),ssh && access('SSH',ssh),access('Herdr em outra máquina',worstTarget(hc.hosts.map(classify))),
      hc.ask && confirm(hc.ask),...inner,...hc.files.map(f=>inspect(f.path,'',f.write)),deletes && deletion,reads && secret]
    if (!restricted) return worst(found)
    if (deletes && /devflow\.json/i.test(cmd)) return manual
    if (/devflow\.json.*>|>.*devflow\.json|\b(set-content|out-file|add-content|move-item|copy-item|new-item|rename-item)\b|\b(remove-item|del|erase|rd)\s/i.test(cmd)) return manual
    for (const file of bashTargets(cmd,dir,home)) {
      if (/devflow\.json$/i.test(file)) return manual
      found.push(inspect(file,''))
    }
    return worst([...found,verdict(qa ? qaBash(cmd,dir,home,paths,targets) : poBash(cmd,dir,home,paths))])
  }
  const mcp = name.startsWith('mcp__') ? tool : 'mcp__'+tool.replace('_','__')
  if (outbound(mcp) && sendBlocked(dir,paths.slice(0,-1),sendRule(cfg))) return block('Projeto sem destino autorizado.')
  return worst([
    MCP_DELETE.test(mcp) && deletion,
    qa && verdict(qaTool(/webfetch|browser|chrome/i.test(tool)?'WebFetch':mcp,args,targets)),
    qa && verdict(qaMcp(mcp)),
    po && verdict(poMcp(mcp))
  ])
}
