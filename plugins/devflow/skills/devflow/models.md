# Escolha do modelo antes de delegar

Resolva cada tarefa separadamente, inclusive revisões, subtarefas aninhadas e delegações via Superpowers. Preserve o perfil integral gerado por profile.mjs. Use o diretório deste arquivo como base.

1. Identifique o cliente real (codex, claude ou opencode) e a etapa. Classifique a tarefa por risco e dependências. Use simple para mudança isolada com teste claro, medium para integração ou diagnóstico e complex para arquitetura, concorrência, dados sensíveis ou regressão de alto impacto. Em dúvida use medium.
2. Execute `node "<base>/scripts/models.mjs" <cliente> <etapa> <complexidade> <tentativa>`. Comece em 1 e incremente ao repetir a mesma correção. A partir da quarta tentativa o nível sobe uma posição, exceto inherit. Se a configuração falhar, pare e indique o campo inválido.
3. Confira o catálogo disponível e as permissões antes de chamar a ferramenta. A escolha explícita do usuário prevalece. Use o resultado na chamada real, não apenas no texto do briefing. Não troque o modelo da conversa principal. Para execução local informe que o modelo foi mantido.
4. Se o modelo estiver indisponível, declare o motivo e use herança permitida. Não repita uma ação já executada. Se o usuário exigiu um modelo específico ou se a herança também não funcionar, aguarde decisão. Não invente o modelo efetivamente usado. Registre etapa, nível, modelo solicitado e eventual fallback no resumo.

## Chamada por plataforma

- Codex: abra contexto novo com `fork_turns=false` ou `"none"` conforme a ferramenta. Passe `model` na criação, omitindo o campo para herança. Use o catálogo de modelos delegáveis. Respeite as restrições de autorização do cliente.
- Claude Code: use Agent com o alias em `model`. Para herdar, omita o campo em um agente sem modelo fixo. Para revisar o plano, use um agente somente leitura com o plano e a especificação no prompt.
- OpenCode: na V2 use a ferramenta `subagent` com o parâmetro `agent` igual ao nome retornado pelo seletor. Deixe o perfil determinar o modelo e omita o parâmetro model. Na V1 use Task com `subagent_type` igual ao nome retornado. O nome padrão é devflow-<etapa>, sem sufixo. Um nível configurado acrescenta -fast, -standard ou -advanced. No V2 regenere os agentes com o instalador após mudar modelos e abra nova sessão. Na V1 reinicie o projeto. Confira a disponibilidade do agente. Para herança use o nome sem sufixo.

## Setup de modelos

No setup de qualquer modo ofereça configurar o cliente atual ou os três. Se o pedido for apenas “modelos”, faça somente esta seção. Liste os modelos disponíveis no cliente ou peça os IDs ao usuário. Apresente os padrões e permita aceitar, ajustar por nível, fixar nível por etapa ou desativar por plataforma. Não invente preços nem IDs. As opções abaixo são exemplos, valide o acesso real.

```json
{
  "codex": {
    "enabled": true,
    "fast": "gpt-6.1-terra",
    "standard": "gpt-6.2-sol",
    "advanced": "gpt-6.3-astra",
    "tasks": {"build": "auto", "plan-review": "advanced"}
  },
  "claude": {"fast": "haiku", "standard": "sonnet", "advanced": "opus"},
  "opencode": {"fast": "inherit", "standard": "inherit", "advanced": "inherit"}
}
```

O exemplo mostra os padrões. No OpenCode substitua cada inherit pelo ID provider/model disponível. Para a chamada Agent do Claude use aliases. Em cada cliente, enabled=false força herança. Em tasks, as opções são fast, standard, advanced, auto por complexidade e inherit. Padrões por etapa:

- advanced para brainstorm, plan, plan-review, big-o e security.
- auto para build e review.
- standard para tdd, finish, po e qa.
- fast para docs e status.

Envie somente as alterações do objeto acima como JSON pela entrada padrão de `node "<base>/scripts/models.mjs" preview`. O comando valida e devolve o bloco models mesclado sem gravar. Mostre a proposta e peça confirmação. Releia ~/system-design/devflow.json. Se o arquivo mudou, refaça a prévia e peça nova confirmação. Atualize só a chave models com o resultado, preservando outros campos. Prefira gravação atômica e confira por comparação estrutural que só os valores autorizados mudaram. Se o arquivo não existir, use version 1, projects [] e links []. Respeite guardrails de configuração. Verifique a gravação executando uma simulação de plan-review e outra de build simple. Não altere configurações globais de modelo ou hooks.
