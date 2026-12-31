import { commands, gitRuns, isShell, script } from './commands.mjs'
import { SSH_CMD } from './shell.mjs'

const FORBIDDEN = new Set(['ssh-add','ssh-copy-id','sshpass'])
// Opções que levam valor, por programa.
const VALUES = {
  ssh:'BbcDEeFIiJLlmOopQRSWw', autossh:'BbcDEeFIiJLlMmOopQRSWw', mosh:'p',
  scp:'cDFiJloPSX', sftp:'BbcDFiJloPRSsX', rsync:'efMTB'
}
const ENVS = {
  'produção':['prod','production','producao','prd'],
  'homologação':['homolog','homologacao','hml','hmg'],
  staging:['staging','stage','stg']
}
const LOCAL = ['dev','local','docker','vagrant']
const REMOTE_PATH = /^([a-z]+:\/\/|([^/\s]*@)?(\[[^\]]+\]|[^:/\s]+):)/i
// Só procuram ou guardam texto: citar um comando neles não o executa. O que o hc executa é lido em hc.mjs.
const TEXT = new Set(['grep','egrep','fgrep','rg','ag','git','gh','hc','herdr-core'])
const RANK = ['local','unknown','restricted']
const words = text => text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().split(/[^a-z]+/)

// Sem cadastro de servidores: só o nome escrito no comando diz o ambiente.
export function classify(target) {
  const bare = target.replace(/^[a-z]+:\/\//i,'').replace(/\/.*$/,'')
  const at = bare.lastIndexOf('@')
  const address = bare.slice(at+1)
  const host = (/^\[([^\]]*)/.exec(address)?.[1] ?? (address.split(':').length === 2 ? address.split(':')[0] : address)).toLowerCase()
  const all = words(bare)
  for (const [env,names] of Object.entries(ENVS)) if (names.some(n=>all.includes(n))) return {kind:'restricted',env}
  if (!host || /[$`{*]/.test(bare)) return {kind:'unknown'}
  if (/^(localhost|::1|127\.[\d.]+|host\.docker\.internal)$|\.(local|localhost|test)$/.test(host)) return {kind:'local'}
  // O último rótulo é o domínio público (loja.dev), não o ambiente.
  const inner = host.includes('.') ? host.slice(0,host.lastIndexOf('.')) : host
  return {kind:words(inner).some(w=>LOCAL.includes(w)) ? 'local' : 'unknown'}
}

export const worstTarget = list => list.reduce((a,b)=>RANK.indexOf(b.kind) > RANK.indexOf(a.kind) ? b : a,{kind:'local'})

function readArgs(name,args) {
  const found = {free:[],targets:[],keys:[],rest:[],info:false}
  const nested = text => {
    const [first] = commands(text)
    if (!first) return
    const { targets, keys } = readArgs('ssh',first.args)
    found.targets.push(...targets)
    found.keys.push(...keys)
  }
  // O túnel só conta quando cita um ambiente: -L 8080:localhost:80 é rotina.
  const tunnel = value => { if (classify(value).kind === 'restricted') found.targets.push(value) }
  const option = (letter,value='') => {
    if (letter === 'J') found.targets.push(...value.split(','))
    else if (letter === 'W') found.targets.push(value)
    else if (letter === 'L' || letter === 'R') tunnel(value)
    else if (letter === 'l') found.user = value
    else if (letter === 'i') found.keys.push(value)
    else if (letter === 'o') {
      const [,key='',set=''] = /^\s*(\w+)\s*[=\s]\s*(.*)$/.exec(value) ?? []
      const k = key.toLowerCase()
      if (k === 'proxyjump') found.targets.push(...set.split(','))
      else if (k === 'localforward' || k === 'remoteforward') tunnel(set)
      else if (k === 'hostname') found.targets.push(set)
      else if (k === 'user') found.user = set
      else if (k === 'identityfile') found.keys.push(set)
      else if (k === 'proxycommand') found.targets.push('')
    }
  }
  const single = !['scp','rsync'].includes(name)
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a.startsWith('--') && a.length > 2) {
      const [,key,value] = /^--(rsh|ssh)(?:=(.*))?$/s.exec(a) ?? []
      if (key) nested(value ?? args[++i] ?? '')
    } else if (/^-[^-]/.test(a)) {
      for (let k = 1; k < a.length; k++) {
        if (name !== 'rsync' && /[VQ]/.test(a[k])) found.info = true
        if (!VALUES[name].includes(a[k])) continue
        const value = a.slice(k+1) || args[++i]
        if (name === 'rsync') { if (a[k] === 'e') nested(value ?? '') }
        else option(a[k],value)
        break
      }
    } else if (a !== '--') {
      if (single && found.free.length) {
        found.rest = args.slice(i)
        break
      }
      found.free.push(a)
    }
  }
  return found
}

function access(name,args) {
  const { free, targets, keys, rest, info, user } = readArgs(name,args)
  const hosts = ['scp','rsync'].includes(name) ? free.filter(a=>REMOTE_PATH.test(a)) : free
  if (!hosts.length && (name === 'rsync' || info)) return
  if (!hosts.length) hosts.push('')
  const main = hosts.map(h=>user ? user+'@'+h.replace(/^[a-z]+:\/\//i,'') : h)
  const { kind, env } = worstTarget([...main,...targets].map(classify))
  return {kind,env,keys,inner:rest.length ? [rest.join(' ')] : []}
}

// Comando citado dentro de outro programa (python -c, echo ... | sh): não dá para ler o destino.
const quoted = word => {
  const text = word.replace(/^[\w.-]+=/,'')
  return /\s/.test(text) && SSH_CMD.test(text)
}
// Rede de segurança: acesso remoto depois de um programa que não conhecemos (ionice, flock, docker run, cmd.exe).
const HIDDEN = /\brsync\b[^;&|]*(-e\s*['"]?ssh|\s[\w.-]+@?[\w.-]+:)|\b(ssh|scp|sftp)\.exe\s/i

export function sshAccess(cmd) {
  const all = commands(cmd)
  if (all.some(c=>FORBIDDEN.has(c.name))) return {kind:'forbidden',inner:[],keys:[]}
  const piped = all.some(c=>isShell(c.name) && script(c.args) === undefined && c.args.every(a=>a.startsWith('-')))
  const found = []
  for (const {name,args} of all) {
    if (Object.hasOwn(VALUES,name)) found.push(access(name,args))
    else if (name !== 'eval' && !(isShell(name) && script(args) !== undefined) && (piped || !TEXT.has(name) || name === 'git' && gitRuns(args)) &&
        ([name,...args].some(quoted) || HIDDEN.test([name,...args].join(' '))))
      found.push({kind:'unknown',inner:[],keys:[]})
  }
  const hits = found.filter(Boolean)
  if (!hits.length) return
  return {...worstTarget(hits),inner:hits.flatMap(h=>h.inner),keys:hits.flatMap(h=>h.keys)}
}
