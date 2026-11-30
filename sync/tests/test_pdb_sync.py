"""pdb_sync.py exits non-zero when the download fails. Offline: a local stub stands in for PeeringDB."""

import http.server
import json
import os
import subprocess
import sys
import threading
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "pdb_sync.py"


def stub(status):
    """Serve every GET with `status`, and an empty data list when it is 200."""

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.server.seen.append((self.path, self.headers.get("Authorization")))
            body = json.dumps({"data": []}).encode() if status == 200 else b""
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.seen = []
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


@pytest.fixture
def run_sync(tmp_path):
    servers = []

    def run(status, **extra_env):
        server = stub(status)
        servers.append(server)
        url = f"http://127.0.0.1:{server.server_port}"
        env = {k: v for k, v in os.environ.items()
               if not k.startswith(("PDB_", "PEERINGDB_", "FAILED_ENTRIES"))}
        env.update(
            PDB_ORM_DB_NAME=str(tmp_path / "pdb.sqlite3"),
            PDB_SYNC_CACHE_DIR=str(tmp_path / "cache"),
            FAILED_ENTRIES_FILE=str(tmp_path / "failed.json"),
            PDB_SYNC_URL=f"{url}/api",
            PDB_SYNC_CACHE_URL=url,
            **extra_env,
        )
        r = subprocess.run([sys.executable, "-I", str(SCRIPT), "-q"], env=env,
                           capture_output=True, text=True, timeout=60)
        r.seen = server.seen
        return r

    run.tmp_path = tmp_path

    yield run
    for server in servers:
        server.shutdown()


def test_failed_download_exits_non_zero(run_sync):
    r = run_sync(503)
    assert r.returncode != 0
    assert "PeeringDB sync failed" in r.stderr
    assert "503" in r.stderr


def test_successful_download_exits_zero(run_sync):
    r = run_sync(200)
    assert r.returncode == 0, r.stderr


@pytest.mark.parametrize("credentials", [
    {"PDB_SYNC_API_KEY": "secret-key"},
    {"PDB_SYNC_USER": "someone", "PDB_SYNC_PASSWORD": "secret-password"},
])
def test_credentials_are_never_sent(run_sync, credentials):
    # A row recorded as failed is retried through the API, the path that would carry the key.
    (run_sync.tmp_path / "failed.json").write_text(
        json.dumps([{"resource_tag": "fac", "pk": 1, "error": "x"}]))
    r = run_sync(200, **credentials)
    assert r.returncode == 0, r.stderr
    assert "this sync is anonymous" in r.stderr
    api_calls = [auth for path, auth in r.seen if path.startswith("/api/")]
    assert api_calls, "the test made no API request"
    assert api_calls == [None] * len(api_calls)


def test_no_notice_without_credentials(run_sync):
    r = run_sync(200)
    assert "anonymous" not in r.stderr
