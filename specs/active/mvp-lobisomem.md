# Spec: MVP Completo — Lobisomem da Vila

- **Status:** `em-execucao`
- **Responsável / Sessão:** `OpenBot (main)`
- **Base Git (branch/tag):** `main`

## 1. Objetivo e fora de escopo
- **Objetivo:** Entregar um jogo web mobile-first de Lobisomem em português (PT-BR), hospedado no GitHub Pages, 100% client-side, com narração por voz neural local (Piper TTS + fallback Web Speech + trilha ambiente Web Audio), 18 personagens completos de referência, 6 sets balanceados (3 otimizados para 10 jogadores) e avatares por emoji, foto da câmera ou fotos salvas de jogos anteriores.
- **Fora de escopo:** Backend/servidor multiplayer em tempo real (salas P2P entre vários celulares ficam para fase futura).

## 2. Requisitos e critérios de aceite
- [x] Motor puro de regras com os 18 personagens de referência (Alcateia, Vila e Neutros) e ordem noturna fixa.
- [x] Sets prontos balanceados com destaque para 3 configurações de 10 jogadores + ajuste automático + editor manual com medidor de equilíbrio.
- [x] Avatares de jogador com suporte a emoji (com cor de anel), captura na hora por câmera/arquivo e reutilização de fotos salvas de partidas anteriores em `localStorage`.
- [x] Narração em PT-BR 100% client-side com modelo neural local (`@mintplex-labs/piper-tts-web`), cache em OPFS, pré-síntese/fila, fallback automático para Web Speech API e som ambiente/SFX com *audio ducking* via Web Audio API.
- [x] Modos **Mesa Guiada (sem moderador, passa-o-celular)** e **Modo Moderador**.
- [ ] Arquitetura modular `api`/`impl` com 0 violações em `scripts/check-architecture.py`, `./scripts/verify.sh --full` verde, testes Vitest + Playwright E2E passando no CI e deploy automático no GitHub Pages.

## 3. Finish Line (validação fora do código)
- **Ambiente/build real:** `npm run preview` (`http://127.0.0.1:4173`) e `https://maax103.github.io/lobisomem-vila/`
- **Roteiro de validação como usuário final:**
  1. Abrir a URL publicada no GitHub Pages sem erros 404 ou exceções de console.
  2. Configurar 10 jogadores com avatares de emoji e foto salva, escolher um set de 10 jogadores, iniciar partida e avançar por revelação de papéis, noite narrada, amanhecer, debate e votação.
  3. Confirmar persistência dos jogadores e fotos após recarregar a página.
- **Evidência exigida:** Saída verde de `./scripts/verify.sh --full`, workflows `Guardrails` e `Deploy GitHub Pages` com sucesso no GitHub Actions e validação interativa da URL publicada no navegador.

## 4. Antes e Depois
- **Estado atual:** Repositório recém-instanciado a partir de `maax103/agent-project-template`.
- **Arquitetura proposta:**
  - `src/domain/{api,impl}` — tipos, 18 papéis, 6 presets, balanceamento e máquina de estados pura do jogo.
  - `src/storage/{api,impl}` — persistência em `localStorage` de jogadores, galeria de fotos anteriores, última turma e preferências de áudio + compressor/recortador de fotos via `<canvas>`.
  - `src/narration/{api,impl}` — construtor de falas em PT-BR, adaptador Piper TTS (WASM/OPFS), adaptador Web Speech, sintetizador Web Audio (ambiente + ducking + SFX) e controlador de fila.
  - `src/app/` — *composition root* React + Tailwind v4 mobile-first + PWA.
- **Impacto arquitetural:** Nenhum ajuste em `architecture.rules.json` necessário; `src/app` está listado em `composition_roots`.

## 5. Tarefas atômicas
- [x] `T1` — Provisionar Node LTS, repositório template e toolchain Vite/React/TS/Tailwind/Vitest/Playwright.
- [x] `T2` — Implementar `src/domain`, `src/storage` e `src/narration` respeitando fronteiras `api`/`impl`.
- [x] `T3` — Construir UI mobile-first completa e PWA em `src/app` e `public/`.
- [x] `T4` — Criar suíte Vitest (unitário + integração) e Playwright E2E + pipelines GitHub Actions.
- [ ] `T5` — Executar `./scripts/verify.sh --full`, publicar no GitHub Pages e validar site publicado.

## 6. Diário de retomada
- `2026-11-28` — **Concluído:** `T1..T4` (verify.sh --full verde e preview validado) | **Próximo:** `T5` (push, CI/CD e validação do GitHub Pages).
