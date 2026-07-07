from typing import Any
from urllib.parse import urlparse

from dify_plugin import ToolProvider
from dify_plugin.errors.tool import ToolProviderCredentialValidationError


class ModeioRedactProvider(ToolProvider):
    def _validate_credentials(self, credentials: dict[str, Any]) -> None:
        base_url = str(credentials.get("base_url") or "").strip()
        api_key = str(credentials.get("api_key") or "").strip()

        if not base_url:
            raise ToolProviderCredentialValidationError("base_url is required.")
        parsed = urlparse(base_url)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ToolProviderCredentialValidationError("base_url must be an http or https URL.")
        if not api_key:
            raise ToolProviderCredentialValidationError("api_key is required.")
