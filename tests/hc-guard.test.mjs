import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { decide } from '../plugins/devflow/guards/check.mjs'

const home = fs.mkdtempSync(path.join(os.tmpdir(),'devflow hc '))
const root = path.join(home,'project')
fs.mkdirSync(path.join(home,'system-design'))
fs.mkdirSync(root)
test.after(()=>fs.rmSync(home,{recursive:true,force:true}))
const run = (mode,command)=>{
  fs.writeFileSync(path.join(home,'system-design/devflow.json'),JSON.stringify({version:1,mode,projects:[{name:'shop',path:root}]}))
  return decide('Bash',{command},root,home)
}

for (const [mode,command,ask,reason=/./] of [
  ['dev','hc run rm -rf dist',true,/Exclusão/],
  ['dev','hc run "cd app && rm -rf dist"',true,/Exclusão/],
  ['dev',"hc run -- bash -c 'rm -rf dist'",true,/Exclusão/],
  ['dev','hc run --bg --name x --cwd /tmp ssh prod',true,/produção/],
  ['dev','hc run "ssh prod"',true,/produção/],
  ['dev','hc run cat .env',true,/segredos/],
  ['dev','hc send t3 "rm -rf dist"',true,/Exclusão/],
  ['dev','hc exec --on prod-1 "uptime"',true,/produção/],
  ['dev','hc exec --on=prod-1 uptime',true,/produção/],
  ['dev','hc read vps/t7',true,/não reconhecido/],
  ['dev','hc machine add deploy@hml',true,/homologação/],
  ['dev',"hc machine add --via 'fly ssh console' --name x",true,/não reconhecido/],
  ['dev','hc machine login prod',true,/produção/],
  ['dev','hc keys t3 enter',true,/responder/],
  ['dev','hc server restart',true,/terminais/],
  ['dev','echo x | hc connect',true,/API/],
  ['dev','hc file read .env',true,/segredos/],
  ['dev','hc file read ~/.ssh/config',false],
  ['dev','hc send --force t3 oi',false,/usuário/],
  ['dev','hc send t3 oi --force',false,/usuário/],
  ['dev','bash -c "hc send --force t3 oi"',false,/usuário/],
  ['dev','/home/u/.local/bin/hc send --force t3 oi',false,/usuário/],
  ['po','hc run ls',false],
  ['po','hc send t3 oi',false],
  ['po','hc file write src/a.js',false],
  ['qa','hc keys t3 enter',false],
  ['qa','hc read vps/t7',false]
]) test(`${mode} ${command} -> ${ask}`,()=>{
  const v = run(mode,command)
  assert.equal(v?.ask,ask)
  assert.match(v.reason,reason)
})

for (const [mode,command] of [
  ['dev','hc'],
  ['dev','hc ls'],
  ['dev','hc run --bg --name web npm run dev'],
  ['dev','hc run "ssh dev uptime"'],
  ['dev','hc send planner "Leia /tmp/02.md"'],
  ['dev','hc send --wait --timeout 3600 planner "Leia /tmp/02.md"'],
  ['dev','hc exec --on dev uptime'],
  ['dev','hc machine ls'],
  ['dev','hc kill t3; hc rm t3'],
  ['dev','hc server status'],
  ['dev','hc file read README.md'],
  ['dev','grep -rn "hc send --force" .'],
  ['po','hc ls'],
  ['qa','hc read t3 --lines 40']
]) test(`${mode} ${command} passa`,()=>assert.equal(run(mode,command),undefined))
