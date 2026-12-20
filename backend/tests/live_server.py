"""Browser-test server only. Fault injection uses a local file, never an API endpoint.

Runs the production ASGI app and background scheduler. The browser test owns this process,
its temporary database and the fault file; none of this is part of the installed package.
"""

import asyncio
import contextlib
import json
import os
from pathlib import Path

import uvicorn

from roomos.api.app import create_app
from roomos.config import AppConfig
from roomos.core.room_core import RoomCore


async def main() -> None:
    cfg = AppConfig.from_env()
    core = RoomCore(cfg)
    control = Path(os.environ["ROOMOS_TEST_FAULT_FILE"])

    async def faults() -> None:
        previous = ""
        while True:
            if core.ready and await asyncio.to_thread(control.exists):
                raw = await asyncio.to_thread(control.read_text)
                if raw != previous:
                    state = json.loads(raw)
                    core.sim.set_fault("L06", offline=state["deviceOffline"])
                    core.sim.set_hub_online("rf-bridge", not state["hubOffline"])
                    previous = raw
            await asyncio.sleep(0.1)

    watcher = asyncio.create_task(faults())
    try:
        await uvicorn.Server(
            uvicorn.Config(
                create_app(cfg, core),
                host=cfg.host,
                port=cfg.port,
                log_level="warning",
                access_log=False,
                ws="websockets-sansio",
                proxy_headers=False,
                timeout_graceful_shutdown=5,
            )
        ).serve()
    finally:
        watcher.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await watcher


if __name__ == "__main__":
    asyncio.run(main())
