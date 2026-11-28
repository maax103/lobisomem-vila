#!/usr/bin/env python3
"""Validador arquitetural agnóstico de linguagem para módulos api e impl.

Lê `architecture.rules.json` e garante que módulos respeitem fronteiras
entre contrato (`api`) e implementação (`impl`), sem dependências cíclicas.
Usa apenas a biblioteca padrão do Python 3.
"""

from __future__ import annotations

import argparse
from bisect import bisect_right
from dataclasses import dataclass
from datetime import date
import json
from pathlib import Path, PurePosixPath
import posixpath
import re
import sys


SOURCE_EXTENSIONS = {
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
    ".py", ".go", ".rs", ".java", ".kt", ".kts",
    ".swift", ".cs", ".php", ".rb", ".dart", ".ex", ".exs", ".scala",
}

C_STYLE_COMMENT_EXTS = {
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
    ".go", ".rs", ".java", ".kt", ".kts",
    ".swift", ".cs", ".php", ".dart", ".scala",
}

EXCEPTION_ENDPOINT_RE = re.compile(r"^[^:\s]+:(api|impl)$")


@dataclass(frozen=True)
class ModuleRef:
    module: str
    kind: str  # "api" ou "impl"

    @property
    def label(self) -> str:
        return f"{self.module}:{self.kind}"


@dataclass(frozen=True)
class ImportRef:
    line: int
    spec: str
    is_path_relative: bool = False
    python_dots: int = 0


@dataclass(frozen=True)
class Violation:
    file_rel: str
    line: int
    rule: str
    detail: str
    hint: str


def _parse_args() -> argparse.Namespace:
    default_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(
        description="Valida regras de modularização (api vs impl) a partir de architecture.rules.json."
    )
    parser.add_argument(
        "--root",
        default=str(default_root),
        help="Diretório raiz do repositório (padrão: raiz onde scripts/ está).",
    )
    parser.add_argument(
        "--config",
        default=None,
        help="Caminho do arquivo de regras (padrão: <root>/architecture.rules.json).",
    )
    parser.add_argument(
        "--strict-expiry",
        action="store_true",
        help="Falha caso alguma exceção em architecture.rules.json esteja com 'expires' vencido.",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Exibe módulos descobertos e arestas de dependência.",
    )
    return parser.parse_args()


def load_and_validate_config(config_path: Path) -> tuple[dict, list[re.Pattern[str]], list[str]]:
    """Carrega e valida `architecture.rules.json`, retornando (config, regexes, avisos_expiracao)."""
    if not config_path.is_file():
        raise ValueError(f"Arquivo de configuração não encontrado: {config_path}")

    try:
        data = json.loads(config_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"JSON inválido em {config_path}: {exc}") from exc

    if not isinstance(data, dict):
        raise ValueError(f"Configuração em {config_path} deve ser um objeto JSON.")

    for key in ("source_roots", "api_names", "impl_names", "exceptions"):
        if key not in data or not isinstance(data[key], list):
            raise ValueError(f"Campo obrigatório '{key}' ausente ou não é uma lista em {config_path}.")

    if "rules" not in data or not isinstance(data["rules"], dict):
        raise ValueError(f"Campo obrigatório 'rules' ausente ou não é um objeto em {config_path}.")

    data.setdefault("ignore_dirs", [])
    data.setdefault("composition_roots", [])
    data.setdefault("custom_import_patterns", [])

    expired_warnings: list[str] = []
    today = date.today()

    # Toda exceção declarada exige motivo e, quando presente, data válida em YYYY-MM-DD.
    for idx, exc in enumerate(data["exceptions"], start=1):
        if not isinstance(exc, dict):
            raise ValueError(f"Exceção #{idx} em {config_path} deve ser um objeto JSON.")
        src = exc.get("from", "")
        dst = exc.get("to", "")
        reason = exc.get("reason", "")
        if not isinstance(src, str) or not EXCEPTION_ENDPOINT_RE.match(src):
            raise ValueError(
                f"Exceção #{idx} com campo 'from' inválido ({src!r}). Use o formato '<modulo>:api' ou '<modulo>:impl'."
            )
        if not isinstance(dst, str) or not EXCEPTION_ENDPOINT_RE.match(dst):
            raise ValueError(
                f"Exceção #{idx} com campo 'to' inválido ({dst!r}). Use o formato '<modulo>:api' ou '<modulo>:impl'."
            )
        if not isinstance(reason, str) or not reason.strip():
            raise ValueError(
                f"Exceção #{idx} ('{src}' -> '{dst}') exige campo 'reason' não vazio explicando a justificativa."
            )

        expires_raw = exc.get("expires")
        if expires_raw is not None and expires_raw != "":
            if not isinstance(expires_raw, str):
                raise ValueError(f"Exceção #{idx} com campo 'expires' inválido ({expires_raw!r}). Use YYYY-MM-DD.")
            try:
                exp_date = date.fromisoformat(expires_raw)
            except ValueError as err:
                raise ValueError(
                    f"Exceção #{idx} com data 'expires' inválida ({expires_raw!r}). Use o formato YYYY-MM-DD."
                ) from err
            if exp_date < today:
                expired_warnings.append(
                    f"Exceção #{idx} ({src} -> {dst}) expirou em {expires_raw}. Revise ou remova de architecture.rules.json."
                )

    custom_patterns: list[re.Pattern[str]] = []
    for idx, pat in enumerate(data["custom_import_patterns"], start=1):
        if not isinstance(pat, str) or not pat.strip():
            raise ValueError(f"custom_import_patterns[{idx}] deve ser uma regex em texto não vazio.")
        try:
            compiled = re.compile(pat, re.MULTILINE)
        except re.error as err:
            raise ValueError(f"Regex inválida em custom_import_patterns[{idx}]: {err}") from err
        if compiled.groups < 1:
            raise ValueError(
                f"custom_import_patterns[{idx}] precisa de pelo menos 1 grupo de captura (...) para o módulo importado."
            )
        custom_patterns.append(compiled)

    return data, custom_patterns, expired_warnings


