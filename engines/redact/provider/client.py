"""Model provider adapter for DeepSeek-compatible chat APIs."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
import json
import os
import time
from typing import Any
from urllib import error, request

DEFAULT_MODEL = "deepseek-chat"
DEFAULT_TIMEOUT_SECONDS = 30.0
DEFAULT_MAX_ATTEMPTS = 2
CHAT_COMPLETIONS_PATH = "/chat/completions"
RETRYABLE_HTTP_STATUS = {408, 409, 425, 429, 500, 502, 503, 504}


class ProviderClientError(RuntimeError):
    """Safe provider adapter error; never includes credentials or prompt text."""


@dataclass(frozen=True)
class ChatProviderClient:
    base_url: str | None = None
    api_key: str | None = None
    model: str = DEFAULT_MODEL
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS
    max_attempts: int = DEFAULT_MAX_ATTEMPTS

    def complete(self, messages: Sequence[dict[str, str]]) -> str:
        base_url = (self.base_url or os.environ.get("MODEL_PROVIDER_BASE_URL") or "").strip()
        api_key = self.api_key or os.environ.get("MODEL_PROVIDER_API_KEY")
        if not base_url or not api_key:
            raise ProviderClientError(
                "MODEL_PROVIDER_BASE_URL and MODEL_PROVIDER_API_KEY are required for semantic redaction."
            )

        payload = {
            "model": self.model,
            "messages": list(messages),
            "temperature": 0,
        }
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        url = _chat_completions_url(base_url)
        attempts = max(1, self.max_attempts)
        last_error: ProviderClientError | None = None

        for attempt in range(attempts):
            try:
                return self._post(url, api_key, body)
            except ProviderClientError as exc:
                last_error = exc
                if attempt >= attempts - 1 or not _is_retryable(exc):
                    break
                time.sleep(min(2.0, 0.25 * (2**attempt)))

        raise last_error or ProviderClientError("Model provider request failed.")

    def _post(self, url: str, api_key: str, body: bytes) -> str:
        req = request.Request(
            url,
            data=body,
            method="POST",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
        )
        try:
            with request.urlopen(req, timeout=self.timeout_seconds) as response:
                response_body = response.read().decode("utf-8")
        except error.HTTPError as exc:
            status = int(exc.code)
            exc.close()
            raise ProviderClientError(f"Model provider HTTP {status}.") from exc
        except (error.URLError, TimeoutError, OSError) as exc:
            raise ProviderClientError("Model provider network request failed.") from exc

        try:
            data = json.loads(response_body)
        except json.JSONDecodeError as exc:
            raise ProviderClientError("Model provider returned invalid response JSON.") from exc

        content = _message_content(data)
        if not isinstance(content, str):
            raise ProviderClientError("Model provider response missing message content.")
        return content


def _chat_completions_url(base_url: str) -> str:
    normalized = base_url.rstrip("/")
    if normalized.endswith(CHAT_COMPLETIONS_PATH):
        return normalized
    return f"{normalized}{CHAT_COMPLETIONS_PATH}"


def _message_content(data: Any) -> Any:
    if not isinstance(data, dict):
        return None
    choices = data.get("choices")
    if not isinstance(choices, list) or not choices:
        return None
    first = choices[0]
    if not isinstance(first, dict):
        return None
    message = first.get("message")
    if not isinstance(message, dict):
        return None
    return message.get("content")


def _is_retryable(exc: ProviderClientError) -> bool:
    message = str(exc)
    for status in RETRYABLE_HTTP_STATUS:
        if f"HTTP {status}" in message:
            return True
    return "network request failed" in message or "invalid response JSON" in message
