"""把一个长图项目的当前状态存成独立版本：posters/<mod>/versions/<名称>/ 下含可重建的 src、tools、assets、fonts、README，
已打包好的 dist，以及一份 shared/（导出脚本、modern-screenshot、打包脚本），存档目录可以单独打包。

各项目的 tools/save_version.py 调用这里的 main()。
"""
import shutil
import sys
from pathlib import Path

SHARED = Path(__file__).resolve().parent
IGNORE = shutil.ignore_patterns("__pycache__", "_*.html")


def save(root: Path, name: str) -> Path:
    dst = root / "versions" / name
    if dst.exists():
        raise SystemExit(f"版本已存在，拒绝覆盖: {dst}")
    dst.mkdir(parents=True)
    for d in ("src", "tools", "assets", "fonts", "dist"):
        if (root / d).exists():
            shutil.copytree(root / d, dst / d, ignore=IGNORE)
    shutil.copytree(SHARED, dst / "shared", ignore=IGNORE)
    if (root / "README.md").exists():
        shutil.copy2(root / "README.md", dst / "README.md")
    print("已存档:", dst, f"{sum(f.stat().st_size for f in dst.rglob('*') if f.is_file()) / 1e6:.1f} MB")
    return dst


def main(root: Path) -> None:
    if len(sys.argv) < 2:
        raise SystemExit("用法: python -I tools/save_version.py v<号>_<说明>")
    save(root, sys.argv[1])