def _match_suffix_segment(
    seg: str,
    api_names: set[str],
    impl_names: set[str],
    allowed_modules: set[str] | None = None,
) -> ModuleRef | None:
    """Identifica segmentos no formato `<modulo>-api`, `<modulo>_impl` ou CamelCase `<Modulo>Api`."""
    for kind, names in (("api", api_names), ("impl", impl_names)):
        for kind_name in names:
            for sep in ("-", "_"):
                suffix = f"{sep}{kind_name}"
                if seg.endswith(suffix) and len(seg) > len(suffix):
                    mod = seg[: -len(suffix)]
                    if allowed_modules is None or mod in allowed_modules:
                        return ModuleRef(mod, kind)

    if allowed_modules:
        seg_lower = seg.lower()
        for mod in allowed_modules:
            mod_lower = mod.lower()
            for kind, names in (("api", api_names), ("impl", impl_names)):
                for kind_name in names:
                    if seg_lower == f"{mod_lower}{kind_name.lower()}":
                        return ModuleRef(mod, kind)

    return None


def classify_subpath(parts: tuple[str, ...] | list[str], config: dict) -> tuple[ModuleRef | None, bool]:
    """Classifica partes relativas a um `source_root` em `(ModuleRef, is_composition_root)`."""
    if not parts:
        return None, False

    first = parts[0]
    if first in config["composition_roots"]:
        return None, True

    api_names = set(config["api_names"])
    impl_names = set(config["impl_names"])

    # Layout A (aninhado): <modulo>/<api|impl>/...
    if len(parts) >= 2:
        second = parts[1]
        if second in api_names:
            return ModuleRef(first, "api"), False
        if second in impl_names:
            return ModuleRef(first, "impl"), False

    # Layout B (sufixo para monorepo): <modulo>-api/... ou <modulo>_impl/...
    mod_ref = _match_suffix_segment(first, api_names, impl_names)
    return mod_ref, False


def classify_repo_parts(parts: tuple[str, ...] | list[str], config: dict) -> tuple[ModuleRef | None, bool]:
    """Classifica um caminho relativo à raiz do repositório."""
    if parts and parts[0] in config["source_roots"]:
        return classify_subpath(parts[1:], config)
    return None, False


