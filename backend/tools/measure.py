"""
Measure the running service: start-up time, idle CPU and memory, REST latency, WebSocket event
latency, command handling under load, fan-out to 20 screens and (optionally) a soak run.

Usage (from backend/):
    uv run python tools/measure.py [--idle-seconds 60] [--soak-minutes 0] [--out FILE]

It starts its own copy of the service on a free loopback port with a throw-away data directory and
the simulated inventory, completes first-run setup, measures, and stops the service. Linux only
(reads /proc). Numbers describe the machine it runs on: they are NOT Raspberry Pi measurements
until run on the Pi.

The simulated adapter adds deliberate radio-like delays (IR ~180 ms, RF ~140 ms, BLE ~320 ms,
read-back ~260 ms). "Command result" times therefore mostly measure that simulated delay; the
"accept" time (POST to 202) is the service's own cost.
"""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import json
import os
import platform
import shutil
import socket
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

import httpx
import websockets

BACKEND = Path(__file__).resolve().parents[1]
INVENTORY = BACKEND.parent / "config" / "inventory" / "simulated-bedroom.json"
PIN = "2468"
SETUP = {
    "homeName": "Bedroom",
    "ownerName": "",
    "pin": PIN,
    "temperatureUnit": "F",
    "clock": "12h",
    "sleepAfterWallSec": 120,
    "ambientClock": True,
}
TICK = os.sysconf("SC_CLK_TCK")


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def proc_times(pid: int) -> float:
    """User + system CPU seconds of a process."""
    fields = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()
    return (int(fields[11]) + int(fields[12])) / TICK


def proc_mem(pid: int) -> dict[str, float]:
    out: dict[str, float] = {}
    for line in Path(f"/proc/{pid}/status").read_text().splitlines():
        key, _, value = line.partition(":")
        if key in ("VmRSS", "VmHWM", "Threads"):
            n = int(value.split()[0])
            out[key] = n / 1024 if key != "Threads" else n
    return out


def pct(values: list[float], p: float) -> float:
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round(p / 100 * (len(ordered) - 1)))]


def summary(values: list[float]) -> dict[str, float]:
    return {
        "n": len(values),
        "p50_ms": round(statistics.median(values), 2),
        "p95_ms": round(pct(values, 95), 2),
        "max_ms": round(max(values), 2),
    }


def start_service() -> tuple[subprocess.Popen[bytes], int, Path, float]:
    port = free_port()
    data = Path(tempfile.mkdtemp(prefix="roomos-measure-"))
    env = {
        **os.environ,
        "ROOMOS_PORT": str(port),
        "ROOMOS_DATA_DIR": str(data),
        "ROOMOS_INVENTORY": str(INVENTORY),
        "ROOMOS_TIMEZONE": "America/New_York",
        "ROOMOS_LOG_LEVEL": "WARNING",
    }
    env.pop("ROOMOS_STATIC_DIR", None)
    t0 = time.perf_counter()
    proc = subprocess.Popen([sys.executable, "-m", "roomos"], env=env, cwd=BACKEND)
    return proc, port, data, t0


