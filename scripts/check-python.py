#!/usr/bin/env python3
"""Compile current Python files and check lightweight adapter invariants."""

from __future__ import annotations

import ast
import compileall
import os
from pathlib import Path
import sys


ROOT = Path(__file__).resolve().parents[1]
CHECK_DIRS = ["apps", "engines", "adapters", "scripts", "workers"]
VENV_PYTHON_CANDIDATES = (ROOT / ".venv/Scripts/python.exe", ROOT / ".venv/bin/python")
SKIP_DIR_NAMES = {".git", ".idea", ".pytest_cache", ".venv", "__pycache__", "node_modules", "venv"}
# Adapter 是薄客户端（invariants.md 第 1/2 条）：import 白名单 = stdlib + 以下第三方 + adapter 内部模块。
ADAPTER_IMPORT_ALLOWLIST = {"requests", "dify_plugin"}


def iter_python_files(path: Path):
    for file_path in sorted(path.rglob("*.py")):
        if SKIP_DIR_NAMES.intersection(file_path.relative_to(ROOT).parts):
            continue
        yield file_path


def check_dify_idempotency_headers() -> bool:
    sys.path.insert(0, str(ROOT / "adapters/dify-redact/src"))
    from modeio_client import ModeIOApiConfig, RedactApiEndpoints

    endpoints = RedactApiEndpoints(
        ModeIOApiConfig(
            base_url="https://api.modeio.example",
            api_key="mk_test_placeholder",
        )
    )
    headers = endpoints.create_headers(" idem-test-key ")
    if headers.get("Authorization") != "Bearer mk_test_placeholder":
        print("Dify create headers are missing Authorization.", file=sys.stderr)
        return False
    if headers.get("Idempotency-Key") != "idem-test-key":
        print("Dify create headers are missing trimmed Idempotency-Key.", file=sys.stderr)
        return False

    for value in (None, "", "   "):
        try:
            endpoints.create_headers(value)
        except ValueError:
            continue
        print("Dify create headers accepted a blank Idempotency-Key.", file=sys.stderr)
        return False

    return True


def check_adapter_boundaries() -> bool:
    """AST 级 import 白名单：覆盖 adapters/ 下所有子目录的全部 Python 文件。"""
    ok = True
    adapters_root = ROOT / "adapters"
    if not adapters_root.exists():
        return ok
    for adapter_dir in sorted(p for p in adapters_root.iterdir() if p.is_dir()):
        py_files = list(iter_python_files(adapter_dir))
        local_modules = {path.stem for path in py_files}
        for path in py_files:
            tree = ast.parse(path.read_text(encoding="utf-8"))
            for node in ast.walk(tree):
                modules: list[str] = []
                if isinstance(node, ast.Import):
                    modules = [alias.name.split(".")[0] for alias in node.names]
                elif isinstance(node, ast.ImportFrom):
                    if node.level:
                        continue  # 相对导入属于 adapter 内部。
                    if node.module:
                        modules = [node.module.split(".")[0]]
                for module in modules:
                    if module in sys.stdlib_module_names:
                        continue
                    if module in ADAPTER_IMPORT_ALLOWLIST or module in local_modules:
                        continue
                    print(
                        f"Adapter boundary violation in {path}: import {module} "
                        f"不在白名单（stdlib + {sorted(ADAPTER_IMPORT_ALLOWLIST)} + adapter 内部模块）。"
                        "违反 invariants.md 第 1/2 条：adapter 只调用 ModeIO API，"
                        "不访问数据库、对象存储、引擎或计费模块。",
                        file=sys.stderr,
                    )
                    ok = False
    return ok


def check_engine_contract() -> bool:
    sys.path.insert(0, str(ROOT))
    from engines.redact.contract import RedactionEngineRequest
    from engines.redact.redact import run_redaction

    input_bytes = b"hello modeio"
    result = run_redaction(
        RedactionEngineRequest(
            job_id="redact_job_test",
            request_id="req_test",
            input_source="text",
            input_type="text",
            input_filename=None,
            input_size_bytes=len(input_bytes),
            effective_policy_json={
                "source": "request",
                "version": "request-v1",
                "enabled_categories": [],
                "custom_terms": [],
            },
            redaction_style="mask",
            input_bytes=input_bytes,
        )
    )

    if result.status != "completed":
        print("Engine wrapper did not return completed.", file=sys.stderr)
        return False
    if result.output_bytes != input_bytes:
        print("Engine wrapper changed bytes when detection is disabled.", file=sys.stderr)
        return False
    if result.detected_categories or result.redaction_count != 0 or result.warnings:
        print("Engine wrapper returned unexpected metadata with detection disabled.", file=sys.stderr)
        return False
    return True


def find_venv_python() -> Path | None:
    for candidate in VENV_PYTHON_CANDIDATES:
        if candidate.exists():
            return candidate
    return None


def main() -> int:
    venv_python = find_venv_python()
    if venv_python is not None and Path(sys.prefix).resolve() != (ROOT / ".venv").resolve():
        os.execv(str(venv_python), [str(venv_python), str(Path(__file__).resolve())])

    ok = True
    for name in CHECK_DIRS:
        path = ROOT / name
        if path.exists():
            ok = all(compileall.compile_file(str(file_path), quiet=1) for file_path in iter_python_files(path)) and ok

    ok = check_dify_idempotency_headers() and ok
    ok = check_adapter_boundaries() and ok
    ok = check_engine_contract() and ok
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
