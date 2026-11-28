# Delegação e Operação Multiagente

Guia operacional complementar ao `AGENTS.md` (não repete regras globais). Priorize sempre o menor mecanismo que resolve o problema.

## 1. Quando NÃO delegar vs. quando delegar
- **Fique em 1 agente** para tarefas pequenas, sequenciais ou fortemente acopladas.
- **Delegue apenas quando houver ganho claro:**
  1. **Isolar ruído (`Explorer`):** varrer muitos arquivos, logs ou histórico sem poluir a janela do coordenador.
  2. **Paralelismo ortogonal (`Implementer`):** 2+ tarefas com conjuntos de arquivos sem sobreposição.
  3. **Validação independente (`Client Agent`):** testar o build real como usuário, fora do contexto de quem codou.
- **Lei de Amdahl:** antes de delegar etapas repetitivas a outro agente, transforme o passo em script determinístico em `scripts/`.

## 2. Papéis, privilégio mínimo e esforço

| Papel | Leitura | Escrita | Execução/Testes | Merge | Esforço / Modelo sugerido |
| --- | :---: | :---: | :---: | :---: | --- |
| **Orchestrator** (coordena e integra) | ✓ | — | ✓ | ✓ | Alto (planejamento, corte de escopo e merge) |
| **Explorer** (mapeia código e logs) | ✓ | — | — | — | Baixo/Rápido (retorna resumo enxuto + caminhos) |
| **Implementer** (codifica 1 tarefa) | ✓ | ✓ | ✓ | — | Médio/Rápido (execução delimitada por spec) |
| **Client Agent** (QA/Evaluator externo) | ✓ | — | ✓ | — | Alto (crítico, contexto limpo, *Default-FAIL*) |

## 3. Paralelismo seguro (Worktrees + Fila de merge)
1. **Contratos primeiro:** se duas tarefas dependem de um mesmo contrato (`api`), feche o contrato antes em tarefa única.
2. **Isolamento obrigatório:** cada `Implementer` paralelo trabalha no próprio *git worktree*:
   - Criar: `./scripts/worktree.sh spawn <slug-da-tarefa>`
   - Limpar após merge: `./scripts/worktree.sh clean <slug-da-tarefa>`
3. **Escopo disjunto:** nenhum arquivo pode aparecer no escopo de dois `Implementers` simultâneos.
4. **Fila sequencial na `main`:** integre uma branch por vez, rode `./scripts/verify.sh` após cada merge e só então avance para a próxima.

## 4. Protocolo do Client Agent (Validação *Default-FAIL*)
- **Separação real:** o `Client Agent` começa em sessão limpa, **não edita código-fonte** e não confia apenas nos testes escritos pelo `Implementer`.
- **Execução como usuário:** valida diretamente o build/ambiente definido na seção **Finish Line** da spec (`specs/active/<slug>.md`).
- **Política *Default-FAIL*:** a entrega começa reprovada e só passa com evidência objetiva de cada critério de aceite. Em caso de falha, devolve passos de reprodução, resultado obtido vs. esperado e evidência (log/print) para o `Implementer`.

## 5. Contrato de Handoff (copiar e preencher)
Subagentes não veem a conversa do coordenador. Toda delegação deve entregar este pacote autocontido:

```markdown
### Handoff — <slug-da-tarefa>
- **Papel:** `Explorer` | `Implementer` | `Client Agent`
- **Objetivo e Spec:** `<1 frase>` — ver `specs/active/<slug>.md` (itens `<T?>`)
- **Worktree / Branch:** `<caminho e branch, ou "somente leitura">`
- **Arquivos permitidos:** `<lista ou diretório exclusivo>`
- **Arquivos proibidos:** `AGENTS.md`, `architecture.rules.json`, `.agents/hooks/`, `.github/` + `<outros>`
- **Critério de conclusão:** `<evidência esperada>` + `./scripts/verify.sh` verde
- **Escalar ao coordenador se:** `<ambiguidade na spec, conflito de escopo ou necessidade de exceção arquitetural>`
```
