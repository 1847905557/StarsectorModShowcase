"""把 src/ 打包成单个 HTML：内联 CSS、JS 和所有图片（data URI）。

用法: python -I tools/build.py [src 下的页面文件名，默认 index.html]
输出: dist/圣殿骑士团_详情页.html（其他页面输出为 dist/<文件名>）—— 可直接双击打开并导出 PNG。
"""
import base64
import mimetypes
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "dist" / "圣殿骑士团_详情页.html"

_cache: dict[Path, str] = {}


def data_uri(path: Path) -> str:
    path = path.resolve()
    if path not in _cache:
        mime = mimetypes.guess_type(path.name)[0] or ("font/ttf" if path.suffix == ".ttf" else "application/octet-stream")
        _cache[path] = f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode()
    return _cache[path]


def inline_urls(text: str, base: Path) -> str:
    """替换 CSS url(...) 与 HTML src="..." 中的本地相对路径。"""
    def css(m):
        ref = m.group(2)
        if ref.startswith(("data:", "http:", "https:", "#")):
            return m.group(0)
        return f"url({data_uri(base / ref)})"

    def attr(m):
        ref = m.group(2)
        if ref.startswith(("data:", "http:", "https:")) or not ref.lower().endswith(
                (".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg")):
            return m.group(0)
        return f'{m.group(1)}"{data_uri(base / ref)}"'

    def missing_img(m):
        ref = m.group(1)
        if ref.startswith(("data:", "http:", "https:")) or (base / ref).exists():
            return m.group(0)
        print("缺少图片，使用占位框:", ref)
        return f'<div class="shot-ph" data-path="{ref.replace("../", "")}">实机截图 · 待补</div>'

    text = re.sub(r"url\((['\"]?)([^)'\"]+)\1\)", css, text)
    text = re.sub(r'<img[^>]*\bsrc="([^"]+)"[^>]*>', missing_img, text)
    text = re.sub(r'(\bsrc=)"([^"]+)"', attr, text)
    return text


def main() -> None:
    page = sys.argv[1] if len(sys.argv) > 1 else "index.html"
    out = OUT if page == "index.html" else OUT.with_name(page)
    html = (SRC / page).read_text(encoding="utf-8")

    def link(m):
        css = (SRC / m.group(1)).read_text(encoding="utf-8")
        return "<style>\n" + inline_urls(css, SRC) + "\n</style>"

    def script(m):
        js = (SRC / m.group(1)).read_text(encoding="utf-8")
        return "<script>\n" + js.replace("</script", "<\\/script") + "\n</script>"

    # 先处理 HTML 自身的图片，再内联 CSS/JS，避免改写库代码里的 url( / src= 字样
    html = inline_urls(html, SRC)
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', link, html)
    html = re.sub(r'<script src="([^"]+)"></script>', lambda m: script(m), html)

    out.parent.mkdir(exist_ok=True)
    out.write_text(html, encoding="utf-8")
    print(f"{out}  {out.stat().st_size / 1024 / 1024:.1f} MB，内联图片 {len(_cache)} 张")


if __name__ == "__main__":
    main()
