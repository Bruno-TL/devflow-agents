import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { herdrConfig, herdrState, papeis } from '../plugins/devflow/skills/devflow/scripts/herdr.mjs'

const on = {version:1,projects:[],mode:'dev',herdr:{enabled:true}}
test('sem bloco, o modo fica desligado e cada papel tem um cliente padrão',()=>{
  const sessions = {planner:'codex','plan-reviewer':'claude',builder:'claude',reviewer:'claude','dev-reviewer':'claude'}
  assert.deepEqual(herdrConfig({}),{enabled:false,sessions})
  assert.deepEqual(papeis,Object.keys(sessions))
  assert.deepEqual(herdrConfig({herdr:{enabled:true,sessions:{planner:'claude'}}}),{enabled:true,sessions:{...sessions,planner:'claude'}})
})
test('bloco inválido é recusado, e o OpenCode avisa que ainda não entrou',()=>{
  assert.throws(()=>herdrConfig({herdr:{enabled:true,sessions:{builder:'opencode'}}}),/ainda não disponível/)
  for (const herdr of [null,[],'sim',{enabled:'sim'},{enabled:true,sessions:[]},{enabled:true,sessions:{tester:'codex'}},{enabled:true,sessions:{builder:'gemini'}},{enabled:true,sessions:{builder:1}}])
    assert.throws(()=>herdrConfig({herdr}),/herdr/,JSON.stringify(herdr))
})
test('o papel é decidido por sessão',()=>{
  assert.equal(herdrState(on,{HC_TERMINAL_ID:'t3'}),'orquestrador')
  assert.equal(herdrState({...on,mode:undefined},{HC_TERMINAL_ID:'t3'}),'orquestrador')
  assert.equal(herdrState(on,{}),'off')
  assert.equal(herdrState({...on,herdr:{enabled:false}},{HC_TERMINAL_ID:'t3'}),'off')
  // A filha continua no seu papel mesmo se o modo for desligado no meio.
  assert.equal(herdrState({...on,herdr:undefined},{HC_TERMINAL_ID:'t9',DEVFLOW_SESSAO:'builder'}),'sessao:builder')
  assert.equal(herdrState({...on,mode:'po'},{HC_TERMINAL_ID:'t3',DEVFLOW_SESSAO:'builder'}),'off')
  assert.throws(()=>herdrState(on,{DEVFLOW_SESSAO:'chefe'}),/DEVFLOW_SESSAO/)
})

const skill = nome=>fs.readFileSync(`plugins/devflow/skills/${nome}/SKILL.md`,'utf8')
test('a skill do orquestrador cobre o ciclo inteiro das sessões',()=>{
  const texto = skill('devflow-herdr')
  for (const comando of ['abrir','vigiar','conferir','encerrar','retomar','etapa']) assert.match(texto,new RegExp('sessao\\.mjs" '+comando),comando)
  for (const trecho of ['STATUS: PRONTO','../devflow/SKILL.md','Só o Claude Code orquestra','--renovar','--cliente','só para a sessão que o usuário autorizou','pergunte antes de trocar outro papel','- **dev-reviewer:**','| 7. Code Review Dev | dev-reviewer |']) assert.ok(texto.includes(trecho),trecho)
  // O usuário escolhe a execução ao aprovar o plano; subagentes com revisão por tarefa é o padrão.
  for (const trecho of ['Execução: subagentes','Execução: direta','superpowers:subagent-driven-development','superpowers:executing-plans','(padrão)']) assert.ok(texto.includes(trecho),trecho)
  // Qualquer estágio pode abrir subagente; o limite do papel vale também para ele.
  assert.match(texto,/\*\*Subagentes:\*\* qualquer papel pode abrir/)
  assert.doesNotMatch(texto,/nem abra subagente|sem subagentes/)
  assert.doesNotMatch(texto,/sleep/)
  assert.match(texto,/sessao\.mjs" concluir --exec/)
  // Sessão nova só para papel do Codex; o do Claude roda dentro do orquestrador.
  for (const trecho of ['Só papel do **Codex** abre sessão','`onde: "subagente"`','`onde: "conversa"`']) assert.ok(texto.includes(trecho),trecho)
  assert.ok(texto.split('\n').length <= 150)
})
test('as outras skills sabem do modo',()=>{
  const rota = skill('devflow').split('## Roteamento')[1].split('\n## ')[0]
  for (const trecho of ['herdr=orquestrador','devflow-herdr','herdr=sessao:']) assert.ok(rota.includes(trecho),trecho)
  for (const trecho of ['dev/herdr','herdr.enabled','verificar']) assert.ok(skill('devflow-mode').includes(trecho),trecho)
  assert.match(skill('devflow-setup'),/preserv[^\n]*`herdr`/i)
  const readme = fs.readFileSync('README.md','utf8')
  assert.match(readme,/nove skills/)
  assert.doesNotMatch(readme,/oito/)
  assert.match(readme,/^\| devflow-herdr \|/m)
  for (const dir of ['.claude-plugin','.codex-plugin']) assert.equal(JSON.parse(fs.readFileSync(`plugins/devflow/${dir}/plugin.json`,'utf8')).version,'1.9.0')
})
test('o setup oferece o painel do Herdr, com confirmação e volta',()=>{
  const secao = skill('devflow-setup').split('## Painel do Herdr')[1]?.split('\n## ')[0] ?? ''
  for (const trecho of ['painel.mjs" verificar','painel.mjs" instalar','ativar','voltar','confirma','mods/devflow-mapa','layouts/devflow.json']) assert.ok(secao.includes(trecho),trecho)
  assert.match(skill('devflow-mode'),/Painel do Herdr/)
  assert.match(fs.readFileSync('README.md','utf8'),/^### Painel do Herdr desde a versão 1\.8\.0$/m)
})
