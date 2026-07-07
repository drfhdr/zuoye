"""ModeIO API client for the Dify Redact adapter."""

from __future__ import annotations

from dataclasses import dataclass
import json
import time
from typing import Any, Callable
from urllib.parse import urljoin
import uuid

import requests

from runtime_config import (  # noqa: E402
    MAX_REQUEST_TIMEOUT_SECONDS,
    POLL_DEADLINE_SECONDS,
    POLL_TIMEOUT_RESERVE_SECONDS,
)

DEFAULT_POLL_INTERVAL_SECONDS = 2
MIN_POLL_INTERVAL_SECONDS = 1
MAX_POLL_INTERVAL_SECONDS = 10
REQUEST_TIMEOUT_SECONDS = 30
CREATE_RETRY_ATTEMPTS = 2
CREATE_RETRY_DELAY_SECONDS = 0.5

PENDING_STATUSES = {"queued", "processing"}
TERMINAL_STATUSES = {"completed", "failed", "unsupported", "expired"}
TEXT_MIME_TYPES = {"text/plain", "text/markdown"}

ProblemDict = dict[str, Any]
JobDict = dict[str, Any]


@dataclass(frozen=True)
class ModeIOApiConfig:
    """ModeIO API connection settings supplied by Dify provider credentials."""

    base_url: str
    api_key: str


@dataclass(frozen=True)
class CompletedRedaction:
    job: JobDict
    content: bytes
    output_file: dict[str, Any]


@dataclass(frozen=True)
class RedactionTimeout:
    job: JobDict
    deadline_seconds: int


class RedactApiError(Exception):
    def __init__(self, problem: ProblemDict, status_code: int | None = None) -> None:
        self.problem = problem
        self.status_code = status_code
        code = str(problem.get("code") or "MODEIO_API_ERROR")
        detail = str(problem.get("detail") or "ModeIO API request failed.")
        super().__init__(f"{code}: {detail}")


class RedactApiEndpoints:
    """Construct public Redact API endpoints."""

    def __init__(self, config: ModeIOApiConfig) -> None:
        self._base_url = config.base_url.rstrip("/") + "/"
        self._api_key = config.api_key

    def auth_headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self._api_key}"}

    def create_headers(self, idempotency_key: str | None) -> dict[str, str]:
        trimmed_key = (idempotency_key or "").strip()
        if not trimmed_key:
            raise ValueError("Create requests must provide Idempotency-Key.")
        return {**self.auth_headers(), "Idempotency-Key": trimmed_key}

    def create_redaction_url(self) -> str:
        return urljoin(self._base_url, "v1/redactions")

    def get_redaction_url(self, job_id: str) -> str:
        return urljoin(self._base_url, f"v1/redactions/{job_id}")

    def download_redaction_url(self, job_id: str) -> str:
        return urljoin(self._base_url, f"v1/redactions/{job_id}/download")


