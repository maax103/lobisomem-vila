#!/usr/bin/env bash
# Gerencia git worktrees isolados em .worktrees/ para execução paralela de agentes.
# Uso:
#   ./scripts/worktree.sh spawn <slug> [--base <ref>]
#   ./scripts/worktree.sh list
#   ./scripts/worktree.sh clean <slug> [--force]

set -euo pipefail

ROOT_DIR="${WORKTREE_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"

usage() {
  cat <<'EOF'
Uso: ./scripts/worktree.sh <comando> [opções]

Comandos:
  spawn <slug> [--base <ref>]   Cria .worktrees/<slug> na branch agent/<slug>
  list                          Lista worktrees ativos e status de alterações
  clean <slug> [--force]        Remove worktree e branch após integração na main
  help                          Exibe esta ajuda
EOF
}

validate_slug() {
  local slug="$1"
  if [[ -z "$slug" ]]; then
    echo "ERRO: informe o <slug> da tarefa (ex.: auth-oauth)." >&2
    exit 2
  fi
  if [[ "$slug" == *".."* ]] || [[ ! "$slug" =~ ^[a-z0-9][a-z0-9._-]{0,62}$ ]]; then
    echo "ERRO: slug inválido '$slug'. Use apenas letras minúsculas, números, '.', '_' ou '-' (sem '..')." >&2
    exit 2
  fi
}

cmd_spawn() {
  local slug="${1:-}"
  shift || true
  validate_slug "$slug"

  local base_ref=""
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --base)
        base_ref="${2:-}"
        if [[ -z "$base_ref" ]]; then
          echo "ERRO: --base exige uma referência Git." >&2
          exit 2
        fi
        shift 2
        ;;
      *)
        echo "ERRO: opção desconhecida '$1' em spawn." >&2
        exit 2
        ;;
    esac
  done

  if [[ -z "$base_ref" ]]; then
    base_ref="$(git -C "$ROOT_DIR" symbolic-ref --quiet --short HEAD || echo "main")"
  fi

  if ! git -C "$ROOT_DIR" rev-parse --verify "${base_ref}^{commit}" >/dev/null 2>&1; then
    echo "ERRO: referência base '$base_ref' não encontrada ou repositório sem commits." >&2
    exit 1
  fi

  local worktree_dir="$ROOT_DIR/.worktrees/$slug"
  local branch_name="agent/$slug"

  if [[ -e "$worktree_dir" ]]; then
    echo "ERRO: worktree já existe em '$worktree_dir'." >&2
    exit 1
  fi

  if git -C "$ROOT_DIR" show-ref --verify --quiet "refs/heads/$branch_name"; then
    echo "ERRO: branch '$branch_name' já existe. Escolha outro slug ou limpe a antiga." >&2
    exit 1
  fi

  mkdir -p "$ROOT_DIR/.worktrees"
  git -C "$ROOT_DIR" worktree add -b "$branch_name" "$worktree_dir" "$base_ref"

  if [[ -x "$ROOT_DIR/.worktree-init.sh" ]]; then
    echo "==> Executando bootstrap opcional (.worktree-init.sh)"
    (cd "$ROOT_DIR" && "$ROOT_DIR/.worktree-init.sh" "$worktree_dir")
  fi

  echo "OK: worktree criado."
  echo "  Caminho: $worktree_dir"
  echo "  Branch:  $branch_name (base: $base_ref)"
  echo "  Próximo: após integrar na main, limpe com ./scripts/worktree.sh clean $slug"
}

cmd_list() {
  local wt_path=""
  local wt_branch=""
  local count=0

  print_entry() {
    local p="$1"
    local b="$2"
    [[ -z "$p" ]] && return 0
    local state="limpo"
    if [[ -d "$p" ]] && [[ -n "$(git -C "$p" status --porcelain 2>/dev/null || true)" ]]; then
      state="alterações pendentes"
    fi
    local label="${b#refs/heads/}"
    [[ -z "$label" ]] && label="(detached)"
    printf -- "- %-28s | %s | [%s]\n" "$label" "$p" "$state"
    count=$((count + 1))
  }

  while IFS= read -r line; do
    case "$line" in
      worktree\ *)
        wt_path="${line#worktree }"
        wt_branch=""
        ;;
      branch\ *)
        wt_branch="${line#branch }"
        ;;
      detached)
        wt_branch="(detached)"
        ;;
      "")
        print_entry "$wt_path" "$wt_branch"
        wt_path=""
        wt_branch=""
        ;;
    esac
  done < <(git -C "$ROOT_DIR" worktree list --porcelain && echo "")

  if (( count == 0 )); then
    echo "Nenhum worktree encontrado."
  fi
}

cmd_clean() {
  local slug="${1:-}"
  shift || true
  validate_slug "$slug"

  local force=false
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --force)
        force=true
        shift
        ;;
      *)
        echo "ERRO: opção desconhecida '$1' em clean." >&2
        exit 2
        ;;
    esac
  done

  local worktree_dir="$ROOT_DIR/.worktrees/$slug"
  local branch_name="agent/$slug"

  if [[ ! -d "$worktree_dir" ]]; then
    echo "ERRO: worktree não encontrado em '$worktree_dir'." >&2
    exit 1
  fi

  if [[ -n "$(git -C "$worktree_dir" status --porcelain)" ]] && [[ "$force" == false ]]; then
    echo "ERRO: '$worktree_dir' possui alterações não commitadas. Faça commit/stash ou use --force." >&2
    exit 1
  fi

  if [[ "$force" == true ]]; then
    git -C "$ROOT_DIR" worktree remove --force "$worktree_dir"
  else
    git -C "$ROOT_DIR" worktree remove "$worktree_dir"
  fi
  git -C "$ROOT_DIR" worktree prune

  if git -C "$ROOT_DIR" show-ref --verify --quiet "refs/heads/$branch_name"; then
    if [[ "$force" == true ]]; then
      git -C "$ROOT_DIR" branch -D "$branch_name"
    else
      if ! git -C "$ROOT_DIR" branch -d "$branch_name"; then
        echo "AVISO: worktree removido, mas a branch '$branch_name' ainda não foi integrada na main (use 'git branch -D $branch_name' se quiser descartar)." >&2
        exit 1
      fi
    fi
  fi

  echo "OK: worktree '.worktrees/$slug' e branch '$branch_name' removidos."
}

SUBCMD="${1:-help}"
shift || true

case "$SUBCMD" in
  spawn) cmd_spawn "$@" ;;
  list)  cmd_list "$@" ;;
  clean) cmd_clean "$@" ;;
  help|-h|--help) usage ;;
  *)
    echo "ERRO: comando inválido '$SUBCMD'." >&2
    usage >&2
    exit 2
    ;;
esac
