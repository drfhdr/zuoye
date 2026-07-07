from __future__ import annotations

import importlib.util
import json
from pathlib import Path
import sys
from typing import Any
from unittest.mock import patch

ADAPTER_ROOT = Path(__file__).resolve().parents[1]
SRC_ROOT = ADAPTER_ROOT / "src"
if str(SRC_ROOT) not in sys.path:
    sys.path.insert(0, str(SRC_ROOT))

from modeio_client import (  # noqa: E402
    CompletedRedaction,
    ModeIOApiConfig,
    ModeIORedactClient,
    POLL_DEADLINE_SECONDS,
    RedactApiError,
    RedactionTimeout,
    problem_output,
    redaction_metadata,
)


class FakeResponse:
    def __init__(self, status_code: int, json_data: dict[str, Any] | None = None, content: bytes = b"") -> None:
        self.status_code = status_code
        self._json_data = json_data
        self.content = content
        self.text = content.decode("utf-8", errors="replace")

    def json(self) -> dict[str, Any]:
        if self._json_data is None:
            raise ValueError("no json body")
        return self._json_data


class FakeSession:
    def __init__(self, responses: list[FakeResponse]) -> None:
        self._responses = responses
        self.calls: list[dict[str, Any]] = []

    def request(self, method: str, url: str, **kwargs: Any) -> FakeResponse:
        self.calls.append({"method": method, "url": url, **kwargs})
        if not self._responses:
            raise AssertionError("unexpected HTTP request")
        return self._responses.pop(0)


