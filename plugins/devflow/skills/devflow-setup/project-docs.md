# Documentos do projeto

Regras dos documentos que ficam no repositório de cada projeto, versionados e compartilhados com a equipe. O `devflow-setup` cria, o `devflow` mantém. Nada é gravado sem aprovação do usuário.

## Documentos

Nomes de arquivo sempre em inglês, exatamente estes. Conteúdo em pt-BR.

| Arquivo | Conteúdo | Fontes |
|---|---|---|
| `architecture.md` | Pastas, camadas, padrões de código com o caminho de um exemplo real, testes | Estrutura de pastas, um exemplo de cada tipo de artefato, testes |
| `design-system.md` | Tema, tokens, componentes compartilhados, convenções de tela | Tema, componentes, telas |
| `database.md` | Bancos, tabelas e relações principais, migrations | Migrations, models, esquema declarativo. Não acesse o banco |
| `api-integration.md` | Rotas expostas, APIs consumidas, autenticação | Arquivos de rotas, services que chamam APIs |
| `infrastructure.md` | Como subir o ambiente, containers, filas, cron, CI, deploy | Compose, Dockerfile, CI, `.env.example` |
| `system-design.md` | Visão geral, stack, fluxos principais, com quem o projeto conversa, links para os outros | Escrito por último: README, dependências, comunicação |

- Crie só os que se aplicam. Projeto sem banco não ganha `database.md`; API sem tela não ganha `design-system.md`. Diga quais pulou e por quê.
- Cada fato fica em um arquivo só. Nos outros, use link.
- Não invente. O que não está no código nem na resposta do usuário fica de fora, sem texto genérico no lugar.
- Escreva só nomes de variáveis de ambiente, nunca valores. Não leia `.env` real, chaves nem credenciais.

## Pasta

Leia e grave os documentos sempre a partir da raiz do projeto na sessão, não direto de `projects[].path`: em worktree, `path` é a cópia principal, em outra branch.

- Normalmente ela é a raiz do repositório (`git rev-parse --show-toplevel`).
- Se o `path` cadastrado é subpasta do repositório (dois projetos no mesmo repositório), é essa mesma subpasta dentro da raiz do repositório. Cada projeto tem os seus documentos.
- Na home ou em pasta com vários projetos, vale o repositório da vez.

Ache a pasta nesta ordem:

1. `docs.dir` do projeto no `devflow.json`;
2. os links dos documentos no `AGENTS.md` do repositório. Ele é versionado, então é por ele que colegas, PO e QA acham pasta ou nome fora do padrão;
3. `docs/`, depois `doc/`;
4. sem nenhuma, sugira `docs/` e aceite outro caminho.

- O caminho fica dentro do projeto, relativo à raiz dele, com `/` e sem barra no fim. Nunca absoluto nem com `..`.
- Sem repositório git, avise que não haverá versionamento e peça confirmação.
- Se `git check-ignore <docs.dir>/system-design.md` acusar a pasta, avise que os documentos não seriam versionados e proponha corrigir o `.gitignore`.
- **Documento que já existe:** compare com o código e mostre só a diferença proposta. Se já está certo, apenas mapeie.
- **Equivalente com outro nome** (por exemplo `arquitetura.md`): proponha `git mv` para o nome padrão e a correção dos links que `git grep` achar para o nome antigo. Sem aprovação, deixe como está e aponte o mapa e o `AGENTS.md` para ele. Nunca crie um segundo documento com o mesmo assunto.

## Alimentação inicial

1. Leia o que já está escrito: README, `CLAUDE.md`, `AGENTS.md` e a pasta de documentos.
2. Leia o código por amostragem: configuração e um exemplo real de cada tipo de artefato. Nunca varra o repositório inteiro. Em projeto grande, use subagentes `Explore`, um projeto por vez.
3. Pergunte só o que o código não mostra, uma pergunta por vez (por exemplo, túnel aberto à mão ou como é o deploy).
4. Mostre os rascunhos. Grave depois da aprovação.

## Módulos de exemplo no Magento

Um projeto Magento mistura módulos próprios e de terceiros. Copiar o padrão do módulo errado contamina os documentos. Reconheça o projeto por `bin/magento` ou por dependência `magento/*` no `composer.json`, na raiz do repositório ou em uma subpasta direta.

