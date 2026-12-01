"""生成 v2「星界线艺」样张：src/sample_v2.html + assets/v2/ 下的星场贴图。

用法: python -I tools/gen_v2.py && python -I tools/build.py sample_v2.html
样张只含 封面 / 目击到的舰船们 / 天青素（公开部分）三段，用来确定方向，不替换现有 index.html。
"""
import math
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import v2geom as g  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "sample_v2.html"
V2 = ROOT / "assets" / "v2"
SHIPS = ROOT / "assets" / "ships"
W = 1080
DEFS = ('<defs><radialGradient id="bodyglow"><stop offset="0" stop-color="#e8f8fc" stop-opacity=".8"/>'
        '<stop offset=".35" stop-color="#8fdcef" stop-opacity=".25"/><stop offset="1" stop-color="#8fdcef" stop-opacity="0"/>'
        '</radialGradient></defs>')


# ================================================================ 星云贴片（全页通用）
def neb(name: str, x: int, y: int, w: int, op: float = .35, rot: int = 0, flip: bool = False) -> str:
    """在切片里放一块星云贴片。x, y 为贴片中心（相对切片左上角），w 为宽度。
    贴片是黑底冷蓝 JPG，以 screen 叠加，黑色部分不可见；op 控制若有若无的程度（建议 .2 – .45）。"""
    tf = f"translate(-50%, -50%) rotate({rot}deg)" + (" scaleX(-1)" if flip else "")
    return (f'<img class="neb" src="../assets/nebula/{name}.jpg" alt="" '
            f'style="left:{x}px;top:{y}px;width:{w}px;opacity:{op};transform:{tf}">')


def svg(w, h, body, cls="", style="") -> str:
    st = f' style="{style}"' if style else ""
    return (f'<svg class="{cls}" width="{w}" height="{h}" viewBox="0 0 {w} {h}" aria-hidden="true"{st}>'
            f'{DEFS}{body}</svg>')


def write_starfields() -> None:
    """每节一张独立星场，种子各不相同、不平铺，避免各节亮星落在同一位置。"""
    V2.mkdir(parents=True, exist_ok=True)
    for name, seed in STARS.items():
        (V2 / f"stars_{name}.svg").write_text(g.starfield2(1080, 2600, seed), encoding="utf-8")


STARS = {"cover": 101, "fleet": 233, "celestine": 377}


# ================================================================ 封面
def cover() -> str:
    H, cx, cy = 1500, 540, 520
    art = [
        g.star_trails(cx, cy, seed=3),
        g.orbit(cx + 40, cy + 30, 760, 250, -17, body_t=208, op=.22),
        g.orbit(cx, cy, 600, 168, 11, op=.12, dash="1 7"),
        g.armillary(cx, cy, 300),
        g.precession(cx, cy, a=150, e=.62, n=9, op=.13),
    ]
    labels = (
        '<text x="862" y="282" class="mono">ε 23.44°</text>'
        '<text x="548" y="134" class="mono">δ +90°</text>'
        '<text x="140" y="742" class="mono">Ω</text>'
    )
    return f'''
<section class="slice cover" data-name="00_封面">
  <div class="field"></div>
  {svg(W, H, "".join(art) + labels, "cover-art")}
  <img class="cover-crest" src="../assets/faction/crest.png" alt="" style="top:{cy}px">
  <div class="cover-title">
    <h1>北极星之首</h1>
    <div class="latin">Polaris Prime</div>
  </div>
  <div class="kv">孤星启明</div>
  <dl class="cover-notes">
    <div><dt>Author</dt><dd>AnyIDElse</dd><dd class="dim">AnyFarerElse 质量保证团队</dd></div>
    <div><dt>Requires</dt><dd>LazyLib　GraphicsLib　MagicLib</dd><dd>BoxUtil（需最新版）</dd>
      <dd>具备大量特效</dd><dd class="dim">独显最低需求：GTX 1050<br>核显最低需求：Ultra 5 125H 或 R7 7840</dd></div>
    <div><dt>Notice</dt><dd>本 Mod 为论坛 / 官网论坛独占</dd><dd>请勿随意传播，谢谢</dd></div>
  </dl>
  <div class="cover-foot">远行星号中文论坛</div>
</section>'''


# ================================================================ 章首：大号序数 + 细标题，左右交替
def chapter(no: str, latin: str, title: str, sub: str, side: str = "l") -> str:
    return f'''
  <header class="chapter {side}">
    <div class="numeral">{ {"Ⅱ": "II", "Ⅸ": "IX"}.get(no, no) }</div>
    <div class="latin">{latin}</div>
    <h2>{title}</h2>
    <p>{sub}</p>
  </header>'''


# ================================================================ 目击到的舰船们
from gen_fleet import CLASSES, PICKS  # noqa: E402  复用 v1 的舰船数据与原文

SCALE = 0.5


def size(h, s=SCALE):
    w, hh = Image.open(SHIPS / f"{h}.png").size
    return round(w * s), round(hh * s)


