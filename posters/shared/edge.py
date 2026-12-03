"""Edge 无头模式：截图与取 DOM。

每次调用都用独立的临时浏览器配置目录：即使桌面上的 Edge 正开着，也不会被并入那个进程而拿不到结果。
"""
import shutil
import subprocess
import tempfile
from pathlib import Path

CANDIDATES = [
    Path("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"),
    Path("C:/Program Files/Microsoft/Edge/Application/msedge.exe"),
]


def edge_path() -> Path:
    for p in CANDIDATES:
        if p.exists():
            return p
    raise SystemExit("没有找到 Edge，请在 posters/shared/edge.py 的 CANDIDATES 里补上 msedge.exe 的路径")


def run(url: str, *args: str, width: int = 1080, height: int = 2000, scale: float = 1,
        budget_ms: int = 9000, timeout: int = 180) -> subprocess.CompletedProcess:
    prof = tempfile.mkdtemp(prefix="showcase_edge_")
    try:
        return subprocess.run(
            [str(edge_path()), "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
             f"--user-data-dir={prof}", f"--force-device-scale-factor={scale}", f"--window-size={width},{height}",
             f"--virtual-time-budget={budget_ms}", *args, url],
            capture_output=True, timeout=timeout)
    finally:
        shutil.rmtree(prof, ignore_errors=True)


def screenshot(page: Path, out: Path, width: int = 1080, height: int = 2000, scale: float = 1,
               budget_ms: int = 9000) -> None:
    run(page.resolve().as_uri(), f"--screenshot={out}", width=width, height=height, scale=scale, budget_ms=budget_ms)


def dump_dom(page: Path, width: int = 1080, height: int = 2000, budget_ms: int = 9000) -> str:
    return run(page.resolve().as_uri(), "--dump-dom", width=width, height=height, budget_ms=budget_ms).stdout.decode("utf-8", "replace")
