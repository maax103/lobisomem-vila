# Lobisomem da Vila

Jogo web de dedução social (**Lobisomem / Cidade Dorme**) feito para jogar em roda de amigos presencialmente no celular, **100% client-side** e hospedado no GitHub Pages.

## Destaques
- **Feito para roda de 10 jogadores (e grupos de 4 a 16+):** 3 presets prontos balanceados especificamente para 10 pessoas (*Clássico 10*, *Intrigas & Blefe 10* e *Lua de Sangue 10*), além de *Roda Compacta*, *Vila Grande* e *Personalizado* com medidor de equilíbrio em tempo real.
- **18 personagens completos de referência:**
  - **Alcateia:** Lobisomem, Lobisomem Alfa, Lobisomem Solitário, Lacaio.
  - **Vila:** Aldeão, Vidente, Vidente Aprendiz, Guardião, Bruxa, Caçador, Maçom, Prefeito, Menininha, Ancião.
  - **Neutros:** Cupido, Bobo da Corte, Amaldiçoado, Líder de Culto.
- **Avatares com Emoji ou Foto:** escolha emoji com anel colorido, tire foto na hora pela câmera/galeria ou reutilize fotos e jogadores salvos de jogos anteriores.
- **Narração local em PT-BR:** modelo de fala neural rodando direto no navegador via `@mintplex-labs/piper-tts-web` (ONNX/WASM com cache offline em OPFS), com *fallback* automático para a Web Speech API e som ambiente + efeitos sonoros via Web Audio API com *audio ducking*.
- **Dois modos de condução:** **Mesa Guiada** (sem moderador, tela de segurar para revelar e proteção contra espiadas) e **Modo Moderador**.

## Desenvolvimento e Pipeline de Testes

```bash
npm install
npm run dev           # Servidor local Vite
./scripts/verify.sh --full  # Guardrails, arquitetura, lint, typecheck, Vitest e build
npm run test:e2e      # Testes E2E com Playwright (mobile e desktop)
```

## Deploy no GitHub Pages
A cada `push` na branch `main`, o workflow `.github/workflows/deploy-pages.yml` executa toda a suíte de verificação (`verify.sh --ci` + Playwright E2E) e publica automaticamente o build em `https://maax103.github.io/lobisomem-vila/`.