def lineup() -> str:
    """各舰级立在同心大圆的一段圆弧上（弧中间高、两端低，像站在一颗星球的地平线上）。
    点名的三艘在原位加作图圆，引线下垂到该行下方的注记；其余舰船只标中文名。"""
    cx, R0, top = W / 2, 4200, 30
    cap_h, gap_row, note_h = 30, 56, 118
    parts, html, y = [], [], top
    for k, (cn, en, ships) in enumerate(CLASSES):
        sz = [size(h) for h, _, _ in ships]
        tall = max(hh for _, hh in sz)
        y_base = y + tall                                   # 本行弧顶（中点）的 y
        R = R0 + 400 * k
        cy = y_base + R
        sum_w = sum(w for w, _ in sz)
        gap = min(52, (840 - sum_w) / max(1, len(sz) - 1)) if len(sz) > 1 else 0
        x = cx + 24 - (sum_w + gap * (len(sz) - 1)) / 2
        a_half = math.asin(500 / R)
        parts.append(g.arc(cx, cy, R, -math.pi / 2 - a_half, -math.pi / 2 + a_half, op=.30, w=.8))
        has_pick = False
        for (h, zh, zl), (w, hh) in zip(ships, sz):
            sx = x + w / 2
            sag = R - math.sqrt(R * R - (sx - cx) ** 2)
            by = y_base + sag
            if h in PICKS:
                has_pick = True
                no, cls, pzh, pzl, desc = PICKS[h]
                mcy = by - hh / 2
                r = max(w, hh) * 0.56 + 4                   # 紧贴舰影，不压到相邻舰船
                parts.append(f'<circle cx="{sx:.1f}" cy="{mcy:.1f}" r="{r:.1f}" stroke="#cfeaf3" stroke-opacity=".42" stroke-width=".8" fill="none"/>')
                parts.append(f'<circle cx="{sx:.1f}" cy="{mcy:.1f}" r="{r + 12:.1f}" stroke="#cfeaf3" stroke-opacity=".18" stroke-width=".7" fill="none" stroke-dasharray="1 5"/>')
                for a in (-60, 30, 120, 210):
                    parts.append(g.tick(sx, mcy, r, math.radians(a), 6, op=.5))
                ny = y_base + cap_h + 26                    # 注记顶
                parts.append(f'<path d="M{sx:.1f} {mcy + r + 12:.1f} V{ny + 6:.1f} H{sx + 22:.1f}" stroke="#cfeaf3" stroke-opacity=".38" stroke-width=".7" fill="none"/>')
                parts.append(f'<circle cx="{sx:.1f}" cy="{mcy + r + 12:.1f}" r="1.6" fill="#cfeaf3" fill-opacity=".7"/>')
                html.append(f'<div class="ln-note" style="left:{sx + 32:.0f}px;top:{ny - 6:.0f}px">'
                            f'<div class="nt-head"><i>{no}</i><b>{pzh}</b><span class="latin">{pzl}　/　{cls}</span></div>'
                            f'<p>{desc}</p></div>')
                html.append(f'<figure class="ln-ship picked" style="left:{sx:.1f}px;top:{by - hh:.1f}px;width:{w}px">'
                            f'<img src="../assets/ships/{h}.png" width="{w}" height="{hh}" alt=""></figure>')
            else:
                html.append(f'<figure class="ln-ship" style="left:{sx:.1f}px;top:{by - hh:.1f}px;width:{w}px">'
                            f'<img src="../assets/ships/{h}.png" width="{w}" height="{hh}" alt="">'
                            f'<figcaption>{zh}</figcaption></figure>')
            x += w + gap
        # 舰级名竖排，悬在弧的左端上方
        ax = cx - 500
        ay = cy - math.sqrt(R * R - 500 ** 2)
        html.append(f'<div class="ln-cls" style="left:{ax - 7:.0f}px;top:{ay - 76:.0f}px"><b>{cn}</b></div>')
        y = y_base + cap_h + (note_h if has_pick else 0) + gap_row
    H = round(y)
    return (f'<div class="lineup" data-cut style="height:{H}px">{svg(W, H, "".join(parts), "ln-arcs")}{"".join(html)}</div>')


def fleet() -> str:
    return f'''
<section class="slice fleet" data-name="02_目击到的舰船们">
  <div class="field"></div>
  {chapter("Ⅱ", "The Fleet", "目击到的舰船们", "相较于单打独斗，它们更适合集团作战。", "l")}
  {lineup()}
</section>'''


