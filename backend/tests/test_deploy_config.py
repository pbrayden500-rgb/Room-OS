"""The shipped Pi environment must allow the kiosk and trusted LAN clients."""

import pytest

from roomos.api.security import AccessPolicy
from roomos.config import REPO_ROOT, AppConfig


def test_pi_example_allows_local_clients_and_refuses_public(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for line in (REPO_ROOT / "deploy" / "room-os.env.example").read_text().splitlines():
        if line.startswith("ROOMOS_"):
            key, value = line.split("=", 1)
            monkeypatch.setenv(key, value)
    cfg = AppConfig.from_env()
    policy = AccessPolicy.build(cfg.allowed_networks, cfg.allowed_hosts, cfg.allowed_origins)
    assert policy.client_allowed("127.0.0.1")
    assert policy.client_allowed("::1")
    assert policy.client_allowed("192.168.1.50")
    assert not policy.client_allowed("198.51.100.7")
