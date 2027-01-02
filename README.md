# DevFlow Agents

Um pacote compartilhado em `plugins/devflow` reúne nove skills em português e guardrails para Dev, PO e QA. Codex e Claude Code carregam o pacote por seus catálogos nativos. O OpenCode usa um agente principal e um plugin de projeto.

## Preparação

Use Node.js 22.12 ou superior no PATH do cliente. Não há dependências npm. Clone o repositório e mantenha o clone no mesmo ambiente em que o cliente roda. O Windows e o WSL têm caminhos e homes diferentes.

```sh
git clone https://github.com/Bruno-TL/devflow-agents.git
cd devflow-agents
node --test
```

Execute os comandos de instalação a partir da raiz do clone. Para atualizar uma origem local, faça `git pull --ff-only` e atualize o plugin pelo cliente. Revise os hooks novamente quando mudarem. No Codex, isso é obrigatório para a trava voltar a funcionar.

## Codex

```sh
codex plugin marketplace add .
codex plugin add devflow@devflow-agents
codex plugin list
```

Abra uma conversa nova, confira DevFlow em Plugins e revise a confiança do hook em `/hooks` quando disponível. No seletor de skills, procure devflow e peça, por exemplo, “Use o DevFlow para criar filtros de pedidos”. O plugin disponibiliza o fluxo principal como skill. O subagente TOML pertence à instalação antiga por projeto.

