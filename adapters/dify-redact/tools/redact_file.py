from collections.abc import Generator
import os
from pathlib import Path
import sys
from typing import Any
from urllib.parse import urljoin

from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage
import requests

PLUGIN_SRC = Path(__file__).resolve().parents[1] / "src"
if str(PLUGIN_SRC) not in sys.path:
    sys.path.insert(0, str(PLUGIN_SRC))

from modeio_client import (  # noqa: E402
    ModeIOApiConfig,
    ModeIORedactClient,
    RedactApiError,
    RedactionTimeout,
    build_dify_metadata,
    generate_idempotency_key,
    infer_file_type_hint,
    make_problem,
    problem_output,
    redaction_metadata,
    terminal_error_output,
    timeout_output,
)


class RedactFileTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage, None, None]:
        file = tool_parameters.get("file")
        if file is None:
            yield self.create_json_message(
                problem_output(
                    make_problem(
                        code="VALIDATION_FAILED",
                        detail="file is required.",
                        status=400,
                        retryable=False,
                    )
                )
            )
            return

        filename = str(getattr(file, "filename", None) or "input")
        mime_type = str(getattr(file, "mime_type", None) or "application/octet-stream")
        extension = getattr(file, "extension", None)
        client = ModeIORedactClient(
            ModeIOApiConfig(
                base_url=str(self.runtime.credentials.get("base_url") or ""),
                api_key=str(self.runtime.credentials.get("api_key") or ""),
            )
        )

        try:
            file_content = _read_dify_file_blob(file)
            created = client.create_file_redaction(
                file_content=file_content,
                filename=filename,
                mime_type=mime_type,
                type_hint=infer_file_type_hint(filename, extension, mime_type),
                idempotency_key=generate_idempotency_key("dify-redact-file"),
                metadata=build_dify_metadata(self.runtime.user_id, self.runtime.session_id),
            )
            job = client.poll_until_terminal(created)
            if isinstance(job, RedactionTimeout):
                yield self.create_json_message(timeout_output(job))
                return
            if job.get("status") != "completed":
                yield self.create_json_message(terminal_error_output(job))
                return

            result = client.download_completed_output(job)
        except RedactApiError as exc:
            yield self.create_json_message(problem_output(exc.problem))
            return

        yield self.create_blob_message(
            result.content,
            meta={
                "filename": result.output_file.get("filename"),
                "mime_type": result.output_file.get("mime_type"),
            },
        )
        yield self.create_json_message(redaction_metadata(result.job, include_download_url=True))

def _read_dify_file_blob(file: Any) -> bytes:
    url = str(getattr(file, "url", "") or "")
    if not url.startswith("/"):
        return file.blob

    files_url = _get_env_value("FILES_URL")
    if not files_url:
        raise RedactApiError(
            make_problem(
                code="DIFY_FILE_URL_UNSUPPORTED",
                detail="Dify provided a relative file URL. Set FILES_URL in adapters/dify-redact/.env to the Dify web base URL.",
                status=400,
                retryable=False,
            )
        )

    response = None
    try:
        response = requests.get(urljoin(files_url.rstrip("/") + "/", url.lstrip("/")), timeout=30)
        response.raise_for_status()
    except requests.RequestException as exc:
        raise RedactApiError(
            make_problem(
                code="DIFY_FILE_DOWNLOAD_FAILED",
                detail=str(exc),
                status=getattr(response, "status_code", 0) if response is not None else 0,
                retryable=True,
            )
        ) from exc
    return response.content


def _get_env_value(name: str, env_path: Path | None = None) -> str:
    value = (os.environ.get(name) or "").strip()
    if value:
        return value

    if env_path is None:
        env_path = Path(__file__).resolve().parents[1] / ".env"
    if not env_path.exists():
        return ""

    for line in env_path.read_text(encoding="utf-8").splitlines():
        if not line or line.lstrip().startswith("#") or "=" not in line:
            continue
        key, raw_value = line.split("=", 1)
        if key.strip() == name:
            return raw_value.strip().strip('"').strip("'")
    return ""
