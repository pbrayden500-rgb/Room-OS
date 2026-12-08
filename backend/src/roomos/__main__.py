"""
`python -m roomos` / `room-os`: runs the ROOM OS service with Uvicorn.

`room-os export-openapi [PATH]` writes the API contract (OpenAPI 3.1 JSON) without starting the
service; the frontend's client types are generated from it.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import uvicorn

from .api.app import create_app
from .config import REPO_ROOT, AppConfig
from .logs import setup_logging

OPENAPI_PATH = REPO_ROOT / "docs" / "api" / "openapi.json"


def openapi_text() -> str:
    """The OpenAPI document, formatted stably so the committed copy diffs cleanly."""
    return json.dumps(create_app(AppConfig()).openapi(), indent=2, ensure_ascii=False) + "\n"


def serve() -> None:
    config = AppConfig.from_env()
    setup_logging(config.log_level, config.log_pretty)
    app = create_app(config)
    uvicorn.run(
        app,
        host=config.host,
        port=config.port,
        log_config=None,  # our JSON logging
        access_log=False,
        ws="websockets-sansio",
        ws_ping_interval=20,
        ws_ping_timeout=20,
        timeout_graceful_shutdown=10,
        proxy_headers=False,  # never trust X-Forwarded-For: no proxy sits in front in Phase 5
        server_header=False,
    )


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="room-os", description="ROOM OS service")
    sub = parser.add_subparsers(dest="command")
    sub.add_parser("serve", help="run the service (the default)")
    exp = sub.add_parser("export-openapi", help="write the OpenAPI contract")
    exp.add_argument("path", nargs="?", type=Path, default=OPENAPI_PATH)
    args = parser.parse_args(argv)
    if args.command == "export-openapi":
        args.path.write_text(openapi_text(), encoding="utf-8")
        sys.stdout.write(f"wrote {args.path}\n")
        return
    serve()


if __name__ == "__main__":
    main()
