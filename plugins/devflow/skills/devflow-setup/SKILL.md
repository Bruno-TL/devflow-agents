---
name: devflow-setup
description: Configura modelos por tarefa e o devflow nesta máquina — projetos, como se comunicam, AGENTS.md, documentos do projeto (system-design, architecture, database etc.), plugins e conectores de envio (Jira, Monday, Slack, Gmail). Use em devflow-setup, ou quando o usuário pedir para configurar o devflow, registrar um projeto ou criar e atualizar os documentos de um projeto.
---

# Devflow setup

## Perfil e delegação

Antes de cada delegação, leia [Seleção de modelos](../devflow/models.md) e execute scripts/models.mjs conforme a etapa e a complexidade. Use o resultado nos parâmetros do cliente e repasse esta regra ao filho.

Antes de iniciar e antes de cada delegação autorizada, execute `node "<base>/../devflow/scripts/profile.mjs" auto`.
Substitua <base> pelo diretório absoluto deste SKILL.md. Use o resultado como instrução local.
Se falhar ou divergir do modo inicial, pare e confira a configuração. Nunca presuma herança de contexto.
Inclua a saída integral no início do prompt de cada subagente, inclusive Explore, revisão, testes e
delegações via Superpowers. Exija o mesmo nas delegações seguintes. Se não puder transmitir o bloco,
execute localmente. Não conceda permissões extras. Não reutilize subagentes de outro modo.

Em Dev, use as skills indicadas pelo nome disponível no cliente (caveman e ponytail full).
Respeite "stop caveman" e "stop ponytail" acrescentando --stop-caveman e --stop-ponytail,
respectivamente, inclusive nas chamadas seguintes do fluxo. "normal mode" usa ambas as opções.
Ao sair de Dev ou encerrar a tarefa principal, encerre os dois estilos mesmo na mesma conversa.
PO e QA suspendem qualquer estilo Dev anterior. Não altere hooks ou preferências persistentes.

Após uma troca confirmada, releia o modo em disco e gere novamente o perfil com auto. Se houver bloqueio, aguarde a edição manual. Encerre os estilos antigos antes de responder no novo modo. Nunca anuncie uma troca pendente como concluída.

Use as ferramentas equivalentes do cliente ativo. Nomes devflow-* referem-se a skills. Se uma integração faltar, informe a limitação e não simule resultados. Respeite bloqueios dos guardrails. Quando o DevFlow pedir confirmação, quem decide é o usuário, no botão. No Codex, chame a ferramenta `liberar` com o id informado no bloqueio. Ação negada ou não liberada exige intervenção manual: não tente outro caminho.

Pedido: pedido atual do usuário

Você vai configurar o devflow **nesta máquina**. Cada dev monta a própria config. Fale em pt-BR, **uma pergunta por vez**, e só grave arquivos depois que o usuário confirmar.

Arquivos que você cuida:
- Config da máquina: `~/system-design/devflow.json`. Crie a pasta `~/system-design` ao gravar, se faltar.
- Documentos versionados, `AGENTS.md`, `CLAUDE.md` e `.gitignore` de cada projeto, conforme [Documentos do projeto](project-docs.md).

Use sempre o caminho absoluto na config. Descubra a home com `echo $HOME`.

O setup não faz commit. Ao terminar, liste os arquivos criados ou alterados em cada repositório para o usuário commitar.

## Alcance

Decida pela pasta em que a sessão está, nesta ordem, e diga em uma linha qual alcance vale:

1. **Na home** (pasta atual igual a `$HOME`): todos os projetos da máquina, um por vez.
2. **Dentro de um projeto** (um projeto cadastrado contém a pasta, ou `git rev-parse --show-toplevel` responde): só ele. Projeto já cadastrado mantém o `path`. Em cadastro novo, ele é a raiz do repositório, não a subpasta. Em worktree, é a cópia principal: a primeira linha de `git worktree list`. Cadastre se faltar.
3. **Em pasta com vários projetos** (há repositórios abaixo dela): só esses, um por vez.
4. Nenhum dos casos: peça o caminho do projeto.

Dentro de um projeto, trate só os links que o envolvem e não pergunte de novo sobre modelos, plugins e conectores já configurados.

Se `connectors` já existe, avise em qualquer alcance, em uma linha, que projeto recém-cadastrado não envia até rodar `devflow-setup conectores`.

O alcance vale para Dev, PO e QA.