class FakeClock:
    def __init__(self) -> None:
        self.now = 0.0

    def __call__(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.now += seconds


def test_redact_text_success_downloads_body_and_transparent_metadata() -> None:
    completed_job = {
        "job_id": "redact_job_123",
        "request_id": "req_123",
        "status": "completed",
        "input_type": "text",
        "policy": {
            "source": "modeio_default",
            "version": "modeio-default-pii-v1",
            "enabled_categories": ["email", "phone", "id_number", "bank_card"],
            "custom_terms_count": 0,
        },
        "redaction_count": 1,
        "detected_categories": ["email"],
        "warnings": [],
        "output_file": {
            "filename": "redacted.txt",
            "mime_type": "text/plain",
            "size_bytes": 14,
            "expires_at": "2026-07-07T00:00:00Z",
            "download_url": "https://api.modeio.example/v1/redactions/redact_job_123/download?token=signed",
        },
    }
    session = FakeSession(
        [
            FakeResponse(
                202,
                {
                    "job_id": "redact_job_123",
                    "request_id": "req_123",
                    "status": "queued",
                    "retry_after_seconds": 1,
                    "policy": completed_job["policy"],
                },
            ),
            FakeResponse(200, completed_job),
            FakeResponse(200, content="hello [EMAIL]".encode("utf-8")),
        ]
    )
    client = ModeIORedactClient(
        ModeIOApiConfig(base_url="https://api.modeio.example", api_key="mk_test_key"),
        session=session,
        sleeper=lambda _seconds: None,
    )

    created = client.create_text_redaction(
        text="hello ada@example.com",
        idempotency_key="idem-key",
        metadata={"source": "dify"},
    )
    job = client.poll_until_terminal(created)
    assert not isinstance(job, RedactionTimeout)
    result = client.download_completed_output(job)
    metadata = redaction_metadata(result.job)

    assert result.content == b"hello [EMAIL]"
    assert metadata["job_id"] == "redact_job_123"
    assert metadata["redaction_count"] == 1
    assert metadata["detected_categories"] == ["email"]
    assert metadata["warnings"] == []
    assert session.calls[0]["headers"]["Authorization"] == "Bearer mk_test_key"
    assert session.calls[0]["headers"]["Idempotency-Key"] == "idem-key"
    assert session.calls[0]["json"]["input"]["kind"] == "text"
    assert session.calls[2]["url"].endswith("/v1/redactions/redact_job_123/download")


def test_poll_timeout_returns_structured_job_status() -> None:
    policy = {
        "source": "request",
        "version": "request-v1",
        "enabled_categories": ["email"],
        "custom_terms_count": 0,
    }
    processing_job = {
        "job_id": "redact_job_timeout",
        "request_id": "req_timeout",
        "status": "processing",
        "retry_after_seconds": 10,
        "policy": policy,
    }
    session = FakeSession(
        [
            FakeResponse(
                202,
                {
                    "job_id": "redact_job_timeout",
                    "request_id": "req_timeout",
                    "status": "queued",
                    "retry_after_seconds": 10,
                    "policy": policy,
                },
            ),
            *[FakeResponse(200, processing_job) for _ in range(30)],
        ]
    )
    clock = FakeClock()
    client = ModeIORedactClient(
        ModeIOApiConfig(base_url="https://api.modeio.example", api_key="mk_test_key"),
        session=session,
        sleeper=clock.sleep,
        clock=clock,
    )

    created = client.create_text_redaction("hello", "idem-timeout")
    result = client.poll_until_terminal(created)

    assert isinstance(result, RedactionTimeout)
    assert result.job["job_id"] == "redact_job_timeout"
    assert result.job["request_id"] == "req_timeout"
    assert result.job["status"] == "processing"
    assert result.job["retry_after_seconds"] == 10
    assert result.deadline_seconds == POLL_DEADLINE_SECONDS


def test_poll_timeout_does_not_request_after_deadline() -> None:
    clock = FakeClock()
    client = ModeIORedactClient(
        ModeIOApiConfig(base_url="https://api.modeio.example", api_key="mk_test_key"),
        session=FakeSession([]),
        sleeper=clock.sleep,
        clock=clock,
    )

    with patch("modeio_client.POLL_DEADLINE_SECONDS", 1):
        result = client.poll_until_terminal(
            {
                "job_id": "redact_job_timeout",
                "request_id": "req_timeout",
                "status": "processing",
                "retry_after_seconds": 10,
            }
        )

    assert isinstance(result, RedactionTimeout)
    assert result.job["job_id"] == "redact_job_timeout"
    assert result.deadline_seconds == 1
    assert clock.now == 1
    assert client._session.calls == []


def test_create_4xx_problem_preserves_code_and_detail() -> None:
    problem = {
        "type": "https://docs.modeio.com/errors/validation-failed",
        "title": "Validation failed",
        "status": 400,
        "detail": "input.text is required.",
        "code": "VALIDATION_FAILED",
        "request_id": "req_400",
        "retryable": False,
    }
    client = ModeIORedactClient(
        ModeIOApiConfig(base_url="https://api.modeio.example", api_key="mk_test_key"),
        session=FakeSession([FakeResponse(400, problem)]),
        sleeper=lambda _seconds: None,
    )

    try:
        client.create_text_redaction("", "idem-validation")
    except RedactApiError as exc:
        output = problem_output(exc.problem)
    else:
        raise AssertionError("expected RedactApiError")

    assert output["code"] == "VALIDATION_FAILED"
    assert output["detail"] == "input.text is required."
    assert output["problem"]["request_id"] == "req_400"


def test_create_file_redaction_sends_request_as_multipart_field() -> None:
    session = FakeSession(
        [
            FakeResponse(
                202,
                {
                    "job_id": "redact_job_file",
                    "request_id": "req_file",
                    "status": "queued",
                    "retry_after_seconds": 1,
                    "policy": {
                        "source": "modeio_default",
                        "version": "modeio-default-pii-v1",
                        "enabled_categories": ["email", "phone", "id_number", "bank_card"],
                        "custom_terms_count": 0,
                    },
                },
            )
        ]
    )
    client = ModeIORedactClient(
        ModeIOApiConfig(base_url="https://api.modeio.example", api_key="mk_test_key"),
        session=session,
        sleeper=lambda _seconds: None,
    )

    client.create_file_redaction(
        file_content=b"hello",
        filename="input.txt",
        mime_type="text/plain",
        type_hint="text",
        idempotency_key="idem-file",
        metadata={"source": "dify"},
    )

    call = session.calls[0]
    request_payload = json.loads(call["data"]["request"])
    assert request_payload == {
        "input": {"kind": "file", "type_hint": "text"},
        "metadata": {"source": "dify"},
    }
    assert set(call["files"]) == {"file"}
    assert call["files"]["file"] == ("input.txt", b"hello", "text/plain")


def test_redact_text_tool_returns_text_and_json_metadata() -> None:
    module = load_tool_module("redact_text_tool_test", ADAPTER_ROOT / "tools" / "redact_text.py")
    completed_job = _completed_job("text/plain")

    class FakeClient:
        def __init__(self, config: ModeIOApiConfig) -> None:
            assert config.base_url == "https://api.modeio.example"
            assert config.api_key == "mk_test_key"

        def create_text_redaction(self, **kwargs: Any) -> dict[str, Any]:
            assert kwargs["metadata"]["source"] == "dify"
            assert kwargs["text"] == "ada@example.com"
            assert kwargs["idempotency_key"].startswith("dify-redact-text-")
            return {"job_id": "redact_job_tool", "request_id": "req_tool", "status": "queued"}

        def poll_until_terminal(self, initial_job: dict[str, Any]) -> dict[str, Any]:
            return completed_job

        def download_completed_output(self, job: dict[str, Any]) -> CompletedRedaction:
            return CompletedRedaction(job=job, content=b"[EMAIL]", output_file=job["output_file"])

    with patch.object(module, "ModeIORedactClient", FakeClient):
        tool = module.RedactTextTool.from_credentials(
            {"base_url": "https://api.modeio.example", "api_key": "mk_test_key"}
        )
        messages = list(tool.invoke({"text": "ada@example.com"}))

    assert messages[0].type.value == "text"
    assert messages[0].message.text == "[EMAIL]"
    assert messages[1].type.value == "json"
    assert messages[1].message.json_object["job_id"] == "redact_job_tool"
    assert messages[1].message.json_object["redaction_count"] == 1
    assert messages[1].message.json_object["detected_categories"] == ["email"]
    assert messages[1].message.json_object["warnings"] == []


def test_redact_file_tool_returns_blob_and_json_metadata() -> None:
    module = load_tool_module("redact_file_tool_test", ADAPTER_ROOT / "tools" / "redact_file.py")
    completed_job = _completed_job("application/pdf")
    completed_job["output_file"]["filename"] = "input.redacted.pdf"

    class FakeFile:
        filename = "input.pdf"
        mime_type = "application/pdf"
        extension = "pdf"
        blob = b"%PDF-raw"

    class FakeClient:
        def __init__(self, config: ModeIOApiConfig) -> None:
            assert config.base_url == "https://api.modeio.example"
            assert config.api_key == "mk_test_key"

        def create_file_redaction(self, **kwargs: Any) -> dict[str, Any]:
            assert kwargs["file_content"] == b"%PDF-raw"
            assert kwargs["filename"] == "input.pdf"
            assert kwargs["mime_type"] == "application/pdf"
            assert kwargs["type_hint"] == "pdf"
            assert kwargs["idempotency_key"].startswith("dify-redact-file-")
            return {"job_id": "redact_job_tool", "request_id": "req_tool", "status": "queued"}

        def poll_until_terminal(self, initial_job: dict[str, Any]) -> dict[str, Any]:
            return completed_job

        def download_completed_output(self, job: dict[str, Any]) -> CompletedRedaction:
            return CompletedRedaction(job=job, content=b"%PDF-redacted", output_file=job["output_file"])

    with patch.object(module, "ModeIORedactClient", FakeClient):
        tool = module.RedactFileTool.from_credentials(
            {"base_url": "https://api.modeio.example", "api_key": "mk_test_key"}
        )
        messages = list(tool.invoke({"file": FakeFile()}))

    assert messages[0].type.value == "blob"
    assert messages[0].message.blob == b"%PDF-redacted"
    assert messages[0].meta["filename"] == "input.redacted.pdf"
    assert messages[0].meta["mime_type"] == "application/pdf"
    assert messages[1].type.value == "json"
    assert messages[1].message.json_object["download_url"].endswith("signed")


def test_redact_file_tool_downloads_relative_dify_file_url_with_files_url() -> None:
    module = load_tool_module("redact_file_relative_url_tool_test", ADAPTER_ROOT / "tools" / "redact_file.py")
    completed_job = _completed_job("application/pdf")

    class FakeFile:
        filename = "input.pdf"
        mime_type = "application/pdf"
        extension = "pdf"
        url = "/files/file-id/file-preview?sign=signed"

        @property
        def blob(self) -> bytes:
            raise AssertionError("relative URL should be downloaded through FILES_URL")

    class FakeDownloadResponse:
        status_code = 200
        content = b"%PDF-from-dify"

        def raise_for_status(self) -> None:
            return None

    class FakeClient:
        def __init__(self, config: ModeIOApiConfig) -> None:
            assert config.base_url == "https://api.modeio.example"
            assert config.api_key == "mk_test_key"

        def create_file_redaction(self, **kwargs: Any) -> dict[str, Any]:
            assert kwargs["file_content"] == b"%PDF-from-dify"
            return {"job_id": "redact_job_tool", "request_id": "req_tool", "status": "queued"}

        def poll_until_terminal(self, initial_job: dict[str, Any]) -> dict[str, Any]:
            return completed_job

        def download_completed_output(self, job: dict[str, Any]) -> CompletedRedaction:
            return CompletedRedaction(job=job, content=b"%PDF-redacted", output_file=job["output_file"])

    with (
        patch.dict("os.environ", {"FILES_URL": "http://localhost"}, clear=False),
        patch.object(module.requests, "get", return_value=FakeDownloadResponse()) as request_get,
        patch.object(module, "ModeIORedactClient", FakeClient),
    ):
        tool = module.RedactFileTool.from_credentials(
            {"base_url": "https://api.modeio.example", "api_key": "mk_test_key"}
        )
        messages = list(tool.invoke({"file": FakeFile()}))

    request_get.assert_called_once_with(
        "http://localhost/files/file-id/file-preview?sign=signed",
        timeout=30,
    )
    assert messages[0].type.value == "blob"
    assert messages[0].message.blob == b"%PDF-redacted"


def test_redact_file_tool_reads_files_url_from_local_env_file(tmp_path: Path) -> None:
    module = load_tool_module("redact_file_local_env_tool_test", ADAPTER_ROOT / "tools" / "redact_file.py")
    env_path = tmp_path / ".env"
    env_path.write_text("FILES_URL=http://localhost\n", encoding="utf-8")

    with patch.dict("os.environ", {}, clear=True):
        assert module._get_env_value("FILES_URL", env_path=env_path) == "http://localhost"


def test_redact_file_tool_wraps_relative_url_download_failure() -> None:
    module = load_tool_module("redact_file_download_failure_tool_test", ADAPTER_ROOT / "tools" / "redact_file.py")

    class FakeFile:
        url = "/files/file-id/file-preview"

        @property
        def blob(self) -> bytes:
            raise AssertionError("relative URL should be downloaded through FILES_URL")

    with (
        patch.dict("os.environ", {"FILES_URL": "http://localhost"}, clear=True),
        patch.object(module.requests, "get", side_effect=module.requests.Timeout("timed out")),
    ):
        try:
            module._read_dify_file_blob(FakeFile())
        except RedactApiError as exc:
            output = problem_output(exc.problem)
        else:
            raise AssertionError("expected RedactApiError")

    assert output["code"] == "DIFY_FILE_DOWNLOAD_FAILED"
    assert "timed out" in output["detail"]


def load_tool_module(module_name: str, path: Path):
    spec = importlib.util.spec_from_file_location(module_name, path)
    if spec is None or spec.loader is None:
        raise AssertionError(f"could not load {path}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


def _completed_job(mime_type: str) -> dict[str, Any]:
    return {
        "job_id": "redact_job_tool",
        "request_id": "req_tool",
        "status": "completed",
        "input_type": "text" if mime_type.startswith("text/") else "pdf",
        "policy": {
            "source": "modeio_default",
            "version": "modeio-default-pii-v1",
            "enabled_categories": ["email", "phone", "id_number", "bank_card"],
            "custom_terms_count": 0,
        },
        "redaction_count": 1,
        "detected_categories": ["email"],
        "warnings": [],
        "output_file": {
            "filename": "redacted.txt",
            "mime_type": mime_type,
            "size_bytes": 7,
            "expires_at": "2026-07-07T00:00:00Z",
            "download_url": "https://api.modeio.example/v1/redactions/redact_job_tool/download?token=signed",
        },
    }
