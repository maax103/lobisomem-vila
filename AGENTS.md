# AGENTS.md

Fonte única de verdade operacional para agentes neste repositório (mantido ≤ 100 linhas).

## 1. Projeto
- **Nome:** `lobisomem-vila`
- **Objetivo:** Jogo de dedução social Lobisomem mobile-first para roda de amigos, 100% client-side, com avatares por emoji/foto persistente, 18 papéis completos, sets balanceados para 10 jogadores e narração em PT-BR via modelo neural local (Piper TTS + Web Speech + Web Audio).
- **Stack:** TypeScript, React 19, Vite 6, Tailwind CSS v4, `@mintplex-labs/piper-tts-web`, Vitest, Playwright.
- **Ambiente de validação:** `npm run preview` (`http://127.0.0.1:4173`) e `https://maax103.github.io/lobisomem-vila/`.

## 2. Comandos canônicos
Configurados no topo de `scripts/verify.sh` (fonte única usada localmente, nos hooks e no CI):
- **Verificação rápida obrigatória:** `./scripts/verify.sh` (`--full` antes de publicar)
- **Preview local:** `npm run build && npm run preview`
- **E2E (Playwright):** `npm run test:e2e`
- **Worktrees para paralelismo:** `./scripts/worktree.sh spawn <tarefa>` / `list` / `clean <tarefa>`

## 3. Fluxo de trabalho
1. **Antes de editar:** consulte `specs/active/` (ou crie a partir de `specs/TEMPLATE.md`) para requisitos, arquitetura e critérios externos.
2. **Durante a execução:** mantenha mudanças focadas no escopo e respeite as fronteiras `api`/`impl` definidas em `architecture.rules.json`.
3. **Finish Line:** conclua apenas com `./scripts/verify.sh --full` verde e validação real do build publicado/preview.

## 4. Arquitetura na raiz (Modularização)
- Separe código em módulos `src/<modulo>/api` e `src/<modulo>/impl`; `src/app` atua como *composition root*.
- `impl` importa apenas `api`; `api` nunca importa `impl` nem outro `api`; ciclos são proibidos e validados por `scripts/check-architecture.py`.

## 5. Delegação e guardrails
- Regras de delegação e *Client Agent* em `.agents/delegation.md`.
- Não edite arquivos sensíveis (`.env`, chaves) nem altere governança sem autorização explícita.
- Nunca leia, imprima ou commite segredos. Mantenha `main` sempre verde.

## 6. Mapa do repositório
- `architecture.rules.json` — fronteiras `api`/`impl` e exceções declaradas.
- `specs/TEMPLATE.md` — spec curta com finish line e checklist de sessão.
- `.agents/delegation.md` — papéis, privilégio mínimo e contrato de *handoff*.
- `scripts/verify.sh` — porta única de verificação (orçamento, segredos, arquitetura, lint, typecheck, testes, build).
- `scripts/check-architecture.py` — validador mecânico das regras de módulo.
- `.agents/hooks/guard.sh` — guardrails determinísticos locais.
