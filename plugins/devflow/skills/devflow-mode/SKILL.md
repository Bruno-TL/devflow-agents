---
name: devflow-mode
description: Troca ou mostra o modo do devflow nesta máquina (Dev, Dev/Herdr, PO ou QA). Use em devflow-mode, quando o usuário pedir para trocar de modo ou perguntar em qual modo o devflow está, ou citar "modo PO", "modo Dev", "modo dev/herdr" ou "modo QA".
---

# Devflow: modo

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

Fale em pt-BR. A config fica em `~/system-design/devflow.json`. Use caminho absoluto (descubra a home com `echo $HOME`).

## Sem argumento

Leia `~/system-design/devflow.json` com Read e mostre:

```
Modo atual: <Dev|PO|QA>
  Dev   <Ativo | Configurado | Inativo>
  Dev/Herdr   <Ligado | Desligado>
  PO    <...>
  QA    <...>
```

- **Ativo:** é o `mode` atual (ausente = `dev`).
- **Configurado:** o modo está em `configured`, mas não é o atual. Config antiga sem `configured` e sem `po`, com pelo menos um projeto, conta como `["dev"]`.
- **Inativo:** o modo não está em `configured`.
- Modo Ativo que não está em `configured`: acrescente `· falta setup` e sugira `devflow-setup`.
- **Dev/Herdr:** `Ligado` com `herdr.enabled: true`. Só tem efeito com o modo Dev ativo e dentro de um terminal do Herdr. Fora dele, o Dev funciona como sempre.
- Sem arquivo: `Modo atual: Dev`, com Dev `Ativo · falta setup`.

Termine listando as opções: `devflow-mode po`, `devflow-mode dev`, `devflow-mode dev/herdr`, `devflow-mode qa`.

## Com argumento (`po`, `dev`, `dev/herdr` ou `qa`)

1. `herdr` vale como `dev/herdr`. Se o argumento não for um desses, diga os valores válidos e pare.
2. **Saindo do PO** (modo atual `po` e novo modo diferente): avise que as travas do PO saem (código liberado, GitHub liberado) e peça confirmação ao usuário **antes de gravar**. Sem confirmação, não grave.
   **Saindo do QA** (modo atual `qa` e novo modo diferente): do mesmo jeito, avise que as travas do QA saem (banco, Production, código e GitHub deixam de ser barrados pelo modo) e peça confirmação antes de gravar.
3. Grave o `mode` no `devflow.json` **preservando todos os outros campos** (`projects`, `links`, `configured`, `po`, `qa` e qualquer outro). Leia o arquivo, troque só `mode` e escreva de volta com Edit (ou Write com o conteúdo completo).
   - `dev/herdr` grava `mode: "dev"` e `herdr.enabled: true`, mantendo `herdr.sessions`. Nunca grave `dev/herdr` em `mode`: versões antigas do plugin bloqueariam tudo.
   - `dev` grava `herdr.enabled: false` se o bloco `herdr` existir. `po` e `qa` não mexem no bloco.
4. Se o arquivo não existir:
   - Para `po` ou `qa`: **não crie** o `devflow.json`. Mande o usuário para `devflow-setup po` ou `devflow-setup qa` (caminho do modo), que clona os projetos primeiro e grava o `devflow.json` com o `mode` no fim. Pare aqui.
   - Para `dev` ou `dev/herdr`, crie `~/system-design/devflow.json` com:

   ```json
   { "version": 1, "mode": "dev", "projects": [], "links": [] }
   ```

   Crie a pasta `~/system-design/` se faltar.
5. Confirme a troca em uma linha.
6. Depois de ligar `dev/herdr`, rode `node "<base>/../devflow-herdr/scripts/sessao.mjs" verificar` e mostre o que está em `falta` e o `aviso`. Se `HC_TERMINAL_ID` estiver vazia, diga que a orquestração só começa em uma sessão do Claude Code aberta dentro do Herdr. Diga em uma linha que `devflow-setup painel` instala o painel com pastas e mapa (seção Painel do Herdr do setup).

## Próximo passo

- **PO** fora de `configured`: sugira `devflow-setup po` para configurar o modo PO. Com setup feito, sugira `devflow-po <atividade>`.
- **Dev:** sugira `devflow <tarefa>`. Sem projetos, lembre do `devflow-setup` (opcional).
- **QA** sem `qa.envs`: sugira `devflow-setup qa`. Com setup feito, sugira `devflow-qa <CHAVE-JIRA>`.
