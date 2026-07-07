from pathlib import Path
import sys

from dify_plugin import DifyPluginEnv, Plugin

PLUGIN_SRC = Path(__file__).resolve().parent / "src"
if str(PLUGIN_SRC) not in sys.path:
    sys.path.insert(0, str(PLUGIN_SRC))

from runtime_config import MAX_REQUEST_TIMEOUT_SECONDS  # noqa: E402

plugin = Plugin(DifyPluginEnv(MAX_REQUEST_TIMEOUT=MAX_REQUEST_TIMEOUT_SECONDS))


if __name__ == "__main__":
    plugin.run()
