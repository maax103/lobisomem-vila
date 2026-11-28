# Spec: <título curto da tarefa>

> Copie este arquivo para `specs/active/<slug>.md` antes de implementar tarefas não triviais. Mantenha curto e atualizado — ele é a memória persistente entre sessões e o contrato de validação. Após concluir e integrar na `main`, mova para `specs/done/YYYY-MM-DD-<slug>.md` para evitar poluição de contexto.

- **Status:** `rascunho` | `aprovada` | `em-execucao` | `validada`
- **Responsável / Sessão:** `<humano ou agente>`
- **Base Git (branch/tag):** `<ex.: main / v0.2.0>`

## 1. Objetivo e fora de escopo
- **Objetivo:** `<o que muda para o usuário ou sistema em 1–2 frases>`
- **Fora de escopo:** `<o que NÃO fazer agora para evitar over-engineering>`

## 2. Requisitos e critérios de aceite
- [ ] `<requisito funcional verificável 1>`
- [ ] `<requisito funcional verificável 2>`
- [ ] `<requisito não-funcional: performance, segurança, compatibilidade, etc.>`

## 3. Finish Line (validação fora do código)
> A tarefa só encerra com `./scripts/verify.sh` verde **e** prova real fora do código.

- **Ambiente/build real:** `<URL de staging/preview ou comando de execução real>`
- **Roteiro do Client Agent (como usuário final):**
  1. `<passo 1 no sistema real>`
  2. `<passo 2 e resultado observável esperado>`
- **Evidência exigida:** `<saída de comando, log, screenshot ou vídeo curto>`

## 4. Antes e Depois (pré-review antes de editar)
- **Estado atual e arquivos impactados:**
  - `<caminho/arquivo>` (`<modulo>:api|impl`) — `<como funciona hoje>`
- **Mudança proposta e decisões técnicas:**
  - `<alteração mínima planejada em contratos, dados ou fluxo + motivo/trade-off escolhido>`
  - *(Se houver UI: anexar/referenciar direção visual validada antes de alterar código.)*
- **Impacto arquitetural:** `<nenhum | detalhar novo módulo ou exceção necessária em architecture.rules.json>`

## 5. Tarefas atômicas (executáveis em 1 sessão ou worktree)
- [ ] `T1` — `<ação curta>` | **Arquivos:** `<caminhos exclusivos>` | **Esforço:** `baixo|medio|alto`
- [ ] `T2` — `<ação curta>` | **Arquivos:** `<caminhos exclusivos>` | **Esforço:** `baixo|medio|alto`
- [ ] `T3` — Validação independente (**Client Agent**) contra a Finish Line.

## 6. Diário de retomada (sessões longas)
> Ao encerrar uma sessão sem concluir tudo, registre 1 linha antes de fechar.

- `YYYY-MM-DD` — **Concluído:** `<itens>` | **Próximo:** `<T?>` | **Bloqueios:** `<nenhum ou detalhe>`
