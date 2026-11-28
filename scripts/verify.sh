#!/usr/bin/env bash
# Porta única de verificação determinística do repositório.
# Uso:
#   ./scripts/verify.sh            # Verificação rápida (orçamento, integridade, segredos, arquitetura + lint/typecheck/test)
#   ./scripts/verify.sh --staged   # Modo pre-commit (verifica apenas arquivos em staging)
#   ./scripts/verify.sh --full     # Verificação completa (+ build + autoteste dos hooks)
#   ./scripts/verify.sh --ci       # Alias para --full no ambiente de CI

set -euo pipefail

# ==============================================================================
# CONFIGURAÇÃO DO PROJETO (preencher ao instanciar o template)
# Deixe vazio ("") para etapas ainda não configuradas.
# ==============================================================================
CMD_LINT="${CMD_LINT:-npm run lint}"
CMD_TYPECHECK="${CMD_TYPECHECK:-npm run typecheck}"
CMD_TEST="${CMD_TEST:-npm test}"
CMD_BUILD="${CMD_BUILD:-npm run build}"
AGENTS_MAX_LINES="${AGENTS_MAX_LINES:-100}"

MODE="default"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --staged)
      MODE="staged"
      shift
      ;;
    --full|--ci)
      MODE="full"
      shift
      ;;
    --root)
      ROOT_DIR="$(cd "$2" && pwd)"
      shift 2
      ;;
    -h|--help)
      sed -n '2,6p' "${BASH_SOURCE[0]}"
      exit 0
      ;;
    *)
      echo "ERRO: opção desconhecida '$1'. Use --staged, --full, --ci ou --root <dir>." >&2
      exit 2
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
START_TS="$(date +%s)"

log_step() {
  echo "==> $1"
}

run_project_cmd() {
  local label="$1"
  local cmd="$2"
  if [[ -z "$cmd" ]]; then
    echo "    [ignorado] $label não configurado em scripts/verify.sh."
    return 0
  fi
  log_step "$label: $cmd"
  (cd "$ROOT_DIR" && bash -c "$cmd")
}

# 1. Orçamento de linhas do AGENTS.md (guardrail contra verbosidade)
log_step "Checando orçamento de linhas do AGENTS.md (máx: $AGENTS_MAX_LINES)"
if [[ ! -f "$ROOT_DIR/AGENTS.md" ]]; then
  echo "ERRO: AGENTS.md não encontrado na raiz ($ROOT_DIR)." >&2
  exit 1
fi
AGENTS_LINES="$(wc -l < "$ROOT_DIR/AGENTS.md" | tr -d '[:space:]')"
if (( AGENTS_LINES > AGENTS_MAX_LINES )); then
  echo "ERRO: AGENTS.md possui $AGENTS_LINES linhas (limite: $AGENTS_MAX_LINES). Mova detalhes para arquivos referenciados." >&2
  exit 1
fi
echo "    OK: AGENTS.md com $AGENTS_LINES/$AGENTS_MAX_LINES linhas."

# 2. Integridade básica de arquivos de governança (JSON válido e sintaxe bash)
log_step "Checando integridade de JSON e scripts shell"
python3 - "$ROOT_DIR" <<'PY'
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
for rel in ("architecture.rules.json", ".claude/settings.json"):
    p = root / rel
    if p.is_file():
        try:
            json.loads(p.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"ERRO: JSON inválido em {rel}: {exc}", file=sys.stderr)
            sys.exit(1)
PY

while IFS= read -r -d '' sh_file; do
  bash -n "$sh_file"
done < <(find "$ROOT_DIR" -maxdepth 3 -type f -name "*.sh" ! -path "*/.git/*" ! -path "*/.worktrees/*" -print0)
echo "    OK: governança íntegra."

# 3. Varredura rápida de segredos e arquivos sensíveis
log_step "Checando segredos e arquivos sensíveis (modo: $MODE)"
python3 - "$ROOT_DIR" "$MODE" <<'PY'
import os
import re
import subprocess
import sys
from pathlib import Path

root = Path(sys.argv[1])
mode = sys.argv[2]

def list_target_files() -> list[Path]:
    in_git = (root / ".git").exists()
    if in_git:
        if mode == "staged":
            cmd = ["git", "-C", str(root), "diff", "--cached", "--name-only", "--diff-filter=ACM", "-z"]
        else:
            cmd = ["git", "-C", str(root), "ls-files", "-z", "--cached", "--others", "--exclude-standard"]
        res = subprocess.run(cmd, capture_output=True)
        if res.returncode == 0:
            items = [p for p in res.stdout.decode("utf-8", "replace").split("\0") if p]
            return [root / rel for rel in items if (root / rel).is_file()]

    skip_dirs = {".git", ".worktrees", "node_modules", ".venv", "venv", "dist", "build", "target", "__pycache__"}
    files: list[Path] = []
    for p in root.rglob("*"):
        if not p.is_file():
            continue
        rel_parts = p.relative_to(root).parts
        if any(part in skip_dirs for part in rel_parts):
            continue
        files.append(p)
    return files

