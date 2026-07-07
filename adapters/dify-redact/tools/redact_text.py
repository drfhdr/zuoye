from collections.abc import Generator
from pathlib import Path
import sys
from typing import Any

from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage

PLUGIN_SRC = Path(__file__).resolve().parents[1] / "src"
if str(PLUGIN_SRC) not in sys.path:
    sys.path.insert(0, str(PLUGIN_SRC))

from modeio_client import (  # noqa: E402
    CompletedRedaction,
    ModeIOApiConfig,
    ModeIORedactClient,
    RedactApiError,
    RedactionTimeout,
    build_dify_metadata,
    generate_idempotency_key,
    problem_output,
    redaction_metadata,
    terminal_error_output,
    timeout_output,
)


class RedactTextTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage, None, None]:
        client = ModeIORedactClient(
            ModeIOApiConfig(
                base_url=str(self.runtime.credentials.get("base_url") or ""),
                api_key=str(self.runtime.credentials.get("api_key") or ""),
            )
        )
        try:
            created = client.create_text_redaction(
                text=str(tool_parameters.get("text") or ""),
                content_type=str(tool_parameters.get("content_type") or "text/plain"),
                idempotency_key=generate_idempotency_key("dify-redact-text"),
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

        yield self.create_text_message(_decode_text_result(result))
        yield self.create_json_message(redaction_metadata(result.job))

def _decode_text_result(result: CompletedRedaction) -> str:
    mime_type = str(result.output_file.get("mime_type") or "text/plain").split(";", 1)[0].strip().lower()
    if mime_type not in {"text/plain", "text/markdown"}:
        return result.content.decode("utf-8", errors="replace")
    return result.content.decode("utf-8")
