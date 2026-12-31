import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { check, decide } from '../plugins/devflow/guards/check.mjs'

const home = fs.mkdtempSync(path.join(os.tmpdir(),'devflow release '))
const root = path.join(home,'project')
fs.mkdirSync(path.join(home,'system-design'))
fs.mkdirSync(root)
test.after(()=>fs.rmSync(home,{recursive:true,force:true}))
const config = (mode,extra={})=>fs.writeFileSync(path.join(home,'system-design/devflow.json'),JSON.stringify({
  version:1,mode,projects:[{name:'shop',path:root}],
  qa:{envs:{shop:{production:'https://prod.example',staging:'https://stage.example'}},cypress:{shop:path.join(root,'cypress')}},...extra
}))
const bash = command=>['Bash',{command}]
const button = true, blocked = false
for (const [mode,[tool,args],expected] of [
  ['dev',bash('git status'),undefined],
  ['dev',bash('rm -rf dist'),button],
  ['dev',bash('git push origin --delete old'),button],
  ['dev',bash('Remove-Item dist'),button],
  ['dev',bash('cat .env'),button],
  ['dev',['read',{filePath:'.env'}],button],
  ['dev',['write',{filePath:'.env',content:'A=1'}],button],
  ['dev',['mcp__notes__delete_page',{id:1}],button],
  ['dev',['apply_patch',{command:'*** Delete File: old.js'}],button],
  ['po',bash('rm ~/docs/po/old.md'),button],
  ['po',['mcp__atlassian__editJiraIssue',{}],button],
  ['qa',bash('npm test'),button],
  ['dev',bash('ssh user@host'),button],
  ['dev',bash('rm -rf dist && ssh user@host'),button],
  ['dev',bash('scp.exe a b'),button],
  ['dev',bash('ssh-add'),blocked],
  ['dev',bash('cat ~/.ssh/config'),blocked],
  ['dev',bash('rm dist; echo ghp_'+'a'.repeat(36)),blocked],
  ['dev',['read',{filePath:'server.pem'}],blocked],
  ['dev',['write',{filePath:'src/app.js',content:'const password = "supersecret12345"'}],blocked],
  ['dev',['write',{filePath:'other/docs/superpowers/plans/a.md',content:'x'}],blocked],
  ['dev',['apply_patch',{command:'*** Delete File: old.js\n*** Update File: a.js\n+const token = "supersecret12345"'}],blocked],
  ['po',bash('rm src/app.js'),blocked],
  ['po',bash('find . -name x -delete'),blocked],
  ['po',bash('shred src/app.js'),blocked],
  ['po',bash('ls | xargs rm'),blocked],
  ['po',bash('rm -rf ..'),blocked],
  ['po',bash('Remove-Item src'),blocked],
  ['po',bash('del src'),blocked],
  ['po',bash('rm ~/system-design/devflow.json'),blocked],
  ['po',bash('rm ~/docs/po/a.md; rm src/app.js'),blocked],
  ['po',['apply_patch',{command:'*** Delete File: old.js'}],blocked],
  ['po',['write',{filePath:'.env',content:'A=1'}],blocked],
  ['po',['mcp__github__delete_file',{}],blocked],
  ['qa',bash('npm test && git push'),blocked],
  ['qa',bash('rm x && psql shop'),blocked],
  ['qa',['mcp__postgres__delete_row',{}],blocked],
  ['dev',bash('cp a ~/.devflow/liberacoes/a.json'),blocked],
  ['dev',bash('cd ~/.devflow && cp /tmp/a.json liberacoes/'),blocked],
  ['dev',bash('cat respostas | node /x/devflow/guards/release-mcp.mjs'),blocked],
  ['dev',bash(`node -e "import('/x/guards/release.mjs').then(r=>r.approve('a'))"`),blocked],
  ['dev',bash('node --test tests/release.test.mjs && cat guards/release.mjs.md'),undefined],
  ['dev',['write',{filePath:path.join(home,'.devflow/liberacoes/a.json'),content:'{}'}],blocked]
]) test(`${mode} ${tool} ${JSON.stringify(args)} -> ${expected}`,()=>{
  config(mode)
  assert.equal(decide(tool,args,root,home)?.ask,expected)
})
test('exclusão por conector sem destino autorizado e configuração inválida continuam bloqueadas',()=>{
  config('dev',{connectors:{}})
  assert.equal(decide('mcp__slack__send_message',{},root,home).ask,false)
  config('dev',{version:99})
  assert.equal(decide('Bash',{command:'rm x'},root,home).ask,false)
})
test('check devolve o motivo, com ou sem botão',()=>{
  config('dev')
  assert.match(check('Bash',{command:'rm x'},root,home),/confirmação/)
  assert.equal(check('Bash',{command:'ls'},root,home),undefined)
})
