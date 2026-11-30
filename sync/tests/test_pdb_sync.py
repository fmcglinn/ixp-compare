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
FAILED = {"resource_tag": "fac", "pk": 1, "error": "x"}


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

    def run(status, url_login="", **extra_env):
        server = stub(status)
        servers.append(server)
        # url_login is "user:password": a login written into both sync URLs.
        url = f"http://{url_login + '@' if url_login else ''}127.0.0.1:{server.server_port}"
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
    # The retry only happens on a database that already exists, so make one first.
    assert run_sync(200).returncode == 0
    (run_sync.tmp_path / "failed.json").write_text(json.dumps([FAILED]))
    r = run_sync(200, **credentials)
    assert r.returncode == 0, r.stderr
    assert "this sync is anonymous" in r.stderr
    api_calls = [auth for path, auth in r.seen if path.startswith("/api/")]
    assert api_calls, "the test made no API request"
    assert api_calls == [None] * len(api_calls)


def retry_one_row(run_sync, **kwargs):
    """Sync into an existing database with one row to retry, so the API is called as well as the dump."""
    assert run_sync(200).returncode == 0
    (run_sync.tmp_path / "failed.json").write_text(json.dumps([FAILED]))
    r = run_sync(200, **kwargs)
    assert r.returncode == 0, r.stderr
    assert [path for path, _ in r.seen if path.startswith("/api/")], "the test made no API request"
    return r


def test_login_in_the_sync_url_is_never_sent(run_sync):
    # requests turns user:password@ in a URL into Basic auth by itself.
    r = retry_one_row(run_sync, url_login="someone:secret-password")
    assert "this sync is anonymous" in r.stderr
    assert [auth for _, auth in r.seen] == [None] * len(r.seen)


def test_login_in_the_sync_url_is_not_printed_when_the_download_fails(run_sync):
    r = run_sync(503, url_login="someone:secret-password")
    assert r.returncode != 0
    assert "secret-password" not in r.stdout + r.stderr


def test_netrc_login_is_never_sent(run_sync):
    # requests reads a login for the host from the netrc file when it is given none.
    netrc = run_sync.tmp_path / "netrc"
    netrc.write_text("machine 127.0.0.1 login someone password secret-password\n")
    r = retry_one_row(run_sync, NETRC=str(netrc))
    assert [auth for _, auth in r.seen] == [None] * len(r.seen)


def test_no_notice_without_credentials(run_sync):
    r = run_sync(200)
    assert "anonymous" not in r.stderr


def test_new_database_does_not_retry_a_leftover_failed_list(run_sync):
    # A retry before the first download would leave rows in empty tables, and the client would
    # then skip the public dump for them.
    failed = run_sync.tmp_path / "failed.json"
    failed.write_text(json.dumps([FAILED]))
    r = run_sync(200)
    assert r.returncode == 0, r.stderr
    assert not [path for path, _ in r.seen if path.startswith("/api/")]
    assert json.loads(failed.read_text()) == []


def test_existing_database_retries_the_failed_list(run_sync):
    assert run_sync(200).returncode == 0
    (run_sync.tmp_path / "failed.json").write_text(json.dumps([FAILED]))
    r = run_sync(200)
    assert r.returncode == 0, r.stderr
    assert [path for path, _ in r.seen if path.startswith("/api/fac")]