async def measure(
    proc: subprocess.Popen[bytes],
    port: int,
    data: Path,
    t0: float,
    idle_s: float,
    soak_min: float,
) -> dict[str, Any]:
    base = f"http://127.0.0.1:{port}"
    result: dict[str, Any] = {}
    try:
        async with httpx.AsyncClient(base_url=base, timeout=10) as http:
            while True:
                try:
                    if (await http.get("/api/v1/health")).status_code == 200:
                        break
                except httpx.TransportError:
                    pass
                if proc.poll() is not None or time.perf_counter() - t0 > 30:
                    raise SystemExit("the service did not start")
                await asyncio.sleep(0.02)
            result["startup_to_healthy_ms"] = round((time.perf_counter() - t0) * 1000)

            r = await http.post("/api/v1/setup", json=SETUP)
            r.raise_for_status()
            cookie = http.cookies.get("roomos_session")
            ws_url = f"ws://127.0.0.1:{port}/api/v1/ws"
            headers = {"cookie": f"roomos_session={cookie}", "origin": base}

            async with websockets.connect(ws_url, additional_headers=headers) as ws:
                first = json.loads(await ws.recv())
                assert first["type"] == "snapshot", first["type"]

                # Idle: one connected client (the panel) sending its 15 s ping, nothing else.
                await asyncio.sleep(2)
                c0, w0 = proc_times(proc.pid), time.perf_counter()
                end = w0 + idle_s
                next_ping = w0 + 15
                while (now := time.perf_counter()) < end:
                    if now >= next_ping:
                        await ws.send('{"type":"ping"}')
                        next_ping += 15
                    with contextlib.suppress(TimeoutError):
                        await asyncio.wait_for(ws.recv(), timeout=min(end, next_ping) - now)
                c1, w1 = proc_times(proc.pid), time.perf_counter()
                result["idle"] = {
                    "seconds": round(w1 - w0, 1),
                    "cpu_percent_of_one_core": round((c1 - c0) / (w1 - w0) * 100, 3),
                    **{k: round(v, 1) for k, v in proc_mem(proc.pid).items()},
                }

                # REST: the full snapshot the screens load on connect, and the health check.
                for path, key in (("/api/v1/snapshot", "snapshot"), ("/api/v1/health", "health")):
                    times = []
                    for _ in range(200):
                        s = time.perf_counter()
                        (await http.get(path)).raise_for_status()
                        times.append((time.perf_counter() - s) * 1000)
                    result[f"rest_{key}"] = summary(times)
                result["snapshot_bytes"] = len((await http.get("/api/v1/snapshot")).content)

                # WebSocket ping round trip.
                times = []
                for _ in range(200):
                    s = time.perf_counter()
                    await ws.send('{"type":"ping"}')
                    while json.loads(await ws.recv()).get("type") != "pong":
                        pass
                    times.append((time.perf_counter() - s) * 1000)
                result["ws_ping"] = summary(times)

                # Commands: accept time, and time until the result event arrives on the socket.
                async def one(device: str, brightness: int) -> tuple[float, int]:
                    s = time.perf_counter()
                    r = await http.post(
                        "/api/v1/commands",
                        json={
                            "deviceId": device,
                            "patch": {"power": True, "brightness": brightness},
                            "source": "panel",
                        },
                    )
                    return (time.perf_counter() - s) * 1000, r.status_code

                pending: dict[str, float] = {}
                accept_ms: list[float] = []
                result_ms: list[float] = []

                async def reader(expect: int) -> None:
                    while len(result_ms) < expect:
                        msg = json.loads(await ws.recv())
                        event = msg.get("event")
                        if not isinstance(event, dict) or event.get("type") != "command":
                            continue
                        cid = event["result"]["commandId"]
                        if cid in pending:
                            result_ms.append((time.perf_counter() - pending.pop(cid)) * 1000)

                devices = ["L-04", "L-06", "L-03", "L-01"]  # RF, RF, BLE, IR: four lanes
                n = 40
                read = asyncio.create_task(reader(n))
                for i in range(n):
                    dev = devices[i % len(devices)]
                    s = time.perf_counter()
                    r = await http.post(
                        "/api/v1/commands",
                        json={
                            "deviceId": dev,
                            "patch": {"power": True, "brightness": 20 + (i % 8) * 10},
                            "source": "panel",
                        },
                    )
                    r.raise_for_status()
                    accept_ms.append((time.perf_counter() - s) * 1000)
                    pending[r.json()["commandId"]] = s
                    await asyncio.sleep(0.6)  # one at a time per lane, so nothing is superseded
                await asyncio.wait_for(read, timeout=30)
                result["command_accept"] = summary(accept_ms)
                result["command_result_incl_simulated_delay"] = summary(result_ms)

                # Burst: 60 commands at once across the four lanes. The per-client limit allows
                # bursts of about 40, so the rest must be refused with 429 (newer accepted commands
                # supersede older ones on the same lane).
                await asyncio.sleep(1.5)  # refill the token bucket
                c0 = proc_times(proc.pid)
                acks = await asyncio.gather(
                    *(one(devices[i % 4], 10 + (i % 10) * 10) for i in range(60))
                )
                await asyncio.sleep(3)
                accepted = [ms for ms, code in acks if code == 202]
                result["burst_60_commands"] = {
                    "accepted_202": len(accepted),
                    "refused_429": sum(1 for _, code in acks if code == 429),
                    "other": sorted({code for _, code in acks if code not in (202, 429)}),
                    "accept": summary(accepted),
                    "cpu_seconds_incl_3s_settle": round(proc_times(proc.pid) - c0, 3),
                }
                # Fan-out: 20 screens connected at once must each see every event, in order.
                n_clients = 20
                await asyncio.sleep(1.5)  # refill the token bucket
                screens = [
                    await websockets.connect(ws_url, additional_headers=headers)
                    for _ in range(n_clients)
                ]
                for sc in screens:
                    assert json.loads(await sc.recv())["type"] == "snapshot"
                seen: list[list[int]] = [[] for _ in screens]
                spread_ms: list[float] = []
                arrivals: dict[int, list[float]] = {}

                async def collect(i: int) -> None:
                    with contextlib.suppress(TimeoutError):
                        while True:
                            msg = json.loads(await asyncio.wait_for(screens[i].recv(), 2))
                            if "seq" in msg and "event" in msg:
                                seen[i].append(msg["seq"])
                                arrivals.setdefault(msg["seq"], []).append(time.perf_counter())

                readers = [asyncio.create_task(collect(i)) for i in range(n_clients)]
                for i in range(20):
                    await one(devices[i % 4], 10 + (i % 10) * 10)
                    await asyncio.sleep(0.25)
                await asyncio.gather(*readers)
                for sc in screens:
                    await sc.close()
                for times in arrivals.values():
                    spread_ms.append((max(times) - min(times)) * 1000)
                first = seen[0]
                result["fan_out"] = {
                    "clients": n_clients,
                    "events_per_client": len(first),
                    "all_identical_and_ordered": bool(first)
                    and all(x == first for x in seen)
                    and first == list(range(first[0], first[0] + len(first))),
                    "first_to_last_client": summary(spread_ms) if spread_ms else None,
                }

                result["after_load"] = {k: round(v, 1) for k, v in proc_mem(proc.pid).items()}

                # Soak: about one command a second, a scene every 20 commands and a snapshot every
                # 60 commands,
                # with memory sampled each minute, to look for growth over a long run.
                if soak_min > 0:
                    samples = []
                    c0, w0 = proc_times(proc.pid), time.perf_counter()
                    end, i = w0 + soak_min * 60, 0
                    next_sample = next_ping = w0
                    while time.perf_counter() < end:
                        if time.perf_counter() >= next_ping:  # as the screens do
                            await ws.send('{"type":"ping"}')
                            next_ping += 15
                        if time.perf_counter() >= next_sample:
                            mem = proc_mem(proc.pid)
                            samples.append(round(mem["VmRSS"], 1))
                            next_sample += 60
                        code = (await one(devices[i % 4], 10 + (i % 10) * 10))[1]
                        assert code == 202, code
                        if i % 20 == 0:
                            r = await http.post(
                                "/api/v1/scenes/scene-movie/activate", json={"source": "panel"}
                            )
                            r.raise_for_status()
                        if i % 60 == 0:
                            (await http.get("/api/v1/snapshot")).raise_for_status()
                        i += 1
                        with contextlib.suppress(TimeoutError):
                            while True:  # keep the socket drained like a real screen
                                await asyncio.wait_for(ws.recv(), timeout=0.5)
                    wall = time.perf_counter() - w0
                    result["soak"] = {
                        "minutes": round(wall / 60, 1),
                        "commands": i,
                        "cpu_percent_of_one_core": round(
                            (proc_times(proc.pid) - c0) / wall * 100, 2
                        ),
                        "rss_mb_each_minute": samples,
                        "rss_mb_end": round(proc_mem(proc.pid)["VmRSS"], 1),
                    }

            # Graceful stop.
            s = time.perf_counter()
            proc.terminate()
            proc.wait(timeout=15)
            result["graceful_stop_ms"] = round((time.perf_counter() - s) * 1000)
            result["exit_code"] = proc.returncode
    finally:
        if proc.poll() is None:
            proc.kill()
        shutil.rmtree(data, ignore_errors=True)
    return result


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[1])
    ap.add_argument("--idle-seconds", type=float, default=60)
    ap.add_argument("--soak-minutes", type=float, default=0)
    ap.add_argument("--out", type=Path)
    args = ap.parse_args()
    numbers = asyncio.run(measure(*start_service(), args.idle_seconds, args.soak_minutes))
    report = {
        "note": "Measured on the machine named below, NOT on a Raspberry Pi.",
        "machine": {
            "platform": platform.platform(),
            "machine": platform.machine(),
            "python": platform.python_version(),
            "cpus": os.cpu_count(),
        },
        "measured_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        **numbers,
    }
    text = json.dumps(report, indent=2)
    print(text)
    if args.out:
        args.out.write_text(text + "\n")


if __name__ == "__main__":
    main()
