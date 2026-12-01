"""把当前状态存成一个独立版本：versions/<名称>/ 下含完整可重建的 src、tools、assets、fonts、vendor、README，
以及已打包好的单文件 HTML。之后每一版都先存档再改，旧版永不被覆盖。

用法: python -I tools/save_version.py v1_脊线线条
"""
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
name = sys.argv[1]
dst = ROOT / "versions" / name
if dst.exists():
    raise SystemExit(f"版本已存在，拒绝覆盖: {dst}")
dst.mkdir(parents=True)
for d in ("src", "tools", "assets", "fonts", "vendor", "dist"):
    if (ROOT / d).exists():
        shutil.copytree(ROOT / d, dst / d, ignore=shutil.ignore_patterns("__pycache__", "_*.html"))
if (ROOT / "README.md").exists():
    shutil.copy2(ROOT / "README.md", dst / "README.md")
print("已存档:", dst, f"{sum(f.stat().st_size for f in dst.rglob('*') if f.is_file()) / 1e6:.1f} MB")