class ModeIORedactClient:
    def __init__(
        self,
        config: ModeIOApiConfig,
        session: requests.Session | None = None,
        sleeper: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._endpoints = RedactApiEndpoints(config)
        self._session = session or requests.Session()
        self._sleep = sleeper
        self._clock = clock

    def create_text_redaction(
        self,
        text: str,
        idempotency_key: str,
        metadata: dict[str, str] | None = None,
        content_type: str = "text/plain",
    ) -> JobDict:
        payload: dict[str, Any] = {
            "input": {
                "kind": "text",
                "text": text,
                "content_type": content_type,
            }
        }
        if metadata:
            payload["metadata"] = metadata

        return self._request_json(
            "POST",
            self._endpoints.create_redaction_url(),
            expected_statuses={202},
            attempts=CREATE_RETRY_ATTEMPTS,
            retry_delay_seconds=CREATE_RETRY_DELAY_SECONDS,
            headers=self._endpoints.create_headers(idempotency_key),
            json=payload,
        )

    def create_file_redaction(
        self,
        file_content: bytes,
        filename: str,
        mime_type: str,
        idempotency_key: str,
        type_hint: str | None = None,
        metadata: dict[str, str] | None = None,
    ) -> JobDict:
        request_payload: dict[str, Any] = {"input": {"kind": "file"}}
        if type_hint:
            request_payload["input"]["type_hint"] = type_hint
        if metadata:
            request_payload["metadata"] = metadata

        return self._request_json(
            "POST",
            self._endpoints.create_redaction_url(),
            expected_statuses={202},
            attempts=CREATE_RETRY_ATTEMPTS,
            retry_delay_seconds=CREATE_RETRY_DELAY_SECONDS,
            headers=self._endpoints.create_headers(idempotency_key),
            data={"request": json.dumps(request_payload)},
            files={
                "file": (filename, file_content, mime_type),
            },
        )

    def get_redaction_job(self, job_id: str) -> JobDict:
        return self._request_json(
            "GET",
            self._endpoints.get_redaction_url(job_id),
            expected_statuses={200},
            headers=self._endpoints.auth_headers(),
        )

    def poll_until_terminal(self, initial_job: JobDict) -> JobDict | RedactionTimeout:
        deadline = POLL_DEADLINE_SECONDS
        started_at = self._clock()
        current_job = initial_job

        while True:
            status = str(current_job.get("status") or "")
            if status in TERMINAL_STATUSES or status not in PENDING_STATUSES:
                return current_job

            elapsed = self._clock() - started_at
            if elapsed >= deadline:
                return RedactionTimeout(job=current_job, deadline_seconds=deadline)

            interval = clamp_poll_interval_seconds(current_job.get("retry_after_seconds"))
            self._sleep(min(interval, deadline - elapsed))
            elapsed = self._clock() - started_at
            if elapsed >= deadline:
                return RedactionTimeout(job=current_job, deadline_seconds=deadline)
            current_job = self.get_redaction_job(str(current_job.get("job_id") or ""))

    def download_completed_output(self, job: JobDict) -> CompletedRedaction:
        output_file = job.get("output_file")
        if not isinstance(output_file, dict):
            raise RedactApiError(
                make_problem(
                    code="MISSING_OUTPUT_FILE",
                    detail="Completed redaction job did not include output_file.",
                    status=502,
                    request_id=str(job.get("request_id") or ""),
                    retryable=True,
                ),
                status_code=502,
            )

        content = self._request_bytes(
            "GET",
            self._endpoints.download_redaction_url(str(job.get("job_id") or "")),
            expected_statuses={200},
            headers=self._endpoints.auth_headers(),
        )
        return CompletedRedaction(job=job, content=content, output_file=output_file)

    def _request_json(
        self,
        method: str,
        url: str,
        expected_statuses: set[int],
        attempts: int = 1,
        retry_delay_seconds: float = 0,
        **kwargs: Any,
    ) -> JobDict:
        response = self._request(method, url, attempts, retry_delay_seconds, **kwargs)
        if response.status_code not in expected_statuses:
            raise RedactApiError(problem_from_response(response), status_code=response.status_code)
        try:
            data = response.json()
        except ValueError as exc:
            raise RedactApiError(
                make_problem(
                    code="INVALID_JSON_RESPONSE",
                    detail="ModeIO API returned a non-JSON response.",
                    status=response.status_code,
                    retryable=response.status_code >= 500,
                ),
                status_code=response.status_code,
            ) from exc
        if not isinstance(data, dict):
            raise RedactApiError(
                make_problem(
                    code="INVALID_JSON_RESPONSE",
                    detail="ModeIO API returned a JSON value that is not an object.",
                    status=response.status_code,
                    retryable=response.status_code >= 500,
                ),
                status_code=response.status_code,
            )
        return data

    def _request_bytes(
        self,
        method: str,
        url: str,
        expected_statuses: set[int],
        **kwargs: Any,
    ) -> bytes:
        response = self._request(method, url, attempts=1, retry_delay_seconds=0, **kwargs)
        if response.status_code not in expected_statuses:
            raise RedactApiError(problem_from_response(response), status_code=response.status_code)
        return response.content

    def _request(
        self,
        method: str,
        url: str,
        attempts: int,
        retry_delay_seconds: float,
        **kwargs: Any,
    ) -> requests.Response:
        last_error: requests.RequestException | None = None
        for attempt in range(max(1, attempts)):
            try:
                return self._session.request(method, url, timeout=REQUEST_TIMEOUT_SECONDS, **kwargs)
            except requests.RequestException as exc:
                last_error = exc
                if attempt + 1 < attempts and retry_delay_seconds > 0:
                    self._sleep(retry_delay_seconds)
        raise RedactApiError(
            make_problem(
                code="MODEIO_REQUEST_FAILED",
                detail=str(last_error or "ModeIO API request failed."),
                status=0,
                retryable=True,
            ),
            status_code=0,
        )


def generate_idempotency_key(tool_name: str) -> str:
    return f"{tool_name}-{uuid.uuid4().hex}"


def clamp_poll_interval_seconds(value: Any) -> int:
    try:
        interval = int(value)
    except (TypeError, ValueError):
        interval = DEFAULT_POLL_INTERVAL_SECONDS
    return min(MAX_POLL_INTERVAL_SECONDS, max(MIN_POLL_INTERVAL_SECONDS, interval))


def infer_file_type_hint(filename: str | None, extension: str | None, mime_type: str | None) -> str | None:
    normalized_extension = (extension or "").strip().lower().lstrip(".")
    if not normalized_extension and filename and "." in filename:
        normalized_extension = filename.rsplit(".", 1)[1].lower()

    normalized_mime = (mime_type or "").strip().lower()
    if normalized_mime == "text/markdown" or normalized_extension in {"md", "markdown"}:
        return "markdown"
    if normalized_mime == "text/plain" or normalized_extension in {"txt", "text"}:
        return "text"
    if normalized_mime == "application/pdf" or normalized_extension == "pdf":
        return "pdf"
    if (
        normalized_mime == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        or normalized_extension == "docx"
    ):
        return "docx"
    if (
        normalized_mime == "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        or normalized_extension == "pptx"
    ):
        return "pptx"
    return None


def build_dify_metadata(user_id: str | None, session_id: str | None) -> dict[str, str]:
    metadata = {"source": "dify"}
    external_id = session_id or user_id
    if external_id:
        metadata["external_id"] = str(external_id)[:255]
    return metadata


def redaction_metadata(job: JobDict, include_download_url: bool = False) -> dict[str, Any]:
    metadata: dict[str, Any] = {}
    for field in (
        "job_id",
        "request_id",
        "status",
        "input_type",
        "policy",
        "redaction_count",
        "detected_categories",
        "warnings",
    ):
        if field in job:
            metadata[field] = job[field]

    metadata.setdefault("redaction_count", 0)
    metadata.setdefault("detected_categories", [])
    metadata.setdefault("warnings", [])

    output_file = job.get("output_file")
    if include_download_url and isinstance(output_file, dict) and "download_url" in output_file:
        metadata["download_url"] = output_file["download_url"]
    return metadata


def timeout_output(timeout: RedactionTimeout) -> dict[str, Any]:
    job = timeout.job
    output: dict[str, Any] = {
        "timeout": True,
        "deadline_seconds": timeout.deadline_seconds,
    }
    for field in ("job_id", "request_id", "status", "retry_after_seconds"):
        if field in job:
            output[field] = job[field]
    return output


def terminal_error_output(job: JobDict) -> dict[str, Any]:
    problem = job.get("error")
    if not isinstance(problem, dict):
        problem = make_problem(
            code=str(job.get("status") or "REDACTION_NOT_COMPLETED").upper(),
            detail="Redaction job reached a terminal state without output.",
            status=422,
            request_id=str(job.get("request_id") or ""),
            retryable=False,
        )

    output = problem_output(problem)
    for field in ("job_id", "request_id", "status"):
        if field in job:
            output[field] = job[field]
    return output


def problem_output(problem: ProblemDict) -> dict[str, Any]:
    return {
        "status": "error",
        "code": problem.get("code"),
        "detail": problem.get("detail"),
        "problem": problem,
    }


def problem_from_response(response: requests.Response) -> ProblemDict:
    try:
        body = response.json()
    except ValueError:
        body = None
    if isinstance(body, dict) and "code" in body and "detail" in body:
        return body

    detail = getattr(response, "text", "") or f"ModeIO API returned HTTP {response.status_code}."
    return make_problem(
        code=f"HTTP_{response.status_code}",
        detail=detail,
        status=response.status_code,
        retryable=response.status_code >= 500,
    )


def make_problem(
    code: str,
    detail: str,
    status: int,
    request_id: str = "",
    retryable: bool = False,
) -> ProblemDict:
    return {
        "type": "about:blank",
        "title": code.replace("_", " ").title(),
        "status": status,
        "detail": detail,
        "code": code,
        "request_id": request_id,
        "retryable": retryable,
    }
