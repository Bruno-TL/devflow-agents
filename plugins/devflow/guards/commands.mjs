import { parse } from './po-guards.mjs'

// Vêm antes do comando de verdade. As opções da segunda lista levam um valor separado.
const PREFIX = new Set(['sudo','command','exec','nohup','time','env','timeout','nice','setsid','stdbuf','if','then','do','else','while','until','!','{'])
const PREFIX_VALUE = /^-[ugCshpk]$/
const XARGS_VALUE = /^-[InPLdsEa]$/
const DURATION = /^\d+(\.\d+)?[smhd]?$/
const ASSIGN = /^\w+=/
const base = word => word.replace(/^.*[\\/]/,'').replace(/\.exe$/i,'').toLowerCase()

export const isShell = name => /^(ba|z|da|k)?sh$/.test(name)
export const script = args => {
  const i = args.findIndex(a=>/^-[a-z]*c$/.test(a))
  return i < 0 ? undefined : args[i+1] ?? ''
}

const skip = (words,i,value) => {
  while (words[i]?.startsWith('-')) i += value.test(words[i]) ? 2 : 1
  return i
}

function* read(words) {
  let i = 0
  for (;;) {
    if (ASSIGN.test(words[i] ?? '')) yield {name:'',args:[words[i++]]}
    // command -v só pergunta onde o programa está.
    else if (PREFIX.has(words[i]) && !(words[i] === 'command' && /^-[vV]$/.test(words[i+1]))) {
      i = skip(words,i+1,PREFIX_VALUE)
      if (DURATION.test(words[i] ?? '')) i++
    } else break
  }
  if (words[i] === undefined) return
  const name = base(words[i]), args = words.slice(i+1)
  yield {name,args}
  if (isShell(name)) yield* commands(script(args) ?? '')
  else if (name === 'eval') yield* commands(args.join(' '))
  else if (name === 'xargs' || name === 'parallel') yield* read(args.slice(skip(args,0,XARGS_VALUE)))
  else if (name === 'find') for (const [n,a] of args.entries()) if (/^-(exec|ok)(dir)?$/.test(a)) yield* read(args.slice(n+1))
}

// Opções com que o git executa um comando recebido como texto.
export const gitRuns = args => args.some(a=>/^(foreach|-x|--exec(=.*)?|core\.sshcommand=.*|alias\..*)$/is.test(a))

const HEREDOC = /(?<!<)<<-?[ \t]*(['"]?)([\w.-]+)\1([^\n]*)\n([\s\S]*?\n)??[ \t]*\2(?=\n|$)/g
const WRITERS = new Set(['cat','tee','git','gh'])
// Tira o texto de heredoc que só vai para arquivo ou mensagem. Na dúvida, mantém, e ele é lido como comandos.
const withoutText = cmd => cmd.replace(HEREDOC,(all,quote,_,rest,body='',at)=>{
  const start = cmd.slice(0,at).split(/&&|\|\||[;|\n]/).at(-1)
  const heads = [...start.matchAll(/(?:^|\$\(|[<>]\(|`)\s*([^\s(`]*)/g)].map(m=>m[1])
  const text = heads.every(h=>WRITERS.has(h)) && !gitRuns(start.split(/\s+/)) && /^[^|(<`]*$/.test(rest) && (quote || !/\$\(|`/.test(body))
  return text ? rest : all
})
// As barras de um caminho do Windows sumiriam na leitura, junto com o nome do programa.
const withoutDrive = cmd => cmd.replace(/\b[a-z]:\\(?:[^"'\\\n;&|]+\\)*(?=[\w-]+\.exe\b)/gi,'')

// Os comandos que o shell vai executar, inclusive dentro de bash -c, eval, $(...) e crases.
export function commands(cmd) {
  const found = []
  for (const {words} of parse(withoutDrive(withoutText(cmd)))) {
    found.push(...read(words))
    for (const word of words) {
      const at = word.search(/\$\(|`/)
      if (at >= 0) found.push(...commands(word.slice(at+(word[at] === '`' ? 1 : 2))))
    }
  }
  return found
}