# ================================================================ 天青素（公开部分）
def celestine() -> str:
    S, c = 600, 300
    art = [
        f'<circle cx="{c}" cy="{c}" r="262" stroke="#cfeaf3" stroke-opacity=".16" stroke-width=".7" fill="none"/>',
        f'<circle cx="{c}" cy="{c}" r="280" stroke="#cfeaf3" stroke-opacity=".08" stroke-width=".7" fill="none" stroke-dasharray="1 6"/>',
    ]
    for d in range(0, 360, 5):
        art.append(g.tick(c, c, 262, math.radians(d), 7 if d % 45 == 0 else 3, op=.32 if d % 45 == 0 else .16))
    art.append(g.tesseract(c, c, 94))
    art.append(f'<circle cx="{c}" cy="{c}" r="58" fill="url(#coreglow)"/>')
    art.append('<text x="300" y="590" class="mono" text-anchor="middle">{4, 3, 3}</text>')
    defs_extra = ('<defs><radialGradient id="coreglow"><stop offset="0" stop-color="#02060c" stop-opacity=".95"/>'
                  '<stop offset=".6" stop-color="#02060c" stop-opacity=".7"/><stop offset="1" stop-color="#02060c" stop-opacity="0"/>'
                  '</radialGradient></defs>')
    g1 = svg(120, 120, g.rose(60, 60, 44, 3, 1, op=.6) + g.rose(60, 60, 52, 3, 1, op=.18))
    g2 = svg(120, 120, g.rose(60, 60, 44, 7, 3, op=.6) + g.rose(60, 60, 52, 7, 3, op=.18))
    return f'''
<section class="slice celestine" data-name="09_天青素">
  <div class="field"></div>
  {chapter("Ⅸ", "Celestine", "天青素", "天青工艺之所以被称为天青工艺。", "r")}
  <div class="specimen">
    {svg(S, S, defs_extra + "".join(art))}
    <img src="../assets/icons/celestine.png" width="96" height="96" alt="天青素">
  </div>
  <div class="prose">
    <p>天青素是北极星独家掌握的加工材料，按工艺分为粗加工与精加工两类。</p>
    <p>仅仅是粗加工产物就足以在民用产品中成为奢侈品。它们几乎存在于每一艘天青工艺舰船的关键部件之中。</p>
  </div>
  <div class="materials" data-cut>
    <div class="material">
      {g1}
      <div class="latin">Grade Ⅰ</div>
      <h4>粗加工天青素</h4>
      <blockquote>"仿若装置内那些足以令 速子科技 眼热的粗加工天青素如同可批量消耗的廉价耗材。"<cite>光行差-级驱逐舰</cite></blockquote>
    </div>
    <div class="material">
      {g2}
      <div class="latin">Grade Ⅱ</div>
      <h4>精加工天青素</h4>
      <blockquote>"限制它发挥实力的最大因素可能只剩下它不计其数的 精加工天青素 器件带来的维护开支了。"<cite>凌日-级战列舰</cite></blockquote>
    </div>
  </div>
  <div class="public" data-cut>
    英仙座星域对 "<span class="rumor">天青石</span>" 的了解仅限于北极星的高科技制品或太空军武库，在外界人士的印象中，这种<em>青蓝色晶体</em>通常以碎砾与粉尘形式存在，有着足以颠覆星域的材料学特性和物理研究价值，<em>供应量极少且来源不明</em>。
  </div>
  <div class="descend"></div>
</section>'''


TOOLBAR = '''
<aside class="toolbar no-export">
  <h4>导出图片</h4>
  <label>格式 <select id="exp-format"><option value="jpeg" selected>JPEG</option><option value="png">PNG</option></select></label>
  <label>JPEG 质量 <input id="exp-quality" type="number" value="90" min="50" max="100" step="1"></label>
  <label>像素倍率 <select id="exp-scale"><option value="1">1×</option><option value="2" selected>2×</option><option value="3">3×</option></select></label>
  <label>单张最大高度 <input id="exp-maxh" type="number" value="2400" step="100" min="600"></label>
  <label>显示切点 <input id="exp-cuts" type="checkbox" style="width:auto"></label>
  <button id="exp-all">导出全部切片</button>
  <div class="log" id="exp-log"></div>
  <h4 class="nav-title">目录</h4>
  <nav class="nav" id="nav"></nav>
</aside>'''


FIELD_JS = '''<script>
// 整页连续星云场：每节的 .field 取 field.jpg 中与该节纵向位置对应的一段，相邻两节天然衔接
function placeField() {
  const page = document.querySelector(".page");
  for (const s of document.querySelectorAll(".slice")) {
    const f = s.querySelector(".field");
    if (f) f.style.backgroundPositionY = -(s.getBoundingClientRect().top - page.getBoundingClientRect().top) + "px";
  }
}
placeField(); document.fonts.ready.then(placeField); addEventListener("load", placeField);
</script>'''


def main() -> None:
    write_starfields()
    html = f'''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>北极星之首 · v2 样张</title>
<link rel="stylesheet" href="v2.css">
</head>
<body>
<!-- 由 tools/gen_v2.py 生成，请改脚本后重新运行 -->
<main class="page">
{cover()}
{fleet()}
{celestine()}
</main>
{TOOLBAR}
{FIELD_JS}
<script src="../vendor/modern-screenshot.umd.js"></script>
<script src="export.js"></script>
</body>
</html>
'''
    OUT.write_text(html, encoding="utf-8")
    print("写入", OUT)


if __name__ == "__main__":
    main()