def discover_files(root: Path, config: dict) -> list[tuple[Path, str, ModuleRef | None, bool]]:
    """Percorre `source_roots` ignorando pastas não produtivas e classifica arquivos."""
    ignore_dirs = set(config["ignore_dirs"])
    results: list[tuple[Path, str, ModuleRef | None, bool]] = []

    for src_root_name in config["source_roots"]:
        src_root = root / src_root_name
        if not src_root.is_dir():
            continue
        for path in sorted(src_root.rglob("*")):
            if not path.is_file():
                continue
            rel_parts = path.relative_to(root).parts
            if any(part in ignore_dirs for part in rel_parts):
                continue
            if path.suffix.lower() not in SOURCE_EXTENSIONS:
                continue
            mod_ref, is_comp = classify_repo_parts(rel_parts, config)
            results.append((path, PurePosixPath(*rel_parts).as_posix(), mod_ref, is_comp))

    return results


def strip_comments_preserve_lines(text: str, ext: str) -> str:
    """Remove comentários preservando quebras de linha para manter números de linha exatos."""
    if ext in C_STYLE_COMMENT_EXTS:
        text = re.sub(
            r"/\*[\s\S]*?\*/",
            lambda m: "".join("\n" if ch == "\n" else " " for ch in m.group(0)),
            text,
        )

    if ext in {".py", ".rb", ".ex", ".exs"}:
        line_comment_tokens: tuple[str, ...] = ("#",)
    elif ext == ".php":
        line_comment_tokens = ("//", "#")
    elif ext in C_STYLE_COMMENT_EXTS:
        line_comment_tokens = ("//",)
    else:
        line_comment_tokens = ("//", "#")

    cleaned_lines: list[str] = []
    for line in text.splitlines(keepends=True):
        in_single = False
        in_double = False
        escaped = False
        cut_at = None
        for i, ch in enumerate(line):
            if escaped:
                escaped = False
                continue
            if ch == "\\" and (in_single or in_double):
                escaped = True
                continue
            if ch == "'" and not in_double:
                in_single = not in_single
                continue
            if ch == '"' and not in_single:
                in_double = not in_double
                continue
            if not in_single and not in_double and any(line.startswith(tok, i) for tok in line_comment_tokens):
                cut_at = i
                break
        if cut_at is not None:
            ending = "\n" if line.endswith("\n") else ""
            cleaned_lines.append(line[:cut_at] + ending)
        else:
            cleaned_lines.append(line)

    return "".join(cleaned_lines)


def _line_starts(text: str) -> list[int]:
    starts = [0]
    idx = 0
    while (idx := text.find("\n", idx)) != -1:
        starts.append(idx + 1)
        idx += 1
    return starts