forbidden_exact = {".env", "id_rsa", "id_ed25519", ".npmrc", ".pypirc", "credentials.json"}
forbidden_suffixes = (".pem", ".key", ".p12", ".pfx")
allowed_env_examples = {".env.example", ".env.sample", ".env.template"}

# Padrões montados dinamicamente para evitar falso positivo neste próprio scanner.
secret_patterns = [
    ("AWS Access Key", re.compile("AKIA" + r"[0-9A-Z]{16}")),
    ("GitHub Classic Token", re.compile("ghp_" + r"[A-Za-z0-9]{20,}")),
    ("GitHub Fine-Grained PAT", re.compile("github_pat_" + r"[A-Za-z0-9_]{20,}")),
    ("OpenAI / Anthropic Key", re.compile("sk-" + r"(?:proj-|ant-)?[A-Za-z0-9_-]{20,}")),
    ("Slack Token", re.compile("xox" + r"[baprs]-[A-Za-z0-9-]{10,}")),
    ("Chave Privada PEM", re.compile("-----BEGIN " + r"(?:[A-Z0-9 ]+ )?PRIVATE KEY-----")),
]

findings: list[str] = []
scanned = 0
for path in list_target_files():
    rel = path.relative_to(root).as_posix()
    name = path.name

    if name not in allowed_env_examples:
        if name in forbidden_exact or name.startswith(".env.") or name.endswith(forbidden_suffixes):
            findings.append(f"- Arquivo sensível não permitido no repositório: {rel}")
            continue

    # Ignora arquivos binários ou grandes (> 1 MB)
    try:
        if path.stat().st_size > 1_048_576:
            continue
        raw = path.read_bytes()
    except OSError:
        continue

    if b"\0" in raw:
        continue

    scanned += 1
    text = raw.decode("utf-8", "replace")
    for idx, line in enumerate(text.splitlines(), start=1):
        for label, pat in secret_patterns:
            if pat.search(line):
                findings.append(f"- Possível segredo ({label}) em {rel}:{idx}")

if findings:
    print("ERRO: problemas de segurança detectados:", file=sys.stderr)
    print("\n".join(findings), file=sys.stderr)
    sys.exit(1)

print(f"    OK: {scanned} arquivo(s) verificado(s), nenhum segredo detectado.")
PY

if command -v gitleaks >/dev/null 2>&1; then
  log_step "Executando gitleaks (camada extra instalada)"
  if [[ "$MODE" == "staged" ]]; then
    (cd "$ROOT_DIR" && gitleaks protect --staged --no-banner)
  else
    (cd "$ROOT_DIR" && gitleaks detect --source . --no-banner)
  fi
fi

# 4. Validação arquitetural (api vs impl)
ARCH_SCRIPT="$ROOT_DIR/scripts/check-architecture.py"
if [[ ! -f "$ARCH_SCRIPT" ]]; then
  ARCH_SCRIPT="$SCRIPT_DIR/check-architecture.py"
fi
log_step "Checando modularização arquitetural (api vs impl)"
python3 "$ARCH_SCRIPT" --root "$ROOT_DIR"

# No modo --staged (pre-commit), encerramos após as checagens rápidas acima.
if [[ "$MODE" == "staged" ]]; then
  ELAPSED="$(( $(date +%s) - START_TS ))"
  echo "OK: verificação --staged concluída em ${ELAPSED}s."
  exit 0
fi

# 5. Comandos configurados do projeto (lint -> typecheck -> test)
run_project_cmd "Lint" "$CMD_LINT"
run_project_cmd "Typecheck" "$CMD_TYPECHECK"
run_project_cmd "Testes" "$CMD_TEST"

# 6. Etapas completas (--full / --ci)
if [[ "$MODE" == "full" ]]; then
  run_project_cmd "Build" "$CMD_BUILD"
  if [[ -x "$ROOT_DIR/.agents/hooks/guard.sh" ]]; then
    log_step "Executando autoteste dos guardrails (.agents/hooks/guard.sh --self-test)"
    "$ROOT_DIR/.agents/hooks/guard.sh" --self-test
  fi
fi

ELAPSED="$(( $(date +%s) - START_TS ))"
echo "OK: verificação ($MODE) concluída com sucesso em ${ELAPSED}s."