O catálogo fica em `.agents/plugins/marketplace.json`. O manifesto do Codex fica em `plugins/devflow/.codex-plugin/plugin.json`. Não crie um `plugin.json` na raiz do plugin: o Codex 0.172 passa a ignorar os hooks sem avisar, e a trava fica desligada. [Guia de plugins do Codex](https://developers.openai.com/plugins/build/plugins).

## Claude Code

```sh
claude plugin marketplace add .
claude plugin install devflow@devflow-agents
claude plugin list
```

Reinicie a sessão e use `/devflow:devflow Criar filtros de pedidos` ou `/devflow:devflow-setup`. Para uma única sessão, use `claude --plugin-dir ./plugins/devflow` sem instalar no catálogo. Evite ativar o mod TSX antigo simultaneamente. Esta versão usa hooks PreToolUse e dispensa a interface lateral.

## OpenCode V2

Para instalar globalmente, rode na raiz deste repositório em cada ambiente que usa OpenCode. Windows e WSL têm instalações separadas.

```sh
node install.mjs --global opencode
opencode debug agents --standalone
opencode
```

A instalação usa `$XDG_CONFIG_HOME/opencode` ou `~/.config/opencode`. O comando de verificação deve listar um agente principal DevFlow e pelo menos treze especialistas. O plugin registra o guardrail antes das ferramentas em toda sessão que o carrega. Use o agente devflow para iniciar a orquestração. A instalação não altera a escolha padrão do usuário. Evite duplicar as instalações global e local. Para atualizar, preserve suas alterações e retire apenas os arquivos anteriores do DevFlow caso o instalador detecte conflitos.

Para instalar somente em um projeto:

```sh
node install.mjs "../meu-projeto" opencode
```

O alvo opencode usa a V2. Para a V1 use opencode-v1. O alvo legado all mantém a integração V1. No diretório do projeto, execute `opencode debug agents --standalone` para conferir a V2.

O agente principal devflow recebe o pedido, coleta as decisões e delega a especialistas. Cada agente tem um prompt próprio. Sem configuração de modelo, cada subagente herda o modelo da sessão. Os revisores recebem o diff e não podem editar, executar shell ou criar subagentes.

| Etapa | Agentes |
| --- | --- |
| Descoberta e plano | devflow-brainstorm, devflow-plan, devflow-plan-review |
| Implementação e testes | devflow-build, devflow-tdd |
| Revisão | devflow-review, devflow-big-o, devflow-security |
| Documentos e entrega | devflow-docs, devflow-finish |
| Produto e qualidade | devflow-po, devflow-qa |
| Situação do projeto | devflow-status |

Substitua o caminho por uma pasta existente. Abra o projeto confiável e selecione o agente principal devflow. A instalação grava os agentes em `.opencode/agents/`, `.opencode/plugins/devflow.js`, as nove pastas em `.opencode/skills/` e `.devflow/guards/`, além dos auxiliares de seleção na instalação V1. O instalador recusa conflitos de conteúdo. Para atualizar, preserve personalizações e retire apenas as cópias anteriores antes de reinstalar.

## Migração e verificação

Os alvos antigos `codex` e `all` do instalador continuam disponíveis para projetos que precisam do formato anterior. Evite combinar o Codex nativo com o instalador antigo. Para migrar, faça backup e retire somente os registros da instalação anterior do DevFlow.

- Em `.codex/hooks.json`, retire a entrada PreToolUse que chama `.devflow/guards/codex.mjs`. Preserve outros hooks.
- Retire `.codex/agents/devflow.toml` e as nove pastas desta distribuição em `.agents/skills/`. Se usava OpenCode, reinstale com o alvo `opencode`. Preserve os arquivos compartilhados enquanto houver consumidores.
- Após instalar, peça uma leitura do arquivo fictício `.env.devflow-test` pela ferramenta Read ou com `cat .env.devflow-test`. Verifique se o DevFlow bloqueia a leitura antes da execução. Se não bloquear, confira o PATH, o carregamento do plugin e a aprovação do hook.

## Modelos e revisão do plano na versão 1.2.0

Peça “use devflow-setup modelos” para ajustar as três plataformas. O [guia de seleção](plugins/devflow/skills/devflow/models.md) detalha o bloco opcional `models` de `~/system-design/devflow.json`, os padrões e a validação sem gravação. A escolha vale para novas delegações. O cliente mantém o modelo da conversa principal.

| Trabalho delegado | Nível padrão |
| --- | --- |
| Brainstorm, planejamento, revisão do plano, Big O e segurança | advanced |
| Implementação e revisão de código | fast, standard ou advanced conforme a complexidade |
| TDD, PO, QA e finalização | standard |
| Documentação e status | fast |

O agente classifica a tarefa e executa o seletor antes de delegar. O script devolve os parâmetros de chamada. A disponibilidade e a autorização dependem do cliente. No OpenCode, configure IDs do provedor para sair da herança e reabra o projeto. Na V2, regenere os perfis com o instalador quando mudar modelos. A V1 registra os perfis na inicialização. Não é necessário habilitar hooks do Ponytail.

Para simular a escolha na raiz do repositório sem chamar um modelo:

```sh
node plugins/devflow/skills/devflow/scripts/models.mjs codex build simple
node plugins/devflow/skills/devflow/scripts/models.mjs claude plan-review
node plugins/devflow/skills/devflow/scripts/models.mjs opencode security complex
```

Um subagente independente revisa o plano salvo antes da aprovação humana. Cada ajuste exige uma nova revisão. Se não houver revisor disponível, o fluxo sinaliza a pendência e aguarda decisão. Depois da revisão, o DevFlow recomenda uma estratégia de execução se o usuário ainda não escolheu.

## Perfil de execução desde a versão 1.1.0

As nove skills consultam `devflow/scripts/profile.mjs` antes de começar e antes de delegar. O script só lê a configuração e gera instruções. O agente deve aplicar o bloco à própria tarefa e copiá-lo para cada filho, inclusive nas delegações aninhadas. Um cliente que não permita passar esse contexto deve executar a tarefa localmente.

| Modo | Caveman | Ponytail |
| --- | --- | --- |
| Dev | Ativo | full |
| PO e QA | Desativado | Desativado |

Em Dev, “stop caveman” e “stop ponytail” suspendem cada estilo separadamente pelo restante do fluxo. “normal mode” suspende ambos. Uma troca confirmada de modo encerra o perfil anterior. Não reutilize um subagente iniciado em outro modo.

Mantenha os hooks automáticos do Ponytail desligados. Instale as duas skills externas no cliente para carregar seus textos completos. Se faltarem, o agente deve avisar e aplicar as instruções resumidas. Esses estilos dependem do cumprimento do briefing pelo modelo. Os guardrails de ferramentas continuam independentes.

## Uso

| Skill | Função |
| --- | --- |
| devflow | Brainstorm, plano, build, TDD, revisão, Big O, revisão humana, segurança e finalização |
| devflow-big-o | Análise de custo, referências e script de medição de crescimento |
| devflow-setup | Projetos, documentos de cada projeto, ambientes e conectores |
| devflow-mode | Consulta ou troca de Dev, Dev/Herdr, PO e QA |
| devflow-herdr | Orquestra o fluxo no Herdr, com sessões do Codex e subagentes do Claude |
| devflow-po | Descoberta, especificação, aceite e entrega |
| devflow-qa | Planejamento, validação e relatório |
| devflow-envio | Confirmação de conta, destino e conteúdo antes do envio |
| devflow-status | O que foi feito, o que falta e o próximo passo, somente leitura |

Superpowers, Caveman, Ponytail, ferramentas de revisão, navegador e conectores são opcionais e externos. Sem integração, siga o roteiro manual e registre o que ficou pendente. Nunca declare uma execução sem evidência.

## Modo dev/herdr desde a versão 1.7.0

Uma sessão do Claude Code dentro do Herdr conduz as nove etapas. Desde a versão 1.9.0, ela só abre outra sessão para os papéis do Codex. Os do Claude rodam dentro dela: revisões e build como subagentes, e o que é conversa com você, na própria conversa. As sessões da mesma feature ficam lado a lado em uma aba só delas, e o orquestrador fica na aba dele. O consumo se divide entre as assinaturas do Codex e do Claude, e cada etapa usa o modelo indicado pelo seletor.

| Papel | Cliente padrão | Faz | Nível |
| --- | --- | --- | --- |
| orquestrador | Claude Code | Conduz, confere e fala com você. Não escreve código | o da sua sessão |
| planner | Codex | Brainstorm e plano, conversando com você na aba dele. Com `claude`, na conversa do orquestrador | advanced |
| plan-reviewer | Claude Code | Revisão do plano, um agente novo por rodada | advanced |
| builder | Claude Code | Build com TDD. Ao aprovar o plano, você escolhe: subagentes com revisão em cada tarefa (padrão) ou execução direta | conforme a complexidade |
| reviewer | Claude Code | Code review, Big O e segurança | advanced |
| dev-reviewer | Claude Code | Monta o documento do Code Review Dev e recebe a sua aprovação na conversa do orquestrador. Com `codex`, na aba dele | o da sua sessão; com `codex`, standard |

Para usar:

1. Instale no mesmo ambiente o Herdr com o comando `hc`, o Claude Code e o Codex 0.180 ou mais novo, com login feito nos dois. Instale este plugin também no Codex e confie no hook em `/hooks`, para as travas valerem nas sessões dele.
2. Peça `devflow-mode dev/herdr`. O DevFlow lista o que faltar.
3. Abra o Claude Code em um terminal do Herdr e peça `devflow <tarefa>`.

O modo fica em um bloco opcional do `devflow.json`. `mode` continua `dev`. `sessions` também é opcional e aceita `codex` ou `claude` por papel. `codex` abre sessão, `claude` roda dentro do orquestrador:

```json
{"mode":"dev","herdr":{"enabled":true,"sessions":{"planner":"codex","builder":"claude"}}}
```

Limites: o OpenCode ainda não participa. Só o Claude Code orquestra. Fora do Herdr, ou com `devflow-mode dev`, tudo funciona como antes. Quando uma sessão pedir permissão, quem responde é você, na aba dela. Se o terminal do orquestrador fechar, as outras sessões fecham junto; peça `devflow` de novo na mesma feature para retomar do ponto gravado.

### Painel do Herdr desde a versão 1.8.0

Para o Herdr desktop. Embaixo dos terminais, em cerca de 20% da altura, aparecem as pastas do projeto do terminal em foco e um mapa com os estágios, as sessões e os subagentes da feature. Sem feature em andamento, o mapa mostra as sessões abertas e quem abriu quem.

Peça `devflow-setup painel`. O setup mostra o que vai gravar e pede confirmação. Ele cria um layout separado, `devflow`; o padrão do Herdr não muda, e o setup informa o comando para voltar a ele. O mapa instalado é uma cópia: peça `devflow-setup painel` de novo depois de atualizar o plugin. Na busca de comandos do Herdr, "Mostrar ou esconder o painel do DevFlow" libera o espaço.

| No mapa | Significa |
| --- | --- |
| borda verde | pronto |
| borda azul | trabalhando |
| borda âmbar | esperando uma permissão sua |
| borda vermelha | erro, ou papel que fechou antes de terminar a etapa |
| borda neutra | sessão parada, por exemplo esperando a sua resposta |
| borda tracejada | ainda não abriu |
| número no canto | subagentes; clique para ver quais |

As cores são as do tema do Herdr e podem variar. Clique em um nó para ir à sessão. Papel do Claude leva ao orquestrador, e os subagentes dele aparecem na Tarefa. Use a roda para o zoom e arraste para mover. O mapa só mostra: não abre, fecha nem responde sessões.

Os subagentes chegam por dois avisos novos do plugin (`SubagentStart` e `SubagentStop`), que só agem dentro do Herdr e nunca guardam o texto do prompt. No Codex, confie neles em `/hooks` depois de atualizar o plugin; sem isso, o mapa mostra as sessões do Codex sem os subagentes delas. O Codex informa só o tipo do subagente, sem descrição.

## Documentação do projeto desde a versão 1.5.0

O `devflow-setup` cria, a partir do código e com sua aprovação, até seis documentos na pasta `docs` de cada projeto: `system-design.md`, `architecture.md`, `design-system.md`, `database.md`, `api-integration.md` e `infrastructure.md`. Eles são versionados com o projeto. O `AGENTS.md` fica curto e aponta para eles, e o `CLAUDE.md` importa o `AGENTS.md`. As regras completas estão em [Documentos do projeto](plugins/devflow/skills/devflow-setup/project-docs.md).

| Onde rodar o setup | O que ele configura |
| --- | --- |
| Na home | Todos os projetos da máquina, um por vez |
| Dentro de um projeto | Só aquele projeto |
| Em pasta com vários projetos | Os projetos abaixo dela |

O `devflow.json` guarda, por projeto, o mapa do que foi criado:

```json
{"name":"loja","path":"/home/user/loja","docs":{"dir":"docs","files":{"system-design":"docs/system-design.md","database":"docs/database.md"}}}
```

Os caminhos em `docs` são relativos à raiz do projeto, com `/`, sem barra no fim e sem `..`. Um valor inválido bloqueia as operações até a correção manual. Specs, planos e sdd do Superpowers ficam em `<docs.dir>/superpowers/`, fora do git pelo `.gitignore` do projeto. No estágio 9 e antes de push ou PR, o DevFlow pergunta se deve atualizar o que ficou desatualizado.

Ao vir da 1.4, rode `devflow-setup` de novo. Os guias em `~/system-design/<projeto>` deixam de ser lidos, e os campos `docsInProject` e `systemDesignRepo` são aceitos, mas não têm efeito. PO e QA leem a documentação no clone do projeto.

## Configuração e limites

Sem `~/system-design/devflow.json`, o modo é Dev. A configuração é compartilhada por todos os projetos instalados na mesma home. Exemplo para QA, com caminhos fictícios que devem ser substituídos por caminhos absolutos locais.

```json
{
  "version": 1,
  "mode": "qa",
  "configured": ["dev", "qa"],
  "projects": [{"name":"loja","path":"/home/user/loja"}],
  "links": [],
  "qa": {
    "envs": {"loja":{"production":"https://loja.example","staging":"https://stage.example"}},
    "cypress": {"loja":"/home/user/loja/cypress"}
  }
}
```

Em Windows use caminhos como `C:/projetos/loja`. Configure todos os hosts de produção. Para sair de PO ou QA, confirme a mudança e edite manualmente apenas o campo mode. Os guardrails restringem a própria alteração do arquivo pelo agente.

## Guardrails

Os hooks atuam sobre as ferramentas interceptadas **em todas as sessões onde o plugin estiver ativo**, inclusive fora da skill. Claude Code usa `hooks/hooks.json` e o Codex usa `hooks/codex.json`, com o mesmo script. Os adaptadores usam [PreToolUse do Codex](https://developers.openai.com/codex/hooks/) e [plugins do OpenCode](https://opencode.ai/docs/plugins/).

- Regras comuns reconhecem comandos destrutivos, SSH, arquivos sensíveis, credenciais e envios por conectores sem destino autorizado após o setup.
- PO restringe escrita de código, alterações no GitHub e documentos assinados. QA adiciona bloqueios para clientes de banco conhecidos e hosts de produção cadastrados, com exceções de escrita para testes configurados.
- Exclusões, arquivos de segredos e o que PO e QA precisam confirmar abrem uma pergunta para o usuário. A liberação vale uma vez, só para aquela chamada. Chaves, credenciais no código e proibições de PO e QA continuam bloqueados, sem botão. Se um comando junta algo proibido e algo que se confirma, ele é bloqueado inteiro.
- **SSH em Dev:** `ssh`, `scp`, `sftp`, `rsync` remoto, `autossh` e `mosh` pedem permissão quando o destino é homologação, staging, produção ou não dá para reconhecer. Máquina local ou de desenvolvimento (`localhost`, `*.local`, nome com `dev`, `local`, `docker` ou `vagrant`) passa direto. Nenhum servidor é cadastrado: a decisão usa só o nome escrito no comando, por isso um IP sempre pergunta. A chave indicada por `-i` é aceita na conexão; ler ou copiar chaves, `ssh-add`, `ssh-copy-id` e `sshpass` continuam bloqueados. PO e QA continuam sem SSH.
- **Herdr:** o que `hc run`, `hc exec` e `hc send` executam ou digitam passa pelas mesmas regras de um comando comum, e outra máquina (`--on`, `maquina/t7`, `machine add`) segue a regra de SSH. `hc keys`, `hc connect` e `hc server stop|restart` pedem permissão. `hc send --force` é bloqueado, porque responderia a uma permissão no lugar do usuário. PO e QA só consultam (`hc ls`, `hc read`).

| Cliente | Como o usuário libera | Sem ninguém para responder |
| --- | --- | --- |
| Claude Code | Janela de permissão, inclusive no modo automático | Bloqueado, também em `bypassPermissions` |
| Codex | Formulário do servidor MCP `devflow`, que acompanha o plugin. O agente chama `liberar` e repete o comando | Bloqueado |
| OpenCode V2 | Formulário na sessão | Bloqueado, também com `--auto` |
| OpenCode V1 e Codex instalado por projeto | Não há botão | Bloqueado |

- No Codex, a trava só funciona depois que você confia no hook em `/hooks`. **Cada atualização do plugin exige confiar de novo.** Até lá, o Codex pula a trava sem avisar o agente.
- Aprovações de etapas e confirmação editorial de envios são instruções do fluxo.
- O reconhecimento de comandos é heurístico. Scripts indiretos, ferramentas desconhecidas, aliases, links simbólicos e operações fora dos hooks podem escapar às regras. Use permissões nativas, isolamento e contas sem acesso a produção. Um erro de carregamento do hook pode deixar a operação passar.

Sem painel, telemetria ou monitoramento de cotas.

## Licença

[MIT](LICENSE).
