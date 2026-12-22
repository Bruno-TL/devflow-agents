import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { parseConfig } from '../plugins/devflow/guards/projects.mjs'

const base = 'plugins/devflow/skills/'
const skill = name=>fs.readFileSync(base+name+'/SKILL.md','utf8')
const guide = ()=>fs.readFileSync(base+'devflow-setup/project-docs.md','utf8')
const all = (text,rules)=>rules.forEach(rule=>assert.match(text,rule))

test('a referência define os seis documentos e as regras de gravação',()=>{
  const text = guide()
  for (const name of ['system-design','architecture','design-system','database','api-integration','infrastructure'])
    assert.ok(text.includes('`'+name+'.md`'),name)
  all(text,[/^## Documentos$/m,/^## Pasta$/m,/^## Alimentação inicial$/m,/^## Módulos de exemplo no Magento$/m,
    /^## AGENTS\.md e CLAUDE\.md$/m,/^## Superpowers$/m,/^## Atualização$/m,
    /git mv/,/@AGENTS\.md/,/60 linhas/,/\.gitignore/,/nunca `git add -f`/i,/antes de push ou PR/i,/raiz do repositório/,
    /git rev-parse --show-toplevel/,/registration\.php/,/sem perguntar/])
  assert.ok(text.match(/commite só os documentos alterados/g)?.length >= 2)
})
test('o setup define o alcance pela pasta e grava o mapa por projeto',()=>{
  const text = skill('devflow-setup')
  all(text,[/\(project-docs\.md\)/,/^## Alcance$/m,/git rev-parse --show-toplevel/,/Dentro de um projeto/,/Na home/,
    /Em pasta com vários projetos/,/continua dos que faltam/,/merge por `name`/,/não faz commit/])
  const example = JSON.parse(text.match(/```json\n(\{\n  "version": 1,[\s\S]+?)\n```/)[1])
  assert.ok(parseConfig(JSON.stringify(example)))
  assert.ok(example.projects.some(p=>p.docs?.files?.['system-design']))
  assert.equal('systemDesignRepo' in example.po || 'systemDesignRepo' in example.qa,false)
})
test('o fluxo lê os documentos do projeto e confere antes de integrar',()=>{
  const text = skill('devflow')
  all(text,[/docs\.files/,/\.\.\/devflow-setup\/project-docs\.md#atualização/,/\*\*Documentos do projeto \(estágio 9\):\*\*/,
    /Nunca commite.*superpowers\//])
  assert.match(text.match(/^\| 9 \|.*$/m)[0],/Documentos do projeto.*finishing-a-development-branch/)
  assert.match(fs.readFileSync('agents/devflow.md','utf8'),/documentos do projeto/)
  for (const name of ['devflow','devflow-status']) assert.doesNotMatch(skill(name),/docsInProject/)
  assert.match(skill('devflow-status'),/docs\.dir/)
})
test('nenhuma skill usa os guias antigos em ~/system-design',()=>{
  for (const name of fs.readdirSync(base)) {
    const text = skill(name)
    assert.doesNotMatch(text,/system-design\/<projeto>|system-design\/\.git|git -C ~\/system-design|pastas de `~\/system-design|git clone <link> ~\/system-design/,name)
    if (name !== 'devflow-setup') assert.doesNotMatch(text,/systemDesignRepo/,name)
  }
  for (const name of ['devflow-po','devflow-qa']) all(skill(name),[/docs\.files/,/AGENTS\.md/])
  assert.match(skill('devflow-po'),/nome fora da lista/)
})
test('pedido explícito, worktree, projeto novo e pasta sem mapa têm regra própria',()=>{
  const setup = skill('devflow-setup')
  all(setup,[/O pedido explícito vence o `mode`/,/Projeto do alcance fora da config/,/dentro de um módulo de um projeto pronto/])
  for (const text of [setup,skill('devflow')]) assert.match(text,/git worktree list/)
  assert.match(guide().match(/^## Pasta$[\s\S]+?^## /m)[0],/git rev-parse --show-toplevel/)
  assert.match(skill('devflow'),/raiz da sessão/)
  assert.match(skill('devflow'),/documentação em outra pasta.*`~\/docs\/superpowers\/`/)
})
test('monorepo, worktree vizinha e link simbólico não misturam nem perdem conteúdo',()=>{
  const setup = skill('devflow-setup')
  assert.match(guide(),/subpasta do repositório.*mesma subpasta/)
  assert.match(guide(),/`CLAUDE\.md` é link simbólico/)
  assert.match(guide(),/`\.gitignore` da raiz do projeto/)
  assert.match(setup,/Projeto já cadastrado mantém o `path`/)
  assert.match(setup,/-type d -name \.git/)
  assert.match(setup,/em qualquer alcance.*não envia/)
  assert.match(setup,/recusar todos os documentos/)
  assert.match(skill('devflow'),/git -C <path do projeto> check-ignore/)
})
test('regras contra perda de dados continuam escritas',()=>{
  all(skill('devflow-setup'),[/Preserve os outros projetos, o `docs` já gravado, os links que não envolvem o projeto e todos os outros blocos/,
    /Só remova projeto ou link a pedido/,/PO não cria nem altera documentos e não grava o campo `docs`/])
  all(guide(),[/\| Pergunte quais módulos usar/,/Nenhuma regra some/,/Não mova segredo nem dado pessoal/])
})
