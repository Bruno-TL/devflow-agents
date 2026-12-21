import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const json = file => JSON.parse(fs.readFileSync(file,'utf8'))
const root = path.resolve('plugins/devflow')
const codex = json('.agents/plugins/marketplace.json')
const claude = json('.claude-plugin/marketplace.json')
const manifest = json(root+'/plugin.json')
const hook = json(root+'/'+manifest.extensions['com.openai'].hooks).hooks.PreToolUse[0].hooks[0]

test('os dois catálogos apontam para o mesmo pacote versionado',()=>{
  assert.equal(codex.name,claude.name)
  assert.equal(path.resolve(codex.plugins[0].source.path),root)
  assert.equal(path.resolve(claude.plugins[0].source),root)
  const other = json(root+'/.claude-plugin/plugin.json')
  assert.equal(manifest.version,other.version)
  for (const entry of [other,manifest,codex.plugins[0],claude.plugins[0]])
    assert.equal(entry.name,'devflow')
  assert.equal(fs.readdirSync(root+'/skills').length,7)
})

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'DevFlow plugin '))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  return dir
}

for (const [tool_name,tool_input,blocked] of [
  ['Bash',{command:'git status'},false],
  ['Read',{file_path:'.env'},true],
  ['Edit',{file_path:'src/index.js',new_string:'const ok = true'},false],
  ['apply_patch',{command:'*** Delete File: index.js'},true],
  ['NotebookEdit',{notebook_path:'demo.ipynb',new_source:'print(1)'},false]
]) test('PreToolUse do pacote em '+tool_name,t=>{
  const home = temp(t)
  const script = /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/(.+)"$/.exec(hook.command)[1]
  const result = spawnSync(process.execPath,[path.join(root,script)],{
    cwd:home,env:{...process.env,HOME:home,USERPROFILE:home},
    input:JSON.stringify({cwd:home,tool_name,tool_input}),encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  if (!blocked) return assert.equal(result.stdout,'')
  const out = JSON.parse(result.stdout).hookSpecificOutput
  assert.equal(out.permissionDecision,'deny')
  assert.doesNotMatch(out.permissionDecisionReason,/Falha ao validar/)
})

test('OpenCode instala as mesmas skills sem duplicá-las no Codex',t=>{
  const dest = temp(t)
  const result = spawnSync(process.execPath,['install.mjs',dest,'opencode'],{encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  for (const dir of ['.codex','.agents']) assert.ok(!fs.existsSync(path.join(dest,dir)))
  for (const skill of fs.readdirSync(root+'/skills')) {
    const file = skill+'/SKILL.md'
    assert.equal(fs.readFileSync(dest+'/.opencode/skills/'+file,'utf8'),fs.readFileSync(root+'/skills/'+file,'utf8'))
  }
  assert.match(fs.readFileSync(dest+'/.opencode/agents/devflow.md','utf8'),/mode: primary/)
})