def extract_imports(
    text: str,
    ext: str,
    config: dict,
    custom_patterns: list[re.Pattern[str]],
) -> list[ImportRef]:
    """Extrai referências de importação por linguagem e regex customizadas."""
    cleaned = strip_comments_preserve_lines(text, ext)
    starts = _line_starts(cleaned)
    found: list[ImportRef] = []

    def add(offset: int, raw_spec: str) -> None:
        spec = raw_spec.strip()
        if not spec:
            return
        line = bisect_right(starts, offset)
        if spec.startswith(("./", "../")):
            found.append(ImportRef(line=line, spec=spec, is_path_relative=True))
        elif ext == ".py" and spec.startswith("."):
            dots = len(spec) - len(spec.lstrip("."))
            found.append(ImportRef(line=line, spec=spec.lstrip("."), python_dots=dots))
        else:
            found.append(ImportRef(line=line, spec=spec))

    if ext in {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"}:
        patterns = (
            (r"""^[ \t]*import[ \t]+['"]([^'"]+)['"]""", re.MULTILINE),
            (r"""\b(?:import|export)\b[^;]*?\bfrom[ \t]+['"]([^'"]+)['"]""", 0),
            (r"""\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)""", 0),
            (r"""\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)""", 0),
        )
        for pat, flags in patterns:
            for m in re.finditer(pat, cleaned, flags):
                add(m.start(1), m.group(1))

    elif ext == ".py":
        kind_words = set(config["api_names"]) | set(config["impl_names"])
        for m in re.finditer(r"^[ \t]*from[ \t]+([.\w]+)[ \t]+import[ \t]+([^\n]+)", cleaned, re.MULTILINE):
            base = m.group(1)
            add(m.start(1), base)
            for raw_sym in m.group(2).split("(")[0].split(","):
                sym = raw_sym.strip().split()[0] if raw_sym.strip() else ""
                if sym in kind_words:
                    add(m.start(2), f"{base}.{sym}")
        for m in re.finditer(r"^[ \t]*import[ \t]+([^\n;]+)", cleaned, re.MULTILINE):
            for part in m.group(1).split(","):
                mod = part.strip().split()[0] if part.strip() else ""
                if mod:
                    add(m.start(1), mod)

    elif ext == ".go":
        for m in re.finditer(r'\bimport\s*\(([\s\S]*?)\)', cleaned):
            base_off = m.start(1)
            for q in re.finditer(r'"([^"]+)"', m.group(1)):
                add(base_off + q.start(1), q.group(1))
        for m in re.finditer(r'^[ \t]*import[ \t]+(?:[\w._]+[ \t]+)?"([^"]+)"', cleaned, re.MULTILINE):
            add(m.start(1), m.group(1))

    elif ext in {".java", ".kt", ".kts", ".scala"}:
        for m in re.finditer(r"^[ \t]*import[ \t]+(?:static[ \t]+)?([\w.]+)", cleaned, re.MULTILINE):
            add(m.start(1), m.group(1))

    elif ext == ".rs":
        for m in re.finditer(r"^[ \t]*(?:pub\s+)?use[ \t]+([\w:]+)", cleaned, re.MULTILINE):
            add(m.start(1), m.group(1))

    elif ext == ".swift":
        for m in re.finditer(r"^[ \t]*import[ \t]+([\w.]+)", cleaned, re.MULTILINE):
            add(m.start(1), m.group(1))

    elif ext == ".cs":
        for m in re.finditer(r"^[ \t]*using[ \t]+(?:static[ \t]+)?([\w.]+)\s*;", cleaned, re.MULTILINE):
            add(m.start(1), m.group(1))

    elif ext == ".php":
        for m in re.finditer(r"^[ \t]*use[ \t]+([\w\\]+)", cleaned, re.MULTILINE):
            add(m.start(1), m.group(1))

    elif ext == ".rb":
        for m in re.finditer(r"""\brequire(?:_relative)?\s*\(?\s*['"]([^'"]+)['"]""", cleaned):
            spec = m.group(1)
            if "require_relative" in m.group(0) and not spec.startswith("."):
                spec = "./" + spec
            add(m.start(1), spec)

    elif ext == ".dart":
        for m in re.finditer(r"""^[ \t]*(?:import|export|part)[ \t]+['"]([^'"]+)['"]""", cleaned, re.MULTILINE):
            spec = m.group(1)
            if not spec.startswith(("dart:", "package:")) and not spec.startswith("."):
                spec = "./" + spec
            add(m.start(1), spec)

    elif ext in {".ex", ".exs"}:
        for m in re.finditer(r"^[ \t]*(?:alias|import|use|require)[ \t]+([\w.]+)", cleaned, re.MULTILINE):
            add(m.start(1), m.group(1))

    for pat in custom_patterns:
        for m in pat.finditer(cleaned):
            add(m.start(1), m.group(1))

    return found


def resolve_import_target(
    imp: ImportRef,
    file_rel: str,
    config: dict,
    known_modules: set[str],
) -> ModuleRef | None:
    """Resolve uma referência de import para um módulo `(api|impl)` interno do projeto."""
    file_dir = PurePosixPath(file_rel).parent.as_posix()

    if imp.is_path_relative:
        joined = posixpath.normpath(posixpath.join(file_dir, imp.spec))
        if joined.startswith(".."):
            return None
        parts = tuple(p for p in joined.split("/") if p and p != ".")
        mod_ref, _ = classify_repo_parts(parts, config)
        return mod_ref

    if imp.python_dots > 0:
        dir_parts = [p for p in file_dir.split("/") if p and p != "."]
        steps_up = imp.python_dots - 1
        if steps_up > len(dir_parts):
            return None
        base_parts = dir_parts[: len(dir_parts) - steps_up] if steps_up > 0 else dir_parts
        tail_parts = [p for p in imp.spec.split(".") if p]
        mod_ref, _ = classify_repo_parts(base_parts + tail_parts, config)
        return mod_ref

    spec = imp.spec
    if "/" in spec or "\\" in spec or "::" in spec:
        norm = spec.replace("\\", "/").replace("::", "/")
        segments = [s for s in norm.split("/") if s and s != "."]
    else:
        segments = [s for s in spec.split(".") if s]

    if not segments:
        return None

    source_roots = set(config["source_roots"])
    for idx, seg in enumerate(segments):
        if seg in source_roots and idx + 1 < len(segments):
            mod_ref, is_comp = classify_subpath(segments[idx + 1 :], config)
            if mod_ref is not None or is_comp:
                return mod_ref

    api_names = set(config["api_names"])
    impl_names = set(config["impl_names"])

    # Padrão adjacente `<modulo>/<api|impl>` mesmo quando import omite `src/` (ex.: alias `@app/...`)
    for idx in range(len(segments) - 1):
        mod_cand, kind_cand = segments[idx], segments[idx + 1]
        if mod_cand in known_modules:
            if kind_cand in api_names:
                return ModuleRef(mod_cand, "api")
            if kind_cand in impl_names:
                return ModuleRef(mod_cand, "impl")

    # Padrão por sufixo `<modulo>-api`, `<modulo>_impl` ou CamelCase `<Modulo>Api`
    for seg in segments:
        mod_ref = _match_suffix_segment(seg, api_names, impl_names, allowed_modules=known_modules)
        if mod_ref is not None:
            return mod_ref

    return None


def find_module_cycles(graph: dict[str, set[str]]) -> list[list[str]]:
    """Detecta ciclos entre módulos usando DFS e retorna ciclos canônicos únicos."""
    state: dict[str, int] = {}  # 0=não visitado, 1=em visita, 2=concluído
    stack: list[str] = []
    seen_canonical: set[tuple[str, ...]] = set()
    cycles: list[list[str]] = []

    def canonical_cycle(nodes: list[str]) -> tuple[str, ...]:
        min_idx = min(range(len(nodes)), key=lambda i: nodes[i])
        return tuple(nodes[min_idx:] + nodes[:min_idx])

    def dfs(node: str) -> None:
        state[node] = 1
        stack.append(node)
        for nxt in sorted(graph.get(node, ())):
            nxt_state = state.get(nxt, 0)
            if nxt_state == 1:
                canon = canonical_cycle(stack[stack.index(nxt) :])
                if canon not in seen_canonical:
                    seen_canonical.add(canon)
                    cycles.append(list(canon) + [canon[0]])
            elif nxt_state == 0:
                dfs(nxt)
        stack.pop()
        state[node] = 2

    for node in sorted(graph):
        if state.get(node, 0) == 0:
            dfs(node)

    return cycles


def analyze_repository(
    root: Path,
    config_path: Path,
    verbose: bool = False,
    strict_expiry: bool = False,
) -> tuple[int, str]:
    """Executa toda a análise arquitetural e retorna `(exit_code, relatório)`."""
    config, custom_patterns, expired_warnings = load_and_validate_config(config_path)
    rules = config["rules"]
    allowed_exceptions = {(e["from"], e["to"]) for e in config["exceptions"]}

    lines: list[str] = [f"AVISO: {w}" for w in expired_warnings]
    violations: list[Violation] = []

    if strict_expiry and expired_warnings:
        for w in expired_warnings:
            violations.append(
                Violation(
                    file_rel=config_path.name,
                    line=1,
                    rule="expired_exception",
                    detail=w,
                    hint="Remova a exceção ou atualize a data após revisão humana.",
                )
            )

    discovered = discover_files(root, config)
    module_files = [(p, rel, ref) for (p, rel, ref, is_comp) in discovered if ref is not None and not is_comp]
    known_modules = {ref.module for _, _, ref in module_files}

    if not module_files and not violations:
        lines.append(f"OK: arquitetura válida (configuração íntegra; 0 módulos encontrados em {root}).")
        return 0, "\n".join(lines)

    module_graph: dict[str, set[str]] = {m: set() for m in known_modules}
    sample_edge: dict[tuple[str, str], tuple[str, int]] = {}
    debug_edges: list[str] = []

    for path, file_rel, src_ref in module_files:
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError as exc:
            violations.append(
                Violation(file_rel, 1, "io_error", f"Não foi possível ler o arquivo: {exc}", "Verifique permissões.")
            )
            continue

        for imp in extract_imports(text, path.suffix.lower(), config, custom_patterns):
            dst_ref = resolve_import_target(imp, file_rel, config, known_modules)
            if dst_ref is None or dst_ref == src_ref:
                continue

            debug_edges.append(f"  {file_rel}:{imp.line} | {src_ref.label} -> {dst_ref.label}")

            if src_ref.module != dst_ref.module:
                module_graph[src_ref.module].add(dst_ref.module)
                sample_edge.setdefault((src_ref.module, dst_ref.module), (file_rel, imp.line))

            # Invariante absoluto: api nunca pode depender de impl (sem exceções).
            if rules.get("no_api_to_impl", True) and src_ref.kind == "api" and dst_ref.kind == "impl":
                violations.append(
                    Violation(
                        file_rel=file_rel,
                        line=imp.line,
                        rule="no_api_to_impl",
                        detail=f"{src_ref.label} importa {dst_ref.label}",
                        hint="Módulos 'api' nunca podem depender de 'impl'. Extraia o contrato necessário para 'api'.",
                    )
                )
                continue

            if src_ref.module == dst_ref.module:
                continue

            is_excepted = (src_ref.label, dst_ref.label) in allowed_exceptions

            if rules.get("no_impl_to_impl", True) and src_ref.kind == "impl" and dst_ref.kind == "impl" and not is_excepted:
                violations.append(
                    Violation(
                        file_rel=file_rel,
                        line=imp.line,
                        rule="no_impl_to_impl",
                        detail=f"{src_ref.label} importa {dst_ref.label}",
                        hint=f"Importe '{dst_ref.module}:api' em vez de '{dst_ref.label}', ou registre exceção justificada em architecture.rules.json.",
                    )
                )

            if rules.get("no_api_to_api", True) and src_ref.kind == "api" and dst_ref.kind == "api" and not is_excepted:
                violations.append(
                    Violation(
                        file_rel=file_rel,
                        line=imp.line,
                        rule="no_api_to_api",
                        detail=f"{src_ref.label} importa {dst_ref.label}",
                        hint="Evite acoplar contratos entre módulos ('api' -> 'api'). Integre via 'impl' ou registre exceção justificada.",
                    )
                )

    if rules.get("no_cycles", True):
        for cyc in find_module_cycles(module_graph):
            first_file, first_line = sample_edge.get((cyc[0], cyc[1]), ("<desconhecido>", 1))
            edge_trace = " | ".join(
                f"{u} -> {v} ({sample_edge[(u, v)][0]}:{sample_edge[(u, v)][1]})"
                for u, v in zip(cyc, cyc[1:])
                if (u, v) in sample_edge
            )
            violations.append(
                Violation(
                    file_rel=first_file,
                    line=first_line,
                    rule="no_cycles",
                    detail=f"Dependência cíclica detectada: {edge_trace or ' -> '.join(cyc)}",
                    hint="Quebre o ciclo movendo o contrato comum para uma camada 'api' dedicada ou invertendo a dependência.",
                )
            )

    if verbose:
        lines.append(f"Módulos encontrados ({len(known_modules)}): {', '.join(sorted(known_modules))}")
        lines.append(f"Arestas analisadas ({len(debug_edges)}):")
        lines.extend(debug_edges or ["  (nenhuma)"])

    if violations:
        lines.append(f"ERRO: {len(violations)} violação(ões) arquitetural(is) encontrada(s):")
        for v in violations:
            lines.append(f"- [{v.rule}] {v.file_rel}:{v.line} — {v.detail}")
            lines.append(f"  Correção: {v.hint}")
        return 1, "\n".join(lines)

    lines.append(
        f"OK: arquitetura válida ({len(known_modules)} módulo(s), {len(module_files)} arquivo(s), 0 violações)."
    )
    return 0, "\n".join(lines)


def main() -> int:
    args = _parse_args()
    root = Path(args.root).resolve()
    config_path = Path(args.config).resolve() if args.config else (root / "architecture.rules.json")

    try:
        code, report = analyze_repository(
            root,
            config_path,
            verbose=args.verbose,
            strict_expiry=args.strict_expiry,
        )
    except ValueError as exc:
        print(f"ERRO de configuração: {exc}", file=sys.stderr)
        return 1

    print(report)
    return code


if __name__ == "__main__":
    sys.exit(main())
