## Spec
- Link: `specs/active/<slug>.md` *(ou justifique por que a mudança é trivial e dispensa spec)*

## Antes e Depois
- **Módulos impactados (`api` / `impl`):** `<ex.: orders:impl, billing:api>`
- **Resumo da mudança:** `<o que mudou e por quê>`

## Evidência da Finish Line
- **Saída de `./scripts/verify.sh --full`:** `<colar resumo ou confirmar CI verde>`
- **Validação externa (Client Agent / preview):** `<evidência do teste no build real ou "N/A - mudança interna">`

## Checklist
- [ ] `./scripts/verify.sh --full` passou localmente sem ignorar erros.
- [ ] Não há novas dependências externas sem aprovação explícita.
- [ ] Nenhum segredo ou arquivo `.env` foi adicionado.
- [ ] Alterações em governança (`AGENTS.md`, `architecture.rules.json`, hooks ou CI) têm aprovação humana.