| Onde o setup roda | Módulos de exemplo |
|---|---|
| Dentro de um módulo: o ancestral mais próximo com `registration.php`, em `app/code` | Use esse módulo, sem perguntar |
| Na pasta de um fornecedor: `app/code/<Fornecedor>` | Use os módulos dela, sem perguntar. Com mais de 3, escolha até 3 que juntos cubram os tipos de artefato (controller, plugin, web API, esquema, cron e afins), olhando só os nomes de pastas e arquivos, e diga quais usou |
| Qualquer outro lugar: home, pasta com vários projetos, raiz do projeto, `app/code` | Pergunte quais módulos usar, de 1 a 3. Liste os fornecedores de `app/code` com a quantidade de módulos de cada um |

Os documentos ficam sempre na pasta definida acima, na raiz do projeto, um conjunto por projeto, mesmo quando o setup roda em um módulo. Se eles já existem, rodar em outro módulo só propõe acrescentar o que falta.

## AGENTS.md e CLAUDE.md

O `AGENTS.md` é a fonte, com alvo de até 60 linhas. Passe disso só se a alternativa for perder uma regra, e diga por quê. O `CLAUDE.md` importa com `@AGENTS.md` e só acrescenta o que for exclusivo do Claude.

Modelo de `AGENTS.md`:

```markdown
# <Projeto>

<O que é, em até duas linhas.>

## Comandos

<Subir, testar e formatar. Só os do dia a dia.>

## Regras

<O que vale em toda tarefa e não se descobre lendo o código.>

- Antes de push ou PR, compare o diff com os documentos abaixo, diga quais ficaram desatualizados e pergunte se deve atualizar. Altere só o trecho afetado e, com a aprovação, commite só os documentos alterados antes do push.

## Documentos

| Leia | Quando |
|---|---|
| [system-design](docs/system-design.md) | Entender o projeto e com quem ele conversa |
| [architecture](docs/architecture.md) | Criar ou alterar código |
```

A tabela lista só os documentos que existem, com o caminho real.

Se o `CLAUDE.md` é link simbólico para o `AGENTS.md` (ou o contrário), deixe o link como está e trabalhe só no arquivo real. Gravar nos dois apagaria o conteúdo.

Quando os arquivos já existem:

1. Separe o conteúdo atual em blocos. Cada bloco fica no `AGENTS.md` ou vai para o documento do assunto. Nenhuma regra some. Não mova segredo nem dado pessoal para arquivo versionado: avise o usuário.
2. Mostre o antes e o depois, com a lista de para onde foi cada bloco.
3. Confira se o `AGENTS.md` tem a regra de push e PR e a tabela de documentos do modelo. Acrescente o que faltar.
4. Com a aprovação, grave os documentos e o `AGENTS.md`, e só então reduza o `CLAUDE.md`.

## Superpowers

Specs, planos e sdd ficam em `<docs.dir>/superpowers/{specs,plans,sdd}/`, fora do git.

- Confira com `git check-ignore <docs.dir>/superpowers/plans/x.md`. Se a pasta não estiver ignorada, proponha a linha `/<docs.dir>/superpowers/` no `.gitignore` da raiz do projeto, que vale para a equipe toda.
- Se `git ls-files <docs.dir>/superpowers` mostrar arquivos já versionados, avise e não remova. A linha só vale para arquivos novos.
- Nunca `git add -f` nessa pasta. Se o usuário recusar a linha, deixe os arquivos fora do `git add` do mesmo jeito.

## Atualização

No estágio 9 do `devflow` e antes de push ou PR.

1. Leia, altere e commite a partir da raiz do projeto na sessão (seção Pasta).
2. Liste as mudanças: `git diff --name-only <base>...HEAD` mais o que não foi commitado.
3. Ligue cada mudança ao documento:

   | Mudou | Confira |
   |---|---|
   | Migration, model, esquema | `database.md` |
   | Rota, endpoint, service de integração | `api-integration.md` |
   | Compose, Dockerfile, CI, fila, cron, variável nova | `infrastructure.md` |
   | Componente compartilhado, tema, token | `design-system.md` |
   | Pasta, camada ou padrão novo | `architecture.md` |
   | Fluxo principal ou projeto com quem conversa | `system-design.md` |

4. Sem impacto, diga em uma linha e siga.
5. Com impacto, pergunte uma vez, com a lista do que ficou desatualizado em cada documento.
6. Com a aprovação, altere só o trecho afetado e commite só os documentos alterados, na branch, antes do push, PR ou merge.
7. Documento novo entra na tabela do `AGENTS.md` e, se o projeto já tem `docs` no `devflow.json`, em `docs.files`. Sem `docs`, não grave o mapa: sugira `devflow-setup`.
