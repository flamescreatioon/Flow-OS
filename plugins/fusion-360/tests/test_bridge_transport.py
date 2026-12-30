"""Transport-level tests for the FusionBridge add-in.

The Fusion API is stubbed so the HTTP layer can be exercised without Fusion:
what matters here is authentication, origin rejection, and response framing,
not the modelling calls themselves.
Run with: python -I tests/test_bridge_transport.py
"""

import http.client
import importlib.util
import json
import os
import sys
import threading
import types
import unittest
from http.server import ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
ADDIN = os.path.join(HERE, "..", "addin", "FusionBridge", "FusionBridge.py")
TOKEN = "test-token-value"


def _install_adsk_stub():
    """Minimal adsk package: only what the module touches at import time."""
    adsk = types.ModuleType("adsk")
    core = types.ModuleType("adsk.core")
    fusion = types.ModuleType("adsk.fusion")

    class CustomEventHandler:
        pass

    core.CustomEventHandler = CustomEventHandler
    adsk.core = core
    adsk.fusion = fusion
    sys.modules["adsk"] = adsk
    sys.modules["adsk.core"] = core
    sys.modules["adsk.fusion"] = fusion


def _load_addin():
    _install_adsk_stub()
    spec = importlib.util.spec_from_file_location("fusion_bridge_under_test", ADDIN)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class BridgeTransportTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.module = _load_addin()
        cls.module._dispatch = cls._echo_dispatch
        cls.module._state["app"] = types.SimpleNamespace(versionInfo=None)
        cls.module._state["token"] = TOKEN
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), cls.module._Handler)
        cls.module.PORT = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    @staticmethod
    def _echo_dispatch(request, timeout):
        return {"id": request["id"], "ok": True, "result": {"method": request["method"]}}

    def _request(self, method, path, body=None, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.module.PORT, timeout=5)
        payload = json.dumps(body).encode("utf-8") if body is not None else None
        connection.request(method, path, body=payload, headers=headers or {})
        response = connection.getresponse()
        raw = response.read()
        connection.close()
        return response.status, (json.loads(raw) if raw else None)

    def _rpc_headers(self, **overrides):
        headers = {"Content-Type": "application/json", "X-Fusion-Token": TOKEN}
        headers.update(overrides)
        return {key: value for key, value in headers.items() if value is not None}

    def test_valid_request_is_dispatched(self):
        status, body = self._request(
            "POST", "/rpc", {"id": "a", "method": "status", "params": {}}, self._rpc_headers()
        )
        self.assertEqual(status, 200)
        self.assertTrue(body["ok"])
        self.assertEqual(body["result"]["method"], "status")

    def test_missing_token_is_rejected(self):
        status, body = self._request(
            "POST", "/rpc", {"method": "status"}, self._rpc_headers(**{"X-Fusion-Token": None})
        )
        self.assertEqual(status, 401)
        self.assertFalse(body["ok"])

    def test_wrong_token_is_rejected(self):
        status, _ = self._request(
            "POST", "/rpc", {"method": "status"}, self._rpc_headers(**{"X-Fusion-Token": "nope"})
        )
        self.assertEqual(status, 401)

    def test_origin_header_is_rejected(self):
        status, body = self._request(
            "POST",
            "/rpc",
            {"method": "status"},
            self._rpc_headers(Origin="http://evil.example"),
        )
        self.assertEqual(status, 403)
        self.assertIn("Origin", body["error"]["message"])

    def test_non_json_content_type_is_rejected(self):
        status, _ = self._request(
            "POST",
            "/rpc",
            {"method": "status"},
            self._rpc_headers(**{"Content-Type": "text/plain"}),
        )
        self.assertEqual(status, 415)

    def test_missing_method_is_rejected(self):
        status, _ = self._request("POST", "/rpc", {"id": "b"}, self._rpc_headers())
        self.assertEqual(status, 400)

    def test_unknown_path_returns_404(self):
        status, _ = self._request("GET", "/nope", None, self._rpc_headers())
        self.assertEqual(status, 404)

    def test_rpc_is_post_only(self):
        status, _ = self._request("GET", "/rpc", None, self._rpc_headers())
        self.assertEqual(status, 404)

    def test_health_requires_the_token(self):
        status, _ = self._request("GET", "/health", None, {"X-Fusion-Token": "nope"})
        self.assertEqual(status, 401)


if __name__ == "__main__":
    unittest.main(verbosity=2)
