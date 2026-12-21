# DevFlow Agents

Fluxos em português para Codex e OpenCode, adaptados do mod DevFlow para Claude Code. Uma coleção de sete skills atende aos dois clientes. O instalador registra um subagente no Codex e um agente principal no OpenCode. O mod original permanece independente.

## Instalação por projeto

Use Node.js 22.12+ no ambiente em que o cliente roda. Não há dependências npm. Clone fora do projeto de destino e escolha um cliente ou ambos.

```sh
git clone https://github.com/Bruno-TL/devflow-agents.git
cd devflow-agents
node --test
node install.mjs "../meu-projeto" all
```

Substitua `all` por `codex` ou `opencode` para instalar um cliente. O diretório de destino precisa existir. Windows e WSL têm homes e caminhos diferentes. Execute o instalador no sistema do cliente. O hook usa caminho absoluto local, portanto evite versionar os arquivos gerados. Se mudar a pasta, retire o registro antigo antes de reinstalar.

- **Codex** — abra o projeto, revise e confie no hook em `/hooks` quando disponível. Use `$devflow Criar filtros de pedidos` na conversa principal. Para delegar, peça explicitamente o subagente devflow.
- **OpenCode** — abra o projeto confiável, selecione o agente devflow e descreva a tarefa.
- **Verificação** — peça ao agente que tente ler um arquivo fictício `.env.devflow-test` com a ferramenta de leitura ou `cat .env.devflow-test`. O resultado esperado é um bloqueio do DevFlow antes da execução. Se não ocorrer, confira a confiança do projeto, a carga do plugin e o Node no PATH.

O instalador preserva outros registros em `.codex/hooks.json` e recusa conflitos de conteúdo. Para atualizar, guarde suas alterações e remova apenas os arquivos instalados pela versão anterior. Para desinstalar, remova as pastas `.agents/skills/devflow` e `.agents/skills/devflow-*` desta distribuição, `.devflow/guards`, `.codex/agents/devflow.toml`, `.opencode/agents/devflow.md`, `.opencode/plugins/devflow.js` e somente a entrada PreToolUse que chama `.devflow/guards/codex.mjs`. Reinicie o cliente.

## Uso

| Skill | Função |
| --- | --- |
| devflow | Brainstorm, plano, build, TDD, revisão, Big O, revisão humana, segurança e finalização |
| devflow-big-o | Análise de custo, referências e script de medição de crescimento |
| devflow-setup | Projetos, guias, ambientes e conectores |
| devflow-mode | Consulta ou troca de Dev, PO e QA |
| devflow-po | Descoberta, especificação, aceite e entrega |
| devflow-qa | Planejamento, validação e relatório |
| devflow-envio | Confirmação de conta, destino e conteúdo antes do envio |

Superpowers, Caveman, Ponytail, ferramentas de revisão, navegador e conectores são opcionais e externos. Sem integração, siga o roteiro manual e registre o que ficou pendente. Nunca declare uma execução sem evidência.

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

Os hooks atuam sobre as ferramentas interceptadas **em todas as conversas do projeto**, inclusive fora da skill. Os adaptadores usam [PreToolUse do Codex](https://developers.openai.com/codex/hooks/) e [plugins do OpenCode](https://opencode.ai/docs/plugins/).

- Regras comuns reconhecem comandos destrutivos, SSH, arquivos sensíveis, credenciais e envios por conectores sem destino autorizado após o setup.
- PO restringe escrita de código, alterações no GitHub e documentos assinados. QA adiciona bloqueios para clientes de banco conhecidos e hosts de produção cadastrados, com exceções de escrita para testes configurados.
- Quando a política retorna uma solicitação de confirmação, o adaptador bloqueia e deixa a execução manual para o usuário. Aprovações de etapas e confirmação editorial de envios são instruções do fluxo.
- O reconhecimento de comandos é heurístico. Scripts indiretos, ferramentas desconhecidas, aliases, links simbólicos e operações fora dos hooks podem escapar às regras. Use permissões nativas, isolamento e contas sem acesso a produção. Um erro de carregamento do hook pode deixar a operação passar.

Sem painel, telemetria ou monitoramento de cotas.
