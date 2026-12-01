"""生成页面里的数据类区块，写入 src/index.html 的标记区间。

用法: python -I tools/gen_blocks.py
  <!-- CHART:BEGIN --> … <!-- CHART:END -->  设计取向点图（数据来自 tools/calc_index.py）
  <!-- TREE:BEGIN -->  … <!-- TREE:END -->   北极星特质树 7×7（数据来自 assets/data/polaris.tree 与 perks.csv）
"""
import csv
import html
import runpy
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "src" / "index.html"

# 颜色经 dataviz 校验脚本在深色底 #02060c 上验证：强调色与灰的正常视觉 ΔE 17.3、CVD ΔE 15.4、对比度 ≥ 3:1
ACCENT = "#26a3cc"
GRAY = "#606d75"

METRICS = [   # (key, 标签, 说明)
    ("cap", "幅能容量", "每部署点"),
    ("dis", "幅能耗散", "每部署点"),
    ("ratio", "耗散 ÷ 容量", ""),
    ("armor", "装甲", "每部署点"),
    ("spd", "最大航速", ""),
]
VANILLA = [   # 原版谱系：同一灰色，以形状区分，并配图例
    ("低端技术", "square"),
    ("中线技术", "circle"),
    ("高新技术", "diamond"),
]


def marker(shape: str, x: float, y: float, r: float, fill: str, title: str) -> str:
    t = f"<title>{html.escape(title)}</title>"
    if shape == "square":
        return f'<rect x="{x - r:.1f}" y="{y - r:.1f}" width="{2 * r}" height="{2 * r}" fill="{fill}">{t}</rect>'
    if shape == "diamond":
        return (f'<path d="M{x:.1f} {y - r * 1.3:.1f} L{x + r * 1.3:.1f} {y:.1f} L{x:.1f} {y + r * 1.3:.1f} '
                f'L{x - r * 1.3:.1f} {y:.1f}Z" fill="{fill}">{t}</path>')
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{fill}">{t}</circle>'


def chart() -> str:
    data = runpy.run_path(str(ROOT / "tools" / "calc_index.py"))["out"]
    W, left, right = 888, 170, 40
    lo, hi = 50, 190
    row_h, top = 74, 56
    H = top + row_h * len(METRICS) + 40
    sx = lambda v: left + (v - lo) / (hi - lo) * (W - left - right)

    s = [f'<svg class="dotplot" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" '
         f'aria-label="天青工艺与原版三条技术谱系的指数对比，中线技术为 100">']
    # 刻度：实线发丝，100 加粗作为基线
    for v in range(lo, hi + 1, 20):
        x = sx(v)
        cls = "base" if v == 100 else "grid"
        s.append(f'<line class="{cls}" x1="{x:.1f}" y1="{top - 18}" x2="{x:.1f}" y2="{H - 34}"/>')
        s.append(f'<text class="tick" x="{x:.1f}" y="{H - 12}" text-anchor="middle">{v}</text>')
    s.append(f'<text class="tick" x="{sx(100):.1f}" y="{top - 26}" text-anchor="middle">中线技术 = 100</text>')

    for i, (key, label, note) in enumerate(METRICS):
        y = top + row_h * i + row_h / 2
        s.append(f'<line class="row" x1="{left}" y1="{y:.1f}" x2="{W - right}" y2="{y:.1f}"/>')
        s.append(f'<text class="mlabel" x="0" y="{y + 6:.1f}">{label}</text>')
        if note:
            s.append(f'<text class="mnote" x="0" y="{y + 26:.1f}">{note}</text>')
        for tech, shape in VANILLA:
            v = data[tech][key]
            s.append(marker(shape, sx(v), y, 5, GRAY, f"{tech} · {label}：{v}"))
        v = data["天青工艺"][key]
        x = sx(v)
        s.append(f'<line class="lead" x1="{sx(100):.1f}" y1="{y:.1f}" x2="{x:.1f}" y2="{y:.1f}"/>')
        s.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="11" fill="#02060c"/>')   # 2px 底色描边环
        s.append(marker("circle", x, y, 9, ACCENT, f"天青工艺 · {label}：{v}"))
        s.append(f'<text class="val" x="{x:.1f}" y="{y - 18:.1f}" text-anchor="middle">{v}</text>')
    s.append("</svg>")

    legend = ['<div class="legend">',
              f'<span><svg width="14" height="14"><circle cx="7" cy="7" r="6" fill="{ACCENT}"/></svg>天青工艺</span>']
    for tech, shape in VANILLA:
        legend.append(f'<span><svg width="14" height="14">{marker(shape, 7, 7, 4.5, GRAY, tech)}</svg>{tech}</span>')
    legend.append("</div>")
    # 表格视图：与点图同源的数值，读者无需估读位置
    techs = [t for t, _ in VANILLA] + ["天青工艺"]
    tbl = ['<table class="chart-table"><tr><th></th>' + "".join(f"<th>{t}</th>" for t in techs) + "</tr>"]
    for key, label, _ in METRICS:
        tbl.append(f"<tr><td>{label}</td>" + "".join(
            f'<td{" class=hl" if t == "天青工艺" else ""}>{data[t][key]}</td>' for t in techs) + "</tr>")
    tbl.append("</table>")
    return "\n" + "".join(legend) + "\n" + "".join(s) + "\n" + "".join(tbl) + "\n"


def tree() -> str:
    data = ROOT / "assets" / "data"
    perks = {r["id"]: r for r in csv.DictReader(open(data / "perks.csv", encoding="utf-8-sig")) if r.get("id")}
    rows = [line.strip().split(",") for line in (data / "polaris.tree").read_text(encoding="utf-8").splitlines()
            if line.strip()]
    cells = []
    for row in rows:
        for pid in row:
            if pid == "empty" or pid not in perks:
                cells.append('<i class="cell void"></i>')
                continue
            p = perks[pid]
            icon = Path(p["spritePath"]).name
            lvl = p["level"].lower()
            cells.append(f'<i class="cell {lvl}" title="{html.escape(p["name"])}">'
                         f'<img src="../assets/icons/perks/{icon}" width="44" height="44" alt=""></i>')
    return '\n<div class="tree">' + "".join(cells) + "</div>\n"


def put(text: str, name: str, block: str) -> str:
    b, e = f"<!-- {name}:BEGIN -->", f"<!-- {name}:END -->"
    i, j = text.index(b) + len(b), text.index(e)
    return text[:i] + block + text[j:]


def main() -> None:
    text = INDEX.read_text(encoding="utf-8")
    text = put(text, "CHART", chart())
    text = put(text, "TREE", tree())
    INDEX.write_text(text, encoding="utf-8")
    print("已更新 CHART 与 TREE 区块")


if __name__ == "__main__":
    main()