## Configuração de modelos

Siga [Setup de modelos](../devflow/models.md#setup-de-modelos) antes de escolher o caminho Dev, PO ou QA. Para um pedido só de modelos, encerre após validar a escolha. Preserve models em toda gravação posterior, inclusive P7 e Q9. Dentro de um projeto, com `models` já gravado, só trate de modelos se o usuário pedir.

## Painel do Herdr

Opcional, para quem usa `dev/herdr` com o Herdr desktop. É um pedido próprio: não faça o resto do setup.

1. Rode `node "<base>/scripts/painel.mjs" verificar`. Se falhar, mostre o motivo e pare.
2. Diga o que vai acontecer na `pasta` informada: grava `mods/devflow-mapa` (o mapa) e, se não existir, `layouts/devflow.json` (cópia do layout padrão com o painel embaixo). Um layout `devflow` já existente fica como está; mudanças feitas dentro de `mods/devflow-mapa` são substituídas. Só siga depois que o usuário confirmar.
3. Rode `node "<base>/scripts/painel.mjs" instalar`.
4. Pergunte se quer trocar para o layout agora. Com o sim, rode o comando de `ativar`. Informe o de `voltar`.

Para desfazer: rode o comando de `voltar` e, com a confirmação do usuário, apague `mods/devflow-mapa` e `layouts/devflow.json`. Nunca altere os layouts e painéis que vêm com o Herdr.

## 1. Estado atual

Leia `~/system-design/devflow.json` com Read. O pedido explícito vence o `mode`: use o `mode` só quando o usuário não disser Dev, PO ou QA. Pediram Dev com `mode` em `po` ou `qa`: as travas barram a escrita nos projetos, então peça para trocar antes com `devflow-mode dev`.
- **Modo PO:** se o argumento for `po` (`devflow-setup po`), se o usuário pedir setup de PO, ou, sem pedido explícito, se `mode` for `po`, siga a seção **"Modo PO"** (mais abaixo) e **pule os passos 3 a 6 do Dev**. Nos outros casos, siga o caminho Dev abaixo.
- **Modo QA:** se o argumento for `qa` (`devflow-setup qa`), se o usuário pedir setup de QA, ou, sem pedido explícito, se `mode` for `qa`, siga a seção **"Modo QA"** (mais abaixo) e **pule os passos 3 a 6 do Dev**.
- **Se existe:** mostre um resumo dos projetos no alcance (nome, caminho, stack), os links e quais estão prontos. Pronto é o projeto que tem `docs` na config: só o setup Dev grava esse campo, no fim dos passos 5 e 6. Projeto do alcance fora da config, ou nela sem `docs`, ainda falta: o setup continua dos que faltam, com os passos 3 e 4 só para eles e depois 5 e 6. Junto com a lista dos que faltam, ou sozinho se todos estão prontos, ofereça o que mudar: adicionar projeto, remover, editar links, atualizar documentos ou revisar plugins. Projeto pronto só é refeito a pedido; rodar o setup dentro de um módulo de um projeto pronto, ou na pasta de um fornecedor, conta como pedido para acrescentar aos documentos o que esses módulos mostram de novo.
- **Se não existe:** pergunte "Dev, PO ou QA?", se o pedido não disser. PO segue a seção "Modo PO", QA a seção "Modo QA"; Dev faz o setup do zero, passos 2 a 7.

## 2. Plugins

Verifique Superpowers, Caveman, Ponytail e as ferramentas de revisão disponíveis. Liste dependências ausentes. Não instale sem autorização.

## 3. Projetos

Dentro de um projeto, a lista é só ele: pule a busca. Nos outros alcances, procure os repositórios git, trocando `~` pela pasta atual quando não for a home:

```bash
find ~ -maxdepth 5 -type d -name .git -not -path '*/.*/*' -not -path '*/node_modules/*' -not -path '*/vendor/*' 2>/dev/null
```

- O comando pula pastas ocultas, `node_modules` e `vendor`. Cada resultado é a pasta-mãe do `.git`. `-type d` deixa de fora worktrees e submódulos, que têm um arquivo `.git`.
- Mostre a lista numerada: os projetos que já estão na config aparecem marcados como `(registrado)`, e ao lado de cada um vai a stack que você conseguir ver (`composer.json`, `package.json`, `nuxt.config.*`).
- Todos vêm incluídos. Pergunte quais o dev quer **tirar**. Ele também pode citar um projeto fora da lista, mais fundo na árvore ou fora da home.
- Se a busca não achar nada, pergunte os caminhos direto.

Para cada projeto escolhido:
- **Nome:** slug kebab-case único, por exemplo `loja-frontend`. É o mesmo `<projeto>` dos nomes de spec, plano e sdd. Se o nome já está na config com outro caminho, pergunte antes de gravar.
- **Caminho:** use o absoluto nativo do cliente, com barras / inclusive no Windows (C:/projetos/loja).
  - Confirme que a pasta existe com `ls`. Se não existir, pergunte de novo.
- **Stack:** texto curto (`magento2`, `laravel12`, `vue3`, `nuxt`...). Proponha a partir do `composer.json` ou do `package.json`, e o dev confirma.
- **AGENTS.md:** veja se existe na raiz e grave como `claudeMd: true|false`. Vira `true` quando o passo 6 criar o arquivo.

## 4. Comunicação

Pergunte quais projetos conversam entre si. Para cada par:
- **Direção:** `from` → `to`, por exemplo front → back.
- **Por onde:** `docker`, `url`, `ngrok` ou `outro`.
- **Detalhe:** o que agente precisa saber, como a rede docker, o host, a variável de ambiente ou a URL do túnel e como ela é gerada.

Proponha o detalhe lendo `.env.example`, `docker-compose*.yml` e as configs de API, e o dev confirma. Ler o `.env` real pede confirmação, porque o DevFlow trava. Diga antes por que precisa ler.

Grave agora os projetos e os links (regras do passo 7). Projeto novo entra sem `docs`. Assim, se o setup parar no meio, nada se perde.

## 5. Documentos

Um projeto por vez. Diga a branch atual; em clone raso ou HEAD destacado (comum em clone feito pelo setup do PO), pergunte se é ali que os documentos devem ser gravados. Siga [Documentos do projeto](project-docs.md): ache ou combine a pasta, leia as fontes, em Magento defina os módulos de exemplo, mostre os rascunhos junto com os do passo 6 e grave com aprovação. Trate ali também o `.gitignore` da pasta `superpowers/`.

## 6. AGENTS.md e CLAUDE.md

Ainda no mesmo projeto, siga a seção [AGENTS.md e CLAUDE.md](project-docs.md#agentsmd-e-claudemd). **Só grave com aprovação e nunca descarte uma regra que já existe.**

Depois grave o campo `docs` do projeto (passo 7), mesmo que o usuário recuse mudar o `AGENTS.md` ou o `CLAUDE.md`, e passe para o próximo. Se recusar todos os documentos, grave `docs` só com `dir`, para o projeto não voltar como pendente.

### Conectores

Depois do último projeto, se `connectors` ainda não existe, ofereça a seção **Conectores** (mais abaixo): o Dev usa os conectores no "Como testar" e no aviso de PR. O Dev pode pular.

## 7. Gravar a config

Em toda gravação, de qualquer caminho e alcance, releia `~/system-design/devflow.json` e faça merge por `name`. Preserve os outros projetos, o `docs` já gravado, os links que não envolvem o projeto e todos os outros blocos (`models`, `mode`, `herdr`, `configured`, `po`, `qa`, `connectors`, `destinations`, `contacts`). Só remova projeto ou link a pedido do usuário. Mostre a mudança e grave depois da confirmação.

Formato:

```json
{
  "version": 1,
  "mode": "dev",
  "configured": ["dev"],
  "projects": [
    { "name": "loja-frontend", "path": "/home/u/projetos/loja-frontend", "stack": "vue3", "claudeMd": true,
      "docs": { "dir": "docs", "files": { "system-design": "docs/system-design.md", "architecture": "docs/architecture.md", "design-system": "docs/design-system.md", "api-integration": "docs/api-integration.md", "infrastructure": "docs/infrastructure.md" } } },
    { "name": "loja-backend", "path": "/home/u/projetos/loja-backend", "stack": "laravel12", "claudeMd": true,
      "docs": { "dir": "docs", "files": { "system-design": "docs/system-design.md", "architecture": "docs/architecture.md", "database": "docs/database.md", "api-integration": "docs/api-integration.md", "infrastructure": "docs/infrastructure.md" } } }
  ],
  "links": [
    { "from": "loja-frontend", "to": "loja-backend", "via": "url", "detail": "VITE_API_URL=http://localhost:8000/api; front chama o back por REST com Sanctum" }
  ],
  "po": {
    "jira": { "loja-backend": { "site": "empresa.atlassian.net", "project": "NFL" } },
    "branches": { "loja-backend": { "production": "main", "staging": "staging", "homolog": "homolog" } }
  },
  "qa": {
    "envs": { "loja-backend": { "staging": "https://staging.loja.com", "homolog": "https://homolog.loja.com", "production": "https://loja.com" } },
    "cypress": { "loja-frontend": "/home/u/projetos/loja-frontend/cypress" },
    "postman": { "loja-backend": "/home/u/projetos/loja-postman" },
    "jira": { "loja-backend": { "site": "empresa.atlassian.net", "project": "NFL" } }
  }
}
```

Regras do arquivo:
- `version` é `1`.
- `mode` é `dev`, `po` ou `qa`. Ausente = `dev`. Preserve o valor que já existe. Ele só muda com `devflow-mode` ou no fim do setup do PO (P7) ou do QA (Q9).
- `configured` lista os modos cujo setup terminou nesta máquina. **No fim de qualquer caminho (Dev, PO ou QA), acrescente o modo sem duplicar** e preserve os que já estavam. Config antiga sem `configured` e sem `po`, com projetos, conta como `["dev"]`.
- `docs` é o mapa dos documentos: `dir` é a pasta e `files` liga o nome do documento, sem `.md`, ao arquivo. Só entram os que existem, dentre os seis. Caminhos relativos à raiz do projeto, com `/`, sem barra no fim e sem `..`.
- **`docs` inválido bloqueia todas as operações do agente**, inclusive a correção. Confira cada caminho antes de gravar.
- `docsInProject` e `systemDesignRepo` são de versões antigas: aceitos e ignorados. Não os crie.
- `po` só existe depois do setup do PO (campos `jira` e `branches`, opcionais). Preserve o que já houver ao gravar pelo caminho Dev, e, ao gravar pelo caminho PO, siga o P7 (merge, sem perder projetos Dev nem `links`).
- `connectors`, `destinations` e `contacts` (seção **Conectores**) são opcionais. Preserve-os ao gravar por qualquer caminho.
- Cada `name` é kebab-case e único.
- `path` é absoluto, sem `/` no fim.
- `via` é `docker`, `url`, `ngrok` ou `outro`.
- Configuração inválida bloqueia operações. Oriente a correção manual.

- `qa` só existe depois do setup do QA (campos `envs`, `cypress`, `postman` e `jira`, todos opcionais; URLs `http(s)://`). `envs[projeto]` tem `staging`, `homolog` e `production`: a `production` é a que a trava do QA usa. `cypress` e `postman` mapeiam projeto → pasta e só existem se o QA tem e usa a ferramenta. Preserve o bloco ao gravar pelos outros caminhos e, pelo QA, siga o Q9.

(No exemplo acima os blocos `po` e `qa` aparecem só como ilustração; num setup Dev eles não são criados.)

Releia a configuração antes do próximo fluxo.

O devflow funciona sem setup e em pastas que não estão registradas. Nesses casos ele só não tem o mapa dos documentos.

## Conectores (todos os modos)

Também roda sozinho com `devflow-setup conectores`. Configura os destinos de envio (Jira, Monday, Slack, Gmail) usados pela skill `devflow-envio`. Uma pergunta por vez; o usuário pode pular qualquer conector.

1. **Quais estão ativos:** procure pela ação (o servidor costuma ser UUID), primeiro nas tools já disponíveis na sessão e depois com ToolSearch nas adiadas (se existir): `jira issue`, `monday board item`, `slack send message`, `gmail send email profile`. Liste o que achou e o que falta. Para o que falta, explique: conectar em agente → Configurações → Conectores (claude.ai) ou, no Jira, `claude mcp add --transport http atlassian https://mcp.atlassian.com/v2/mcp` e login em `/mcp`.
2. **Conta da empresa:** o e-mail ou a conta conectada no agente pode não ser a da empresa. Para cada conector ativo, chame a tool de identidade (`atlassianUserInfo`/`getAccessibleAtlassianResources`, `get_user_context`, perfil do Slack, `get_profile` do Gmail), mostre a conta e pergunte se é a da empresa. Se não for, pare esse conector e explique como reconectar com a conta certa; não grave nada dele. Se for, guarde em `connectors`: `jira.site`, `monday.account`, `slack.workspace`, `gmail.account`.
3. **Quais projetos usam os conectores:** a máquina pode ter projetos de outra empresa (ou pessoais), e os conectores enviam pela conta da empresa confirmada no passo 2. Pergunte (AskUserQuestion, `multiSelect`, com os projetos de `projects`; mais de 4, divida em perguntas) **quais projetos são desta empresa e podem enviar**. Nenhum vem marcado por padrão.
   - Projeto liberado = tem a chave `destinations[projeto]` (mesmo vazia, `{}`). Projeto sem a chave **não envia**: a skill de envio recusa e o DevFlow barra as tools de envio quando a sessão está dentro dele.
   - Projeto que deixou de ser liberado: remova a chave `destinations[projeto]`.
   - Projeto do PO/QA sem código clonado (fora de `projects`): pergunte o nome dele também, se o PO/QA enviar por ele.
4. **Destinos padrão (só dos liberados):** para cada projeto liberado, pergunte o padrão de cada conector confirmado (liste com as tools quando der): `destinations[projeto].jira.project`, `.monday.board` (e `group`), `.slack.channel`, `.gmail.to` (lista de e-mails). É só sugestão: muda a cada envio.
5. **Agenda de e-mails:** pergunte os e-mails que costumam receber as entregas (QA, PO, cliente) e grave em `contacts` como `{ "name", "email" }`, sem duplicar. Os envios depois só selecionam dessa lista; e-mail novo usado num envio é oferecido para entrar nela.
6. Grave por **merge** no `devflow.json` (mostre e grave com confirmação), sem mexer em `mode`, `configured`, `projects`, `links`, `po` e `qa`.

Formato:

```json
"connectors": { "jira": { "site": "empresa.atlassian.net" }, "monday": { "account": "empresa" }, "slack": { "workspace": "empresa" }, "gmail": { "account": "voce@empresa.com" } },
"destinations": { "loja-backend": { "jira": { "project": "NFL" }, "monday": { "board": "1234567890" }, "slack": { "channel": "#loja-entregas" }, "gmail": { "to": ["qa@empresa.com"] } } },
"contacts": [{ "name": "Ana (QA)", "email": "ana@empresa.com" }]
```

`po.jira` e `qa.jira` antigos continuam valendo como padrão do Jira quando `destinations[projeto].jira` não existe, mas só liberam o envio se o projeto estiver em `destinations`. Sem o bloco `connectors` (setup de conectores nunca rodado), nada é barrado, como antes.

## Modo PO

Substitui os passos 3 a 6 do Dev. Continua **uma pergunta por vez**, e só grava com confirmação. O PO não precisa de caveman, ponytail nem Superpowers.

### P1. Plugins

Confira se há skills de descoberta e documentação de produto. Sem elas siga o roteiro de devflow-po.

### P2. Projetos

Siga o **Alcance**. Na home, pergunte de quais projetos o PO é responsável e peça o link do repositório de código de cada um. Dentro de um clone, é só aquele projeto. O PO pode pular o link: sem código clonado, o projeto não entra em `projects`, e avise que ele segue sem documentos.

Sem acesso ao repositório: explique que o PO precisa pedir permissão de leitura no GitHub.

### P3. Código

Para cada projeto com link, combine a pasta (padrão `~/projetos/<projeto>`).
1. `git clone --depth 1 --no-single-branch <link> <pasta>` (só leitura, sem instalar nada). Se a pasta já existe com o mesmo remoto, use como está. Com outro remoto, ou se não é um clone, **pare e pergunte**. Nunca sobrescreva.
2. `git -C <pasta> ls-remote --heads origin`: liste as branches, proponha qual é Production, Staging e Homolog e o PO confirma. Ambiente sem branch fica de fora.
3. Guarde o projeto em `projects` (`name`, `path` absoluto, `stack`) e o mapa em `po.branches[projeto]` (`production`, `staging`, `homolog`).

O `devflow.json` só é gravado no P7. Até lá o modo PO não está ativo e as travas não atrapalham o clone.

### P4. Documentos

Diga quais dos seis documentos existem no clone, pela ordem da seção [Pasta](project-docs.md#pasta). O PO não cria nem altera documentos e não grava o campo `docs`: ele marca que o setup Dev terminou. Se não há nenhum, avise que o Dev do projeto precisa rodar o `devflow-setup`.

### P5. Conectores

Rode a seção **Conectores** acima. Se o PO usa Jira e não tem `destinations[projeto].jira`, o padrão antigo `po.jira[projeto] = { site, project }` também serve.

### P6. Exportação

Rode `pandoc --version`. Se faltar, mostre `sudo apt install pandoc` e rode **só com aprovação**.

### P7. Gravar

Monte o `devflow.json` no formato do passo 7 do Dev. Se já existir, faça **merge**: `projects` por `name` (acrescenta ou atualiza os do PO e mantém os projetos Dev existentes), `links` intactos, `po` mesclado (`jira` e `branches` por projeto). Acrescente `"po"` em `configured` sem duplicar e defina `mode: "po"`. Sem arquivo, crie com `links: []`. Mostre o arquivo e grave depois da confirmação.

Ao terminar, diga que o fluxo começa com `devflow-po <atividade>`.

## Modo QA

Substitui os passos 3 a 6 do Dev. Continua **uma pergunta por vez**, e só grava com confirmação. O QA não precisa de caveman, ponytail nem Superpowers. O agente do QA nunca toca no banco de dados nem executa nada em Production.

### Q1. Plugins

Nenhum plugin é obrigatório; para enviar, ao menos um conector (Jira, Monday, Slack ou Gmail, no Q7). Recomende a extensão do Chrome (claude-in-chrome) para o navegador. Rode `claude plugin list` só se o QA quiser conferir.

### Q2. Projetos

Igual ao **P2 do PO**, com os projetos que o QA vai testar.

### Q3. Código

Igual ao **P3 do PO**, **sem** o mapa de branches (o QA testa ambientes, não código): clone raso, só leitura, e o projeto vai para `projects` (`name`, `path` absoluto, `stack`).

### Q4. Documentos

Igual ao **P4 do PO**.

### Q5. Ambientes

Para cada projeto, peça a URL de **staging**, **homolog** e **production** e grave em `qa.envs[projeto]` (`http(s)://`). Ambiente que o projeto não tem fica de fora. **Production é obrigatória quando o projeto tem Production**: avise o QA que é ela que a trava usa para barrar o agente (comandos, WebFetch, navegador e MCP em hosts de Production). Sem nenhuma URL de Production configurada, Cypress, newman, WebFetch e Chrome passam a pedir confirmação.

### Q6. Cypress e Postman (opcionais)

O QA hoje pode não ter repositório próprio de Cypress. Para **cada ferramenta e projeto**, pergunte se o QA **tem e quer usar** no fluxo. Só com "sim":
1. Peça a pasta (`qa.cypress[projeto]` ou `qa.postman[projeto]`; caminho absoluto).
2. Confira com `npx cypress --version` / `npx newman --version` dentro da pasta. Se faltar, ofereça instalar e rode **só com aprovação** (a trava só deixa instalar dentro das pastas já gravadas em `qa.cypress`/`qa.postman`). Se o modo já é `qa`, a pasta nova ainda não está lá e o `npm install` seria barrado: **primeiro grave a pasta no `devflow.json`** (merge do Q9, com confirmação do QA) **e só então instale**.
3. Se a pasta do Cypress fica **dentro do clone do projeto** e as dependências estão no `package.json` da raiz, a trava barra `npm install`/`npm ci` na raiz: peça ao QA para rodar ele mesmo `! npm ci` na raiz do projeto. O Cypress roda a partir da pasta configurada, com `--project <raiz do projeto>` quando o `cypress.config.*` está na raiz.

Sem "sim", **não grave a chave** e o fluxo segue sem a ferramenta.

### Q7. Conectores

Igual ao **P5 do PO** (seção **Conectores**).

### Q8. Exportação

Igual ao **P6 do PO** (`pandoc --version`; instalar só com aprovação).

### Q9. Gravar

Igual ao **P7 do PO**, com `qa` no lugar de `po`: merge em `projects` por `name` (mantém os projetos Dev e PO), `links` intactos, `qa` mesclado (`envs`, `cypress`, `postman` e `jira` por projeto), sem apagar o bloco `po`. Acrescente `"qa"` em `configured` sem duplicar e defina `mode: "qa"`. Sem arquivo, crie com `links: []`. Mostre o arquivo e grave depois da confirmação. Mudar depois os alvos de `qa` no `devflow.json` pede confirmação do QA (trava).

Ao terminar, diga que o fluxo começa com `devflow-qa <CHAVE-JIRA>`.
