"""把当前状态存成独立版本 versions/<名称>/，旧版永不覆盖。存档逻辑在 posters/shared/archive.py。

用法: python -I tools/save_version.py v2.9_说明
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "shared" if (ROOT / "shared").exists() else ROOT.parent / "shared"))  # 存档版本自带 shared/
import archive  # noqa: E402

archive.main(ROOT)
