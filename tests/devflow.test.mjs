import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { check } from '../plugins/devflow/guards/check.mjs'

const home = fs.mkdtempSync(path.join(os.tmpdir(),'devflow test '))
const cfg = path.join(home,'system-design/devflow.json')
const root = path.join(home,'project')
fs.mkdirSync(path.dirname(cfg))
fs.mkdirSync(root)
test.after(()=>fs.rmSync(home,{recursive:true,force:true}))
const config = mode=>fs.writeFileSync(cfg,JSON.stringify({
  version:1, mode,projects:[{name:'shop',path:root}],connectors:{},
  qa:{envs:{shop:{production:'https://prod.example',staging:'https://stage.example'}},
    cypress:{shop:path.join(root,'cypress')}}
}))
for (const [mode,tool,args,deny] of [
  ['dev','Bash',{command:'git status'},false],
  ['dev','Bash',{command:'rm -rf dist'},true],
  ['dev','Bash',{command:'ssh user@host'},true],
  ['dev','read',{filePath:'.env'},true],
  ['dev','read',{filePath:'.env.example'},false],
  ['dev','mcp__slack__send_message',{},true],
  ['dev','write',{filePath:'src/app.js',content:'const password = "supersecret12345"'},true],
  ['dev','apply_patch',{command:'*** Update File: index.js\n+ok'},false],
  ['po','apply_patch',{command:'*** Update File: index.js\n+ok'},true],
  ['po','write',{filePath:path.join(home,'docs/po/spec.md')},false],
  ['po','Bash',{command:'git push'},true],
  ['po','mcp__github__create_issue',{},true],
  ['qa','Bash',{command:'psql shop'},true],
  ['qa','webfetch',{url:'https://prod.example/shop'},true],
  ['qa','webfetch',{url:'https://stage.example/shop'},false],
  ['qa','edit',{filePath:'src/main.js'},true],
  ['qa','write',{filePath:'cypress/test.js',content:'pass'},false],
  ['qa','write',{filePath:'cypress/test.js',content:'https://prod.example'},true],
  ['qa','mcp__postgres__query',{},true],
  ['qa','apply_patch',{patchText:'*** Add File: cypress/test.js\n+ok\n*** Update File: src/main.js\n+x'},true]
]) test(mode+' '+tool+' '+JSON.stringify(args),()=>{
  config(mode)
  assert.equal(Boolean(check(tool,args,root,home)),deny)
})
const withProject = extra=>fs.writeFileSync(cfg,JSON.stringify({version:1,projects:[{name:'shop',path:root,...extra}]}))
const write = file=>check('write',{filePath:file,content:'ok'},root,home)
test('specs e planos vão para a pasta docs do projeto cadastrado',()=>{
  for (const extra of [{},{docs:{}},{docsInProject:true},{docsInProject:false},{docs:{dir:'docs',files:{'system-design':'docs/system-design.md'}}}]) {
    withProject(extra)
    for (const kind of ['specs','plans','sdd']) assert.equal(write(path.join(root,'docs/superpowers',kind,'a.md')),undefined)
    assert.equal(write(path.join(home,'docs/superpowers/plans/a.md')),undefined)
    assert.match(write(path.join(home,'other/docs/superpowers/plans/a.md')),/pasta de documentos/)
  }
  withProject({docs:{dir:'site/docs'}})
  assert.equal(write(path.join(root,'site/docs/superpowers/plans/a.md')),undefined)
  assert.match(write(path.join(root,'docs/superpowers/plans/a.md')),/pasta de documentos/)
})
test('docs inválido invalida a configuração',()=>{
  for (const docs of [null,[],'docs',{dir:''},{dir:'/docs'},{dir:'../docs'},{dir:'a/../b'},{dir:'docs/'},{dir:'.'},{dir:'a\\b'},{dir:'C:/docs'},
    {files:[]},{files:{database:'/x.md'}},{files:{database:'../x.md'}},{files:{database:1}},{files:{controller:'docs/controller.md'}}]) {
    withProject({docs})
    assert.match(write(path.join(root,'a.md')) ?? 'aceito',/inválida/,JSON.stringify(docs))
  }
})
test('preserva hooks existentes, instala duas vezes e executa os adaptadores',async()=>{
  config('dev')
  fs.mkdirSync(path.join(root,'.codex'))
  const hooks = path.join(root,'.codex/hooks.json')
  fs.writeFileSync(hooks,JSON.stringify({hooks:{Stop:[{matcher:'existing'}]}}))
  for(let i=0;i<2;i++){
    const result = spawnSync(process.execPath,['install.mjs',root],{encoding:'utf8'})
    assert.equal(result.status,0,result.stderr)
  }
  const {PreToolUse,Stop} = JSON.parse(fs.readFileSync(hooks)).hooks
  assert.equal(Stop[0].matcher,'existing')
  assert.equal(PreToolUse.length,1)
  const script = PreToolUse[0].hooks[0].command.split('"')[1]
  const result = spawnSync(process.execPath,[script],{
    input:JSON.stringify({tool_name:'Bash',tool_input:{command:'git reset --hard'},cwd:root}),
    env:{...process.env,HOME:home,USERPROFILE:home},encoding:'utf8'})
  assert.equal(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision,'deny')
  const { DevFlow } = await import(pathToFileURL(path.join(root,'.opencode/plugins/devflow.js')))
  const plugin = await DevFlow({directory:root})
  const settings={agent:{other:{mode:'primary'}}}
  await plugin.config(settings)
  assert.equal(settings.agent.other.mode,'primary')
  assert.equal(settings.agent['devflow-plan-review'].permission.edit,'deny')
  await assert.rejects(plugin['tool.execute.before']({tool:'bash'},{args:{command:'rm example'}}),/DevFlow/)
})
