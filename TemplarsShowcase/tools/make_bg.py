"""生成整页背景线稿 src/bg.svg —— 每一根线的坐标都是手写的，不含随机。

线在页内，不是边线：粗线压在文字后面，颜色够暗，文字照常可读。
走势：只走竖线与 45° 斜线；同一束线的几根永远平行；束线按固定位置分叉、汇合。
重心在左：左侧一束 3 线 + 两处分叉环，右侧只有 1 根主线加 1 根细伴线，折移位置也不同。
锚点由 Edge 无头模式实测；改版式后重跑本脚本。
用法: python -I tools/make_bg.py
"""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EDGE = Path("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")
W = 1080

W = 1080
MEASURE_JS = r"""
window.addEventListener('load', () => document.fonts.ready.then(() => {
  const page = document.querySelector('.page'), pr = page.getBoundingClientRect();
  const r = e => { const b = e.getBoundingClientRect(); return { top: Math.round(b.top - pr.top), h: Math.round(b.height) }; };
  const m = {
    H: Math.round(pr.height),
    slices: [...document.querySelectorAll('.slice')].map(s => ({ name: s.dataset.name, ...r(s) })),
    knots: [...document.querySelectorAll('.ph .knot')].map(k => { const b = r(k); return b.top + Math.round(b.h / 2); }),
    rows: [...document.querySelectorAll('.st.dot')].map(e => ({ ...r(e),
      cls: e.classList.contains('crit') ? 'crit' : e.classList.contains('warn') ? 'warn' : '' })),
  };
  document.title = 'M:' + JSON.stringify(m);
}));
"""


def measure() -> dict:
    import shutil
    import tempfile
    src = ROOT / "src/index.html"
    tmp = ROOT / "src/_measure.html"
    tmp.write_text(src.read_text(encoding="utf-8").replace("</body>", f"<script>{MEASURE_JS}</script></body>"), encoding="utf-8")
    # 独立的临时浏览器配置目录：即使桌面上的 Edge 正开着，无头测量也不会被并入那个进程而拿不到结果
    prof = tempfile.mkdtemp(prefix="tem_measure_")
    try:
        out = subprocess.run([str(EDGE), "--headless=new", "--disable-gpu", "--hide-scrollbars", "--window-size=1080,2000",
                              f"--user-data-dir={prof}", "--no-first-run",
                              "--virtual-time-budget=9000", "--dump-dom", tmp.as_uri()],
                             capture_output=True, timeout=180).stdout.decode("utf-8", "replace")
    finally:
        tmp.unlink(missing_ok=True)
        shutil.rmtree(prof, ignore_errors=True)
    m = re.search(r"<title>M:(.*?)</title>", out, re.S)
    if not m:
        raise SystemExit("测量失败：没有取到页面位置（bg.svg 未更新）")
    return json.loads(m.group(1))


def pth(*pts) -> str:
    return "M" + " L".join(f"{x:.2f} {y:.2f}" for x, y in pts)


def rgb(c) -> str:
    return f"rgb({c[0]},{c[1]},{c[2]})"


BG_RGB = (3, 10, 11)            # 页面底色 --bg0
DIM = .55                       # 背景线整体压暗：与底色的亮度差只留 55%，线宽不变（粗线 = 背景感）


def opaque(c, op):
    """把“颜色 + 不透明度”换成叠在底色上的等效不透明色：重叠处不再叠出更深 / 更亮的接缝。"""
    return tuple(round(c[i] * op + BG_RGB[i] * (1 - op)) for i in range(3))


def offset(pts, d):
    """折线的真垂直偏移（转角取斜接点），保证平行线在 45° 段与竖段上间距一致、转角对齐。
    本页线条都自上而下走；d > 0 即屏幕右侧，与原先 x + dx 的方向一致。"""
    import math
    ns = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        L = math.hypot(x1 - x0, y1 - y0)
        ux, uy = (x1 - x0) / L, (y1 - y0) / L
        ns.append((uy, -ux))
    out = [(pts[0][0] + d * ns[0][0], pts[0][1] + d * ns[0][1])]
    for i in range(1, len(pts) - 1):
        a, b = ns[i - 1], ns[i]
        k = 1 + a[0] * b[0] + a[1] * b[1]
        out.append((pts[i][0] + d * (a[0] + b[0]) / k, pts[i][1] + d * (a[1] + b[1]) / k))
    out.append((pts[-1][0] + d * ns[-1][0], pts[-1][1] + d * ns[-1][1]))
    return out


