# agent-project-template

Template agnóstico de linguagem, enxuto e orientado a evidências para projetos desenvolvidos com **agentes autônomos de IA**.

Em vez de acumular manuais extensos que poluem a janela de contexto, o repositório combina um mapa curto na raiz (`AGENTS.md`), especificação com linha de chegada fora do código, modularização validada mecanicamente e guardrails determinísticos locais e no CI.

---

## Adoção em 5 minutos

1. **Crie o projeto a partir do template** no GitHub (*Use this template*) e clone localmente.
2. **Preencha o `AGENTS.md`** com nome, objetivo, stack e ambiente real de validação (mantendo o arquivo abaixo de 100 linhas).
3. **Configure os comandos da stack** no bloco inicial de `scripts/verify.sh` (`CMD_LINT`, `CMD_TYPECHECK`, `CMD_TEST` e `CMD_BUILD`).
4. **Ajuste governança e propriedade:** revise `source_roots` em `architecture.rules.json` e substitua `@maax103` em `.github/CODEOWNERS`.
5. **Ative os Git hooks locais** (opcional, recomendado):
   ```bash
   lefthook install
   ```
6. **Inicie a primeira feature:** copie `specs/TEMPLATE.md` para `specs/active/<slug>.md`, valide o **Antes e Depois** e execute com `./scripts/verify.sh`.

---

## Mapa do repositório

| Arquivo / Pasta | Papel |
| --- | --- |
| `AGENTS.md` | Fonte única de verdade operacional para agentes (≤ 100 linhas) |
| `CLAUDE.md` / `.github/copilot-instructions.md` | Adaptadores finos sem duplicação de regras |
| `architecture.rules.json` | Contrato de módulos `api` / `impl` e exceções justificadas |
| `scripts/check-architecture.py` | Validador mecânico de dependências e ciclos (Python 3 stdlib) |
| `scripts/verify.sh` | Porta única: orçamento do `AGENTS.md`, segredos, arquitetura, lint/testes/build |
| `scripts/worktree.sh` | Criação, listagem e limpeza de *git worktrees* para agentes paralelos |
| `specs/TEMPLATE.md` | Spec única: critérios de aceite, *Finish Line*, Antes e Depois e retomada |
| `.agents/delegation.md` | Papéis (`Client Agent` incluso), privilégio mínimo e contrato de *handoff* |
| `.agents/hooks/guard.sh` | Bloqueio determinístico de comandos destrutivos, segredos e governança |
| `.claude/settings.json` / `.lefthook.yml` | Integração dos guardrails no Claude Code e nos hooks do Git |
| `.github/workflows/guardrails.yml` | Pipeline de CI executando `./scripts/verify.sh --ci` |
| `.github/CODEOWNERS` / `PULL_REQUEST_TEMPLATE.md` | Revisão humana obrigatória em áreas críticas e PR baseado em evidência |

---

## Princípios incorporados

- **Mapa enxuto (`AGENTS.md` ≤ 100 linhas):** detalhes vivem nos arquivos referenciados e são carregados sob demanda.
- **Modularização na raiz (`api` vs `impl`):** `impl` importa apenas `api`, sem ciclos; exceções exigem motivo explícito.
- **Finish Line fora do código + Client Agent:** concluir exige verificação técnica verde e validação real por agente independente no ambiente de preview/staging.
- **Lei de Amdahl aplicada a agentes:** etapas repetitivas ou checagens mecânicas viram scripts determinísticos em `scripts/`, não inferência repetida.
- **Paralelismo seguro:** agentes paralelos operam em *git worktrees* próprios com arquivos disjuntos e integração sequencial na `main`.

---

## Comandos do dia a dia

```bash
# Verificação rápida antes de concluir uma tarefa
./scripts/verify.sh

# Verificação completa (inclui build e autoteste de guardrails)
./scripts/verify.sh --full

# Validar apenas regras arquiteturais (use --verbose para ver arestas)
./scripts/check-architecture.py --verbose

# Isolar tarefas paralelas em worktrees
./scripts/worktree.sh spawn <slug-da-tarefa>
./scripts/worktree.sh list
./scripts/worktree.sh clean <slug-da-tarefa>
```
