import { commands } from './commands.mjs'

const VALUE = new Set(['--name','--cwd','--on','--label','--parent','--timeout','--if','--output','--lines','--via','--old','--new','--offset','--limit'])
const TERMINAL = new Set(['get','attach','read','kill','rm','label','keep','send','keys','interrupt','wait','put'])
const quote = word => /^[\w@%+=:,./~-]+$/.test(word) ? word : "'"+word.replaceAll("'",`'\\''`)+"'"

// stop: em run e exec, tudo depois do primeiro argumento livre pertence ao programa.
function split(args,stop) {
  const flags = new Map(), free = []
  for (let i = 0; i < args.length; i++) {
    const [flag,...value] = args[i].split('=')
    if (args[i] === '--') return {flags,free:[...free,...args.slice(i+1)]}
    if (!flag.startsWith('-')) {
      if (stop) return {flags,free:args.slice(i)}
      free.push(args[i])
    } else flags.set(flag,value.length ? value.join('=') : VALUE.has(flag) ? args[++i] ?? '' : true)
  }
  return {flags,free}
}

// O que os comandos hc fazem. O Herdr roda programas, digita em terminais e alcança outras máquinas:
// sem isto, serviria para contornar as outras travas.
export function hcAccess(cmd) {
  const out = {hosts:[],inner:[],files:[],acts:false}
  for (const {name,args} of commands(cmd)) {
    if (name !== 'hc' && name !== 'herdr-core') continue
    const at = args.findIndex(a=>!a.startsWith('-'))
    if (at < 0) continue
    const sub = args[at]
    const { flags, free } = split(args.slice(at+1),sub === 'run' || sub === 'exec')
    const [first='',second=''] = free
    if (flags.has('--on')) out.hosts.push(flags.get('--on'))
    if (TERMINAL.has(sub) && first.includes('/')) out.hosts.push(first.split('/')[0])
    if (['run','exec','send','keys','connect','put'].includes(sub) || sub === 'file' && first !== 'read') out.acts = true
    if (sub === 'run' || sub === 'exec') {
      if (free.length) out.inner.push(free.length === 1 ? first : free.map(quote).join(' '))
    } else if (sub === 'send') {
      if (args.includes('--force')) out.deny = 'hc send --force responderia a uma permissão no lugar do usuário.'
      if (second) out.inner.push(second)
    } else if (sub === 'keys') out.ask = 'hc keys pode responder a uma pergunta de outra sessão: precisa da permissão do usuário.'
    else if (sub === 'connect') out.ask = 'hc connect dá acesso direto à API do Herdr: precisa da permissão do usuário.'
    else if (sub === 'server' && /^(stop|restart)$/.test(first)) out.ask = 'hc server '+first+' afeta todos os terminais: precisa da permissão do usuário.'
    else if (sub === 'machine' && /^(add|login|update)$/.test(first)) {
      out.hosts.push(flags.has('--via') ? '' : second)
      if (flags.has('--via')) out.inner.push(flags.get('--via'))
    } else if (!flags.has('--on') && sub === 'file' && second) out.files.push({path:second,write:first !== 'read'})
    else if (sub === 'put' && second) out.files.push({path:second,write:false})
  }
  return out
}
