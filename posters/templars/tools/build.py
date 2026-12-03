"""把 src/ 打包成单个 HTML，可直接双击打开并导出 PNG。打包逻辑在 posters/shared/bundle.py。

用法: python -I tools/build.py [src 下的页面文件名，默认 index.html]
输出: dist/圣殿骑士团_详情页.html（其他页面输出为 dist/<文件名>）
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "shared" if (ROOT / "shared").exists() else ROOT.parent / "shared"))  # 存档版本自带 shared/
import bundle  # noqa: E402

bundle.main(ROOT, "圣殿骑士团_详情页.html")
