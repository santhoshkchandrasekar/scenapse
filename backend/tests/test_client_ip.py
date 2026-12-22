"""The address behind every per-address limit comes from the host's own header, never from one a caller can write."""
import os
import sys
import tempfile

os.environ.setdefault("SCENAPSE_DATA", tempfile.mkdtemp(prefix="scn-ip-"))
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402
import app as backend  # noqa: E402

c = TestClient(backend.app)


@pytest.fixture(autouse=True)
def _fresh(monkeypatch):
    backend._HITS.clear()
    monkeypatch.setenv("FLY_APP_NAME", "scenapse")


def tries(who, n, headers):
    return [c.post("/api/signin", json={"who": who, "password": "wrong-guess-%d" % i}, headers=headers(i)).status_code
            for i in range(n)]


def test_a_made_up_forwarded_address_does_not_reset_the_limit():
    got = tries("ip.nobody1", 13, lambda i: {"Fly-Client-IP": "203.0.113.7", "X-Forwarded-For": "198.51.100.%d, 203.0.113.7" % i})
    assert got[:10] == [401] * 10 and got[10:] == [429] * 3


def test_two_real_addresses_are_counted_apart():
    assert tries("ip.nobody2", 10, lambda i: {"Fly-Client-IP": "203.0.113.7"}) == [401] * 10
    assert tries("ip.nobody2", 1, lambda i: {"Fly-Client-IP": "203.0.113.8"}) == [401]
    assert tries("ip.nobody2", 1, lambda i: {"Fly-Client-IP": "203.0.113.7"}) == [429]


def test_off_the_host_the_header_is_ignored(monkeypatch):
    monkeypatch.delenv("FLY_APP_NAME")
    got = tries("ip.nobody3", 12, lambda i: {"Fly-Client-IP": "198.51.100.%d" % i})
    assert got[10:] == [429] * 2
