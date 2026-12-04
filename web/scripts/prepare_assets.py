"""两站共用素材准备的输入预检、文件输出和统计。"""
import argparse
import json
import shutil
from functools import partial
from pathlib import Path

from PIL import Image


def arguments(web: Path, *, core: bool = False):
    parser = argparse.ArgumentParser()
    parser.add_argument("--mod-dir", required=True, type=Path)
    if core:
        parser.add_argument("--core-dir", required=True, type=Path)
    parser.add_argument("--out-root", type=Path, default=web)
    parser.add_argument("--dry-run", action="store_true", help="检查输入并列出输出，不写入")
    return parser.parse_args()


def encode_webp(im: Image.Image, dst: Path, *, lossless: bool = True, quality: int = 90) -> None:
    if lossless:
        im.save(dst, format="WEBP", lossless=True, method=6)
    else:
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGB")
        im.save(dst, format="WEBP", quality=quality, method=6)


def save_webp(src: Path, dst: Path, *, lossless: bool = True, quality: int = 90) -> None:
    with Image.open(src) as im:
        encode_webp(im, dst, lossless=lossless, quality=quality)


class AssetPlan:
    def __init__(self, out_root: Path):
        self.root = out_root.resolve()
        self.files = set()
        self.dirs = set()
        self.outputs = {}

    def require(self, *paths: Path) -> None:
        self.files.update(paths)

    def glob(self, directory: Path, pattern: str, *, recursive: bool = False) -> list[Path]:
        self.dirs.add(directory)
        matches = directory.rglob(pattern) if recursive else directory.glob(pattern)
        return sorted(path for path in matches if path.is_file())

    def add(self, dst: Path, write, *sources: Path) -> None:
        target = self.root / dst
        if target in self.outputs:
            raise ValueError(f"重复输出：{target}")
        self.require(*sources)
        self.outputs[target] = write

    def copy(self, src: Path, dst: Path) -> None:
        self.add(dst, partial(shutil.copy2, src), src)

    def webp(self, src: Path, dst: Path, *, lossless: bool = True, quality: int = 90) -> None:
        self.add(dst, partial(save_webp, src, lossless=lossless, quality=quality), src)

    def json(self, dst: Path, data) -> None:
        text = json.dumps(data, ensure_ascii=False, indent=2)
        self.add(dst, lambda path: path.write_text(text, encoding="utf-8", newline="\n"))

    def validate(self) -> None:
        missing = sorted([p for p in self.files if not p.is_file()] + [p for p in self.dirs if not p.is_dir()])
        if missing:
            raise SystemExit("缺少必要输入：\n" + "\n".join(str(path) for path in missing))

    def run(self, *, dry_run: bool) -> None:
        self.validate()
        for path, write in self.outputs.items():
            if dry_run:
                print(path.relative_to(self.root))
            else:
                path.parent.mkdir(parents=True, exist_ok=True)
                write(path)
        print(f"{'拟输出' if dry_run else '已输出'} {len(self.outputs)} 个文件 → {self.root}")
