"""把 posters/<mod>/src/ 下的页面打包成单个 HTML：内联 CSS、JS、图片和字体（data URI）。

各项目的 tools/build.py 只写输出文件名，然后调用这里的 main()。
src 里引用 ../../shared/... 的文件（导出脚本、modern-screenshot）从本目录读取（同时兼容旧存档的 common/ 路径）。
"""
import base64
import mimetypes
import re
import sys
from pathlib import Path

SHARED = Path(__file__).resolve().parent
EXTRA_MIME = {".ttf": "font/ttf", ".otf": "font/otf", ".woff2": "font/woff2"}

_cache: dict[Path, str] = {}


def resolve(base: Path, ref: str) -> Path:
    """相对路径照常解析；指向 shared/（或旧存档 common/）的引用一律落到本目录，确保独立存档也能打包。"""
    p = base / ref
    m = re.match(r"(?:\.\./)+(?:shared|common)/(.+)", ref)
    if m and not p.exists():
        p = SHARED / m.group(1)
    return p


def data_uri(path: Path) -> str:
    path = path.resolve()
    if path not in _cache:
        mime = mimetypes.guess_type(path.name)[0] or EXTRA_MIME.get(path.suffix, "application/octet-stream")
        _cache[path] = f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode()
    return _cache[path]


def inline_urls(text: str, base: Path) -> str:
    """替换 CSS url(...) 与 HTML src="..." 中的本地相对路径。"""
    def css(m):
        ref = m.group(2)
        if ref.startswith(("data:", "http:", "https:", "#")):
            return m.group(0)
        return f"url({data_uri(resolve(base, ref))})"

    def attr(m):
        ref = m.group(2)
        if ref.startswith(("data:", "http:", "https:")) or not ref.lower().endswith(
                (".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg")):
            return m.group(0)
        return f'{m.group(1)}"{data_uri(resolve(base, ref))}"'

    def missing_img(m):
        ref = m.group(1)
        if ref.startswith(("data:", "http:", "https:")) or resolve(base, ref).exists():
            return m.group(0)
        print("缺少图片，使用占位框:", ref)
        return f'<div class="shot-ph" data-path="{ref.replace("../", "")}">实机截图 · 待补</div>'

    text = re.sub(r"url\((['\"]?)([^)'\"]+)\1\)", css, text)
    text = re.sub(r'<img[^>]*\bsrc="([^"]+)"[^>]*>', missing_img, text)
    text = re.sub(r'(\bsrc=)"([^"]+)"', attr, text)
    return text


def build(root: Path, out_name: str, page: str = "index.html") -> Path:
    """打包 root/src/<page>。index.html 输出为 dist/<out_name>，其他页面输出为 dist/<page>。"""
    src = root / "src"
    out = root / "dist" / (out_name if page == "index.html" else page)
    html = (src / page).read_text(encoding="utf-8")

    def link(m):
        css = resolve(src, m.group(1)).read_text(encoding="utf-8")
        return "<style>\n" + inline_urls(css, src) + "\n</style>"

    def script(m):
        js = resolve(src, m.group(1)).read_text(encoding="utf-8")
        return "<script>\n" + js.replace("</script", "<\\/script") + "\n</script>"

    # 先处理 HTML 自身的图片，再内联 CSS/JS，避免改写库代码里的 url( / src= 字样
    html = inline_urls(html, src)
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', link, html)
    html = re.sub(r'<script src="([^"]+)"></script>', script, html)

    out.parent.mkdir(exist_ok=True)
    out.write_text(html, encoding="utf-8")
    print(f"{out}  {out.stat().st_size / 1024 / 1024:.1f} MB，内联图片 {len(_cache)} 张")
    return out


def main(root: Path, out_name: str) -> None:
    build(root, out_name, sys.argv[1] if len(sys.argv) > 1 else "index.html")
