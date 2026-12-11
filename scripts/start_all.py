"""GitSteward-AI local launcher (no Docker).

Starts milvus-lite -> backend -> frontend, each detached so the calling
shell returns immediately. Ports already in use are skipped.

Usage:
    backend/.venv/bin/python scripts/start_all.py
    backend/.venv/bin/python scripts/start_all.py --status
    backend/.venv/bin/python scripts/start_all.py --restart-backend
    backend/.venv/bin/python scripts/start_all.py --stop
"""

from __future__ import annotations

import os
import shutil
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOG_DIR = ROOT / ".data"
PY = ROOT / "backend" / ".venv" / "bin" / "python"
TMP_DIR = LOG_DIR / "tmp"
LOG_DIR.mkdir(parents=True, exist_ok=True)
TMP_DIR.mkdir(parents=True, exist_ok=True)

BASE_ENV = {
    "PYTHONIOENCODING": "utf-8",
    "HF_HOME": str(ROOT / ".data" / "hf-cache"),
    "HF_ENDPOINT": os.environ.get("HF_ENDPOINT", "https://hf-mirror.com"),
    "NEXT_TELEMETRY_DISABLED": "1",
    "NO_PROXY": "localhost,127.0.0.1,::1",
    "no_proxy": "localhost,127.0.0.1,::1",
    "TMPDIR": str(TMP_DIR),
}


def find_node() -> Path | None:
    found = shutil.which("node")
    if found:
        return Path(found)
    for candidate in ("/opt/homebrew/bin/node", "/usr/local/bin/node"):
        path = Path(candidate)
        if path.exists():
            return path
    return None


def port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.4)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def kill_port(port: int) -> None:
    res = subprocess.run(
        ["lsof", "-tiTCP:" + str(port), "-sTCP:LISTEN"],
        capture_output=True,
        text=True,
        check=False,
    )
    pids = [int(p) for p in res.stdout.split() if p.strip().isdigit()]
    for pid in pids:
        try:
            os.kill(pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
    if pids:
        time.sleep(1.0)
        for pid in pids:
            try:
                os.kill(pid, signal.SIGKILL)
            except ProcessLookupError:
                pass


def wait_port(port: int, timeout: float, proc: subprocess.Popen | None = None, name: str = "") -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if port_open(port):
            return True
        if proc is not None:
            rc = proc.poll()
            if rc is not None:
                print(
                    f"    [EXIT] {name or 'process'} exited early with code {rc}",
                    flush=True,
                )
                return False
        time.sleep(0.5)
    return False


def launch(name: str, argv: list[str], cwd: Path, port: int, timeout: float) -> bool:
    if not argv or not Path(argv[0]).exists():
        print(f"    [FAIL] executable not found: {argv[0] if argv else '<empty>'}", flush=True)
        return False

    env = os.environ.copy()
    for bad_key in ("PYTHONHOME", "PYTHONPATH"):
        env.pop(bad_key, None)
    env.update(BASE_ENV)

    extra_paths = [str(PY.parent), "/opt/homebrew/bin", "/opt/homebrew/sbin", "/usr/local/bin"]
    node_path = find_node()
    if node_path:
        extra_paths.insert(0, str(node_path.parent))
    env["PATH"] = os.pathsep.join(extra_paths + [env.get("PATH", "")])

    out_path = LOG_DIR / f"{name}.out.log"
    err_path = LOG_DIR / f"{name}.err.log"

    popen_kwargs: dict = {
        "cwd": str(cwd),
        "env": env,
        "stdin": subprocess.DEVNULL,
        "close_fds": True,
        "start_new_session": True,
    }

    with open(out_path, "wb") as out, open(err_path, "wb") as err:
        proc = subprocess.Popen(argv, stdout=out, stderr=err, **popen_kwargs)

    ok = wait_port(port, timeout, proc=proc, name=name)
    if not ok:
        err_tail = err_path.read_text(encoding="utf-8", errors="replace")[-600:].strip()
        out_tail = out_path.read_text(encoding="utf-8", errors="replace")[-400:].strip()
        if err_tail:
            print(f"    [{name} stderr] {err_tail}", flush=True)
        if out_tail:
            print(f"    [{name} stdout] {out_tail}", flush=True)
    return ok


def report(label: str, ok: bool, log: str) -> None:
    if ok:
        print(f"    started  -> {label}")
    else:
        print(f"    FAILED   -> see .data/{log}")


def main() -> int:
    if "--status" in sys.argv:
        for name, port in (("postgres", 5432), ("milvus-lite", 19530), ("backend", 8000), ("frontend", 3000)):
            print(f"  {name:12s} 127.0.0.1:{port:<6d} {'UP' if port_open(port) else 'DOWN'}")
        return 0

    if "--stop" in sys.argv:
        for name, port in (("frontend", 3000), ("backend", 8000), ("milvus-lite", 19530)):
            if port_open(port):
                print(f"Stopping {name} on port {port}...")
                kill_port(port)
            else:
                print(f"{name} (port {port}) is not running")
        return 0

    if not port_open(5432):
        print(
            "[WARN] PostgreSQL (127.0.0.1:5432) is DOWN. "
            "Start it first with: brew services start postgresql@17",
            flush=True,
        )

    print("==> 1/3 milvus-lite (127.0.0.1:19530)")
    if port_open(19530):
        print("    already running, skip")
    else:
        report(
            "data dir .data/milvus_lite_data",
            launch("milvus-lite", [str(PY), str(ROOT / "scripts" / "run_milvus_lite.py")], ROOT, 19530, 60),
            "milvus-lite.err.log",
        )

    if "--restart-backend" in sys.argv and port_open(8000):
        print("    restarting backend on port 8000...")
        kill_port(8000)

    print("==> 2/3 backend FastAPI (127.0.0.1:8000)")
    if port_open(8000):
        print("    already running, skip")
    else:
        report(
            "http://localhost:8000/docs",
            launch(
                "backend",
                [str(PY), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--log-level", "info"],
                ROOT / "backend",
                8000,
                180,
            ),
            "backend.err.log",
        )

    print("==> 3/3 frontend Next.js (127.0.0.1:3000)")
    if port_open(3000):
        print("    already running, skip")
    else:
        node_bin = find_node()
        if not node_bin:
            print("    [FAIL] node not found in PATH. Install with: brew install node", flush=True)
        else:
            next_bin = str(ROOT / "frontend" / "node_modules" / "next" / "dist" / "bin" / "next")
            report(
                "http://localhost:3000",
                launch(
                    "frontend",
                    [str(node_bin), next_bin, "dev", "-p", "3000"],
                    ROOT / "frontend",
                    3000,
                    180,
                ),
                "frontend.err.log",
            )

    print()
    print("Frontend: http://localhost:3000")
    print("Backend : http://localhost:8000/docs")
    print("Milvus  : http://127.0.0.1:19530  (data: .data/milvus_lite_data)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