# ===================== 手写坐标 =====================
# 颜色全部压暗：线是纹理，不是主角。
RED_DK  = ((20, 70, 72), .60)        # 主束最粗层（名称沿用，实为暗青）
RED_MD  = ((30, 92, 92), .50)
RED_LT  = ((58, 128, 126), .40)
CYN_DK  = ((18, 58, 64), .52)
CYN_MD  = ((40, 104, 108), .42)
MIX_DK  = ((42, 76, 88), .44)        # 偏冷的灰蓝

# 内容实测边界（y）：每节标题 / 行 / 图片区。线只在文字列之外（x<300 或 x>780）走，
# 想去另一侧时，用 45° 折角在“两块内容之间的空档”里换边，永远不穿文字。
#   01 概述   1456–2050    02 接触  2190–3656   03 交火 3796–4957
#   04 包围   5097–6754    05 圣战  6894–8435   06 结论 8575–9116

# 主束 A（左）：三根平行线，竖线 + 45° 折移；折移全部落在各节标题之间的空档
A = [(150, 0), (150, 2075), (200, 2125), (200, 3720), (130, 3790), (130, 5020), (190, 5080),
     (190, 6820), (140, 6870), (140, 7320), (100, 7360), (100, 8500), (190, 8590), (190, 9999)]
A_STROKES = [(-30, 16, *RED_DK), (0, 9, *RED_MD), (26, 5, *RED_LT)]

# 分叉环：束里靠内侧的线整体平行绕开，再并回；外侧的线原地直行。
# 绕开的线互相平行、方向朝外，所以分叉与并回处没有任何一根线横穿另一根。
#   左：0 与 +26 两根一起向右绕开 100，-30（最粗）原地直行
#   右：0（主线）向左绕开 80，+24（伴线）原地直行
# 每个环必须完整落在主线的同一个竖段内。
# 第 4 个环在“圣战”小节里提前收拢，剪影区（牧师 / 教皇）不再有任何线穿过；
# 剪影区两侧的主束各向外让开一格，把两枚剪影夹在中间
B_LOOPS = [(2300, 3500), (4130, 4890), (5300, 6700), (7040, 7280)]

# 右线 R：主线 + 细伴线，折移与左侧错开
R = [(930, 0), (930, 2840), (900, 2870), (900, 4350), (950, 4400), (950, 6820), (910, 6860),
     (910, 7300), (970, 7360), (970, 8500), (940, 8530), (940, 9999)]
R_STROKES = [(0, 13, *CYN_DK), (24, 5, *CYN_MD)]

# 右侧分叉环：主线向左绕开再并回，伴线原地直行
R_LOOPS = [(2900, 3560), (4440, 4900), (5400, 6600), (6920, 7240)]

INNER = []      # 不再有凭空的页内线，所有线都从 A / R 分出
# 上面的坐标所依据的参考版式：各节上沿与页高（实测于 v1.5）。版式变化后按节映射到实测位置
REF_TOPS = [0, 1400, 2134, 3740, 5041, 6838, 8519]
REF_H = 9200
EAR_X = 360                      # 标签耳左端
# ====================================================


def x_at(poly, y):
    for (x0, y0), (x1, y1) in zip(poly, poly[1:]):
        if y0 <= y <= y1:
            return x0 if y1 == y0 else x0 + (x1 - x0) * (y - y0) / (y1 - y0)
    return poly[-1][0]


