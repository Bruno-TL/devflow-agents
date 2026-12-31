import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// Liberação de uso único para clientes sem pergunta nativa no hook (Codex).
const TTL = 10 * 60_000
const folder = home => path.join(home,'.devflow','liberacoes')
const place = (id,home) => /^[0-9a-f]{32}$/.test(id ?? '') ? path.join(folder(home),id+'.json') : undefined
const idOf = e => crypto.createHash('sha256').update(JSON.stringify([e.tool_name,e.tool_input,e.cwd,e.session_id])).digest('hex').slice(0,32)
const save = (file,data) => {
  const tmp = file+'.'+process.pid
  fs.writeFileSync(tmp,JSON.stringify(data),{mode:0o600})
  fs.renameSync(tmp,file)
}
const load = (id,home) => {
  const file = place(id,home)
  if (!file) return
  try {
    const data = JSON.parse(fs.readFileSync(file,'utf8'))
    if (Date.now()-data.at < TTL) return data
  } catch {}
}

// Sem o conteúdo dos arquivos: um patch em .env pode ter segredo.
export function summary(tool,input) {
  const command = input?.command ?? input?.cmd ?? input?.patchText ?? input?.patch
  if (/patch/i.test(tool)) return (String(command).match(/^\*\*\* (Add File|Update File|Delete File|Move to): .+$/gm) ?? []).join('\n')
  const file = input?.filePath ?? input?.file_path ?? input?.path
  return command ?? (file ? tool+' '+file : tool+' '+JSON.stringify(input))
}

export function request(event,reason,home=os.homedir()) {
  const text = summary(event.tool_name,event.tool_input)
  if (!text || text.length > 4000) return // não cabe inteiro na janela: segue manual
  const id = idOf(event)
  fs.mkdirSync(folder(home),{recursive:true,mode:0o700})
  for (const name of fs.readdirSync(folder(home)))
    if (!load(name.slice(0,32),home)) fs.rmSync(path.join(folder(home),name),{force:true})
  save(place(id,home),{summary:text,reason,cwd:event.cwd,at:Date.now(),approved:false})
  return id
}

export function pending(id,home=os.homedir()) {
  const data = load(id,home)
  return data?.approved === false ? data : undefined
}

export function approve(id,home=os.homedir()) {
  const data = pending(id,home)
  if (!data) return false
  save(place(id,home),{...data,at:Date.now(),approved:true})
  return true
}

export function refuse(id,home=os.homedir()) {
  if (place(id,home)) fs.rmSync(place(id,home),{force:true})
}

// Quem conseguir remover o arquivo usa a liberação: duas chamadas ao mesmo tempo não passam.
export function consume(event,home=os.homedir()) {
  const id = idOf(event)
  if (load(id,home)?.approved !== true) return false
  try {
    fs.unlinkSync(place(id,home))
    return true
  } catch {
    return false
  }
}