def main() -> None:
    m = measure()
    H = m["H"]
    top = m["slices"][1]["top"]                # 纸的上沿（开头那道水平折线所在的位置）
    y0 = top - 40                             # 线头先伸过上沿，再由 #paper 裁成上沿的折线形状
    y1 = H + 40                               # 线尾同理，伸过下沿后被裁成结尾折线的形状
    knots = m["knots"]

    # 手写坐标按参考版式写成；这里按节分段线性映射到实测位置，折移、分叉环仍落在原来那一节的同一相对位置。
    # 45° 折移只映射起点，终点保持原来的 dy（= dx），不会被拉成非 45°
    tops = [s["top"] for s in m["slices"]] + [H]
    ref = REF_TOPS + [REF_H]
    def ymap(y):
        for i in range(len(ref) - 1):
            if ref[i] <= y <= ref[i + 1]:
                return tops[i] + (y - ref[i]) * (tops[i + 1] - tops[i]) / (ref[i + 1] - ref[i])
        return y - ref[-1] + tops[-1]
    def remap(poly):
        out = [(poly[0][0], ymap(poly[0][1]))]
        for (xa, ya), (xb, yb) in zip(poly, poly[1:]):
            out.append((xb, out[-1][1] + (yb - ya)) if xa != xb else (xb, ymap(yb)))
        return out
    global A, R, B_LOOPS, R_LOOPS
    A, R = remap(A), remap(R)
    B_LOOPS = [(ymap(a), ymap(b)) for a, b in B_LOOPS]
    R_LOOPS = [(ymap(a), ymap(b)) for a, b in R_LOOPS]

    def clip(poly):
        out = [(x, max(y, y0)) for x, y in poly]
        out[-1] = (out[-1][0], min(out[-1][1], y1))
        return out

    # 卷首 / 卷尾的折线收口在 lip() 里按背景线位置生成，裁剪区沿用它的内沿（见下方）
    LIP_T = 3                       # 收口粗带的半宽（总宽 6）
    LIP_D = 14                      # 台阶深度：背景线从台阶里接出
    LIP_PAD = 10                    # 台阶比线束两侧各宽出的量
    LIP_C = 8                       # 台阶两侧 45° 斜边的水平跨度

    base = []

    def line(poly, w, color, op):
        """poly 已是最终中心线；颜色换成等效不透明色，重叠处无透明度叠加。"""
        d = pth(*clip(poly))
        base.append(f'  <path d="{d}" stroke="{rgb(opaque(color, op * DIM))}" stroke-width="{w}"/>')

    # 把分叉环直接并进车道折线：在主线的竖段里插入 45° 绕行
    def detour(P, loops, sign):
        pts = list(P)
        for ya, yb, d in loops:
            for i in range(len(pts) - 1):
                (x0, y0), (x1, y1) = pts[i], pts[i + 1]
                if x0 == x1 and y0 <= ya and yb <= y1:
                    pts[i + 1:i + 1] = [(x0, ya), (x0 + sign * d, ya + d), (x0 + sign * d, yb - d), (x0, yb)]
                    break
            else:
                raise SystemExit(f"分叉环 {ya}–{yb} 没有落在单一竖段内")
        return pts

    # 主束 A：-30 原地直行；0 与 +26 带绕行，二者互为真垂直偏移
    A0 = detour(A, [(ya, yb, 100) for ya, yb in B_LOOPS], +1)
    A_LANES = {-30: offset(A, -30), 0: A0, 26: offset(A0, 26)}
    for dx, w, c, op in A_STROKES:
        line(A_LANES[dx], w, c, op)

    # 右侧：主线 0 带绕行，伴线 +24 原地直行
    R0 = detour(R, [(ya, yb, 80) for ya, yb in R_LOOPS], -1)
    R_LANES = {0: R0, 24: offset(R, 24)}
    for dx, w, c, op in R_STROKES:
        line(R_LANES[dx], w, c, op)

    # 页内线组：把 2 根线按间距并排（真垂直偏移）
    for poly, gap, strokes in INNER:
        for i, (w, c, op) in enumerate(strokes):
            line(offset(poly, i * gap) if i else poly, w, c, op)

    # 阶段支线：从 A 的 +26 线上 45° 出去，水平走到标签耳。
    # 起点必须落在该线的竖段上；若上方 40px 正好是折移段，就改从下方 45° 上行接入。
    _, sw_, sc_, sop_ = next(s for s in A_STROKES if s[0] == 26)
    dots = []
    for yk in knots:
        lane = A_LANES[26]
        # 起点与引入段外再留 10px 纯竖段：支线不与车道的 45° 折移段相接或共线
        def straight(ya, yb):
            xs = [x_at(lane, y) for y in range(int(ya), int(yb) + 1, 2)]
            return max(xs) - min(xs) < .5
        up_ok = straight(yk - 40 - 22, yk)
        if not up_ok and not straight(yk, yk + 40 + 22):
            raise SystemExit(f"阶段支线 {yk} 上下都没有足够长的竖段")
        ys = yk - 40 if up_ok else yk + 40
        xa = x_at(lane, ys)
        lead = ys - 12 if up_ok else ys + 12          # 与车道重合的竖直引入段，接口处无缺口
        d = pth((xa, lead), (xa, ys), (xa + 40, yk), (EAR_X, yk))
        base.append(f'  <path d="{d}" stroke="{rgb(opaque(sc_, sop_ * DIM))}" stroke-width="{sw_}"/>')
        dots.append(f'  <circle cx="{EAR_X}" cy="{yk}" r="5" fill="{rgb(opaque((86, 170, 166), .8))}"/>')

    # ---------- 卷首 / 卷尾收口：一道粗带 + 外缘发丝线，在每束背景线穿过处下沉成一个台阶，线从台阶底接出 ----------
    def spans(yref):
        out = []
        for lanes, strokes in ((A_LANES, A_STROKES), (R_LANES, R_STROKES)):
            xs = [(x_at(lanes[dx], yref), w) for dx, w, c, op in strokes]
            out.append((min(x - w / 2 for x, w in xs) - LIP_PAD, max(x + w / 2 for x, w in xs) + LIP_PAD))
        return sorted(out)
    def lip(edge, sign, sp):
        # edge: 收口粗带中心线所在的 y；sign=+1 台阶向下（卷首），-1 向上（卷尾）
        pts = [(0, edge)]
        for xa, xb in sp:
            pts += [(xa - LIP_C, edge), (xa, edge + sign * LIP_D), (xb, edge + sign * LIP_D), (xb + LIP_C, edge)]
        pts.append((W, edge))
        return pts
    band_c = rgb(opaque((30, 92, 92), .9))        # 与背景线同材质，亮一档
    hair_c = rgb(opaque((140, 220, 214), .5))
    head_y, foot_y = top + 8, H - 8               # 外缘发丝线落在封面之外，不被封面盖住
    head = lip(head_y, +1, spans(top + 40))
    foot = lip(foot_y, -1, spans(H - 40))
    ends = []
    for pts, sgn in ((head, +1), (foot, -1)):     # offset 正值 = 行进方向左侧，即横线的上方
        ends.append(f'  <path d="{pth(*pts)}" stroke="{band_c}" stroke-width="{2 * LIP_T}"/>')
        ends.append(f'  <path d="{pth(*offset(pts, sgn * (LIP_T + 2.5)))}" stroke="{hair_c}" stroke-width="1"/>')
    # 背景线的裁剪区：卷首收口中心线 → 卷尾收口中心线；线在台阶底收住，接口压在粗带下
    paper = head + list(reversed(foot))
    paper_clip = ('<clipPath id="paper"><polygon points="'
                  + " ".join(f"{x:.2f},{y:.2f}" for x, y in paper) + '"/></clipPath>')

    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" fill="none"
     stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="6" shape-rendering="geometricPrecision">
<defs>{paper_clip}</defs>
<g clip-path="url(#paper)">
{chr(10).join(base)}
{chr(10).join(dots)}
</g>
{chr(10).join(ends)}
</svg>
'''
    dst = ROOT / "src/bg.svg"
    dst.write_text(svg, encoding="utf-8")
    print(dst, f"{len(svg) // 1024} KB", "H =", H, "paths =", len(base))


if __name__ == "__main__":
    main()
