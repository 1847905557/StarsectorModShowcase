"""完整版（v3「星界线艺」全篇）：生成 src/index.html，打包后为 dist/北极星之首_详情页.html。

用法:
  python -I tools/make_nebula.py      # 星云贴片或星云场有变时
  python -I tools/gen_full.py
  python -I tools/build.py

文案沿用 v1（Mod 原文只删节不加意；论坛原帖文本可改写）。
天青石受限区原样取自 src/parts/redzone.html 与 src/redzone.css。
"""
import csv
import html as H
import math
import random
import re
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import v2geom as g          # noqa: E402
import gen_v2 as s          # noqa: E402  封面、舰船队列、天青素公开部分、星云与星场
from gen_blocks import chart as _chart  # noqa: E402
from gen_arsenal import FAMILIES, SLOT  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = SRC / "index.html"
W = s.W
svg = s.svg
LINE = g.INK_LINE

# 每节一张独立星场（种子各不相同；高 3200，纵向重复时几乎看不出）
STARS = {"arrival": 41, "doctrine": 59, "arsenal": 83, "traits": 97, "system": 131,
         "academy": 157, "story": 173, "credits": 199}


def layers(name: str) -> str:
    return (f'  <div class="stars" style="background-image:url(../assets/v2/stars_{name}.svg)"></div>'
            f'<div class="field"></div>\n')


def chapter(no: str, latin: str, title: str, sub: str = "", side: str = "l") -> str:
    p = f"\n    <p>{sub}</p>" if sub else ""
    return f'''
  <header class="chapter {side}">
    <div class="numeral">{no}</div>
    <div class="latin">{latin}</div>
    <h2>{title}</h2>{p}
  </header>'''


def shot(path: str, title: str, sub: str, cls: str = "") -> str:
    return (f'<figure class="shot {cls}"><img src="../assets/shots/{path}" alt="">'
            f'<figcaption><b>{title}</b><span>{sub}</span></figcaption></figure>')


# ================================================================ Ⅰ 来者
def hyperbola_art() -> str:
    """一条双曲线轨道：从画面外切入，绕过焦点处的天体，再离开。只经过一次。"""
    vx, vy, a, b, rot = 250, 600, 170, 300, math.radians(-14)
    hx = vx - a                                        # 中心
    c = math.hypot(a, b)

    def P(t):
        x, y = hx + a * math.cosh(t) - vx, b * math.sinh(t)
        return (vx + x * math.cos(rot) - y * math.sin(rot), vy + x * math.sin(rot) + y * math.cos(rot))

    def R(x, y):                                      # 绕顶点旋转
        x, y = x - vx, y - vy
        return (vx + x * math.cos(rot) - y * math.sin(rot), vy + x * math.sin(rot) + y * math.cos(rot))

    pts = [P(-2.4 + 4.8 * i / 600) for i in range(601)]
    out = [f'<path d="{g.poly(pts)}" stroke="{LINE}" stroke-opacity=".42" stroke-width=".9" fill="none"/>']
    for k in (-1, 1):                                  # 渐近线
        x0, y0 = R(hx - 900, vy - k * 900 * b / a)
        x1, y1 = R(hx + 900, vy + k * 900 * b / a)
        out.append(f'<path d="M{x0:.1f} {y0:.1f} L{x1:.1f} {y1:.1f}" stroke="{LINE}" stroke-opacity=".10" stroke-width=".7" stroke-dasharray="2 7"/>')
    for i in range(-11, 12):                           # 等时间间隔的采样点：越近越快
        x, y = P(i * 0.2)
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{1.6 if i else 2.4}" fill="#ffffff" fill-opacity="{.75 if i == 0 else .4}"/>')
    fx, fy = R(hx + c, vy)
    out.append(f'<circle cx="{fx:.1f}" cy="{fy:.1f}" r="22" fill="url(#bodyglow)"/><circle cx="{fx:.1f}" cy="{fy:.1f}" r="3" fill="#ffffff"/>')
    out.append(f'<circle cx="{fx:.1f}" cy="{fy:.1f}" r="46" stroke="{LINE}" stroke-opacity=".16" stroke-width=".7" fill="none" stroke-dasharray="1 4"/>')
    lx, ly = P(-1.2)
    out.append(f'<text x="{lx + 16:.0f}" y="{ly:.0f}" class="mono">e = {c / a:.2f}</text>')
    return svg(W, 1300, "".join(out), "art")


def facts_art() -> str:
    cx, R = 444, 2400
    a = math.asin(470 / R)
    out = [g.arc(cx, R + 40, R, -math.pi / 2 - a, -math.pi / 2 + a, op=.3)]
    for x in (130, 444, 758):
        y = R + 40 - math.sqrt(R * R - (x - cx) ** 2)
        out.append(f'<circle cx="{x}" cy="{y:.1f}" r="4" fill="#01030a" stroke="{LINE}" stroke-opacity=".7"/>'
                   f'<circle cx="{x}" cy="{y:.1f}" r="1.4" fill="#ffffff"/>')
    return svg(888, 60, "".join(out))


def arrival() -> str:
    return f'''
<section class="slice arrival" data-name="01_来者">
{layers("arrival")}  {hyperbola_art()}
  {chapter("I", "The Arrival", "来者", "北极星来自英仙座之外。", "l")}
  <div class="prose">
    <p>一个在大崩塌后迁入英仙座星域的外来势力。</p>
    <p>它出现于 Askonia 危机余波未平之时，占据了 <em>Triglav</em> 星系，此后便固守领土 —— 于是便被称为军事孤立者。</p>
    <p>北极星每季度的战舰组装量堪比数个大型军事组织一年的总和，可它们最后却全部<em>周期性消失</em>，下落不明。</p>
  </div>
  <div class="epi" data-cut>它对于现有星际格局的影响还没有任何展现的迹象，关于它的一切敏感信息都保持着冰冷太空一贯的未知。</div>
  <div class="facts" data-cut>
    {facts_art()}
    <div class="fx"><b>新势力</b><span>北极星之首，以及……</span></div>
    <div class="fx"><b>Triglav</b><span>带有丰富元素的新星系</span></div>
    <div class="fx"><b>事件链</b><span>中等长度，内含可能非常困难的要素</span></div>
  </div>
</section>'''


# ================================================================ Ⅲ 后-决战教条
ACCENT, GRAY = "#26a3cc", "#606d75"   # dataviz 校验过的配色（深底上 ΔE 17.3、CVD ΔE 15.4）
METRICS = [("cap", "幅能容量", "每部署点"), ("dis", "幅能耗散", "每部署点"), ("ratio", "耗散 ÷ 容量", ""),
           ("armor", "装甲", "每部署点"), ("spd", "最大航速", "")]
VANILLA = [("低端技术", "square"), ("中线技术", "circle"), ("高新技术", "diamond")]


def marker(shape, x, y, r, fill, title):
    t = f"<title>{H.escape(title)}</title>"
    if shape == "square":
        return f'<rect x="{x - r:.1f}" y="{y - r:.1f}" width="{2 * r}" height="{2 * r}" fill="{fill}">{t}</rect>'
    if shape == "diamond":
        k = r * 1.3
        return f'<path d="M{x:.1f} {y - k:.1f} L{x + k:.1f} {y:.1f} L{x:.1f} {y + k:.1f} L{x - k:.1f} {y:.1f}Z" fill="{fill}">{t}</path>'
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{fill}">{t}</circle>'


def radial_chart() -> str:
    """星图式雷达：五条射线，中线技术 = 100 为基准圆；天青工艺的五个读数连成一个星座。"""
    import runpy
    data = runpy.run_path(str(ROOT / "tools" / "calc_index.py"))["out"]
    Wc, Hc, cx, cy, R100 = 888, 660, 444, 336, 140
    ang = [math.radians(-90 + 72 * i) for i in range(5)]
    rr = lambda v: R100 * v / 100
    P = lambda i, v: (cx + rr(v) * math.cos(ang[i]), cy + rr(v) * math.sin(ang[i]))
    o = []
    for v, op, da in ((50, .08, "1 6"), (150, .08, "1 6"), (200, .05, "1 8")):
        o.append(f'<circle cx="{cx}" cy="{cy}" r="{rr(v):.1f}" stroke="{LINE}" stroke-opacity="{op}" stroke-width=".7" fill="none" stroke-dasharray="{da}"/>')
    o.append(f'<circle cx="{cx}" cy="{cy}" r="{R100}" stroke="{LINE}" stroke-opacity=".38" stroke-width=".8" fill="none"/>')
    o.append(f'<text x="{cx + 8}" y="{cy - R100 - 8}" class="mono">中线技术 = 100</text>')
    for i, (key, label, note) in enumerate(METRICS):
        x1, y1 = P(i, 205)
        o.append(f'<path d="M{cx} {cy} L{x1:.1f} {y1:.1f}" stroke="{LINE}" stroke-opacity=".12" stroke-width=".7"/>')
        lx, ly = P(i, 222)
        anchor = "middle" if abs(math.cos(ang[i])) < .3 else ("start" if math.cos(ang[i]) > 0 else "end")
        dy = -10 if i == 0 else (16 if math.sin(ang[i]) > .5 else 4)
        o.append(f'<text class="mlabel" x="{lx:.1f}" y="{ly + dy:.1f}" text-anchor="{anchor}">{label}</text>')
        if note:
            o.append(f'<text class="mnote" x="{lx:.1f}" y="{ly + dy + 19:.1f}" text-anchor="{anchor}">{note}</text>')
        for tech, shape in VANILLA:
            x, y = P(i, data[tech][key])
            o.append(marker(shape, x, y, 3.6, GRAY, f"{tech} · {label}：{data[tech][key]}"))
    pts = [P(i, data["天青工艺"][k]) for i, (k, _, _) in enumerate(METRICS)]
    o.append(f'<path d="{g.poly(pts, close=True)}" stroke="{ACCENT}" stroke-width="1.3" fill="{ACCENT}" fill-opacity=".07"/>')
    for i, ((key, label, _), (x, y)) in enumerate(zip(METRICS, pts)):
        v = data["天青工艺"][key]
        o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="11" fill="url(#bodyglow)"/><circle cx="{x:.1f}" cy="{y:.1f}" r="4.6" fill="{ACCENT}"><title>天青工艺 · {label}：{v}</title></circle>')
        ox = 12 if math.cos(ang[i]) >= -0.1 else -12
        o.append(f'<text class="val" x="{x + ox:.1f}" y="{y - 10:.1f}" text-anchor="{"start" if ox > 0 else "end"}">{v}</text>')
    o.append(f'<circle cx="{cx}" cy="{cy}" r="2" fill="#ffffff" fill-opacity=".6"/>')
    aria = "；".join(f"{lab}：天青工艺 {data['天青工艺'][k]}，低端 {data['低端技术'][k]}，高新 {data['高新技术'][k]}" for k, lab, _ in METRICS)
    return (f'<svg class="radar" width="{Wc}" height="{Hc}" viewBox="0 0 {Wc} {Hc}" role="img" '
            f'aria-label="以中线技术为 100 的指数对比。{aria}">{s.DEFS}{"".join(o)}</svg>')


def legend() -> str:
    def glyph(shape, fill):
        return f'<svg width="12" height="12" aria-hidden="true">{marker(shape, 6, 6, 4 if shape != "circle" else 4.5, fill, "")}</svg>'
    items = [("circle", ACCENT, "天青工艺")] + [(sh, GRAY, t) for t, sh in VANILLA]
    return '<div class="legend">' + "".join(f"<span>{glyph(sh, c)}{t}</span>" for sh, c, t in items) + "</div>"


def keel_art() -> str:
    o = [f'<circle cx="60" cy="60" r="44" stroke="{LINE}" stroke-opacity=".3" stroke-width=".8" fill="none"/>',
         f'<circle cx="60" cy="60" r="56" stroke="{LINE}" stroke-opacity=".12" stroke-width=".7" fill="none" stroke-dasharray="1 5"/>']
    o += [g.tick(60, 60, 44, math.radians(a), 6, op=.45) for a in (-90, 0, 90, 180)]
    return svg(120, 120, "".join(o))


def doctrine() -> str:
    return f'''
<section class="slice doctrine" data-name="03_后-决战教条">
{layers("doctrine")}  {chapter("III", "Doctrine", '<span class="hy">后-</span>决战教条', '"疑似高科"，但装配与驾驶的体验，或许与你所熟悉的并不相同。', "r")}
  <div class="prose">
    <p>这些舰船不像是在常规对抗中淬炼而来。极为缓慢的航速与远距离的火力投射，反而隐约可见大崩塌前<em>决战教条</em>的影子。</p>
    <p>以能量武器为核心，辅以实弹与导弹；幅能耗散极强，容量却低得反常。</p>
  </div>
  <div class="chart" data-cut>
    {radial_chart()}
    {legend()}
    <div class="chart-foot"><p>每部署点折算。样本不含民用船与特殊舰船。</p></div>
  </div>
  <div class="keel" data-cut>
    <div class="keel-art">{keel_art()}<img src="../assets/icons/hullmods/PLSP_celestine_keel.png" width="56" height="56" alt=""></div>
    <div>
      <h4>天青素龙骨</h4>
      <p>所有天青工艺舰船均内置此插件。幅能寄存器的一半效用会被转化为耗散。<br>当耗散改装的数量多于电容时，实弹与能量武器的射程还将随之延伸。</p>
    </div>
  </div>
</section>'''


# ================================================================ Ⅳ 炮口与发射台
def trajectory(kind: str) -> str:
    """每个武器系列一枚弹道线符：抽象地画出它的飞行或作用方式。"""
    w, h, y = 150, 44, 22
    st = f'stroke="{LINE}" fill="none" stroke-linecap="round"'
    if kind == "Phonon":      # 驻波：能量储存在目标内部
        pts = [(x, y + 9 * math.sin(x / 6) * (x / w) ** 1.6) for x in range(0, 131)]
        body = f'<path d="{g.poly(pts)}" {st} stroke-opacity=".55" stroke-width=".8"/><circle cx="138" cy="{y}" r="5" {st} stroke-opacity=".5"/>'
    elif kind == "Magnetar":  # MIRV：一分为三
        body = (f'<path d="M4 {y} L70 {y}" {st} stroke-opacity=".55" stroke-width=".8"/>'
                + "".join(f'<path d="M70 {y} Q105 {y + d * .4} 142 {y + d}" {st} stroke-opacity=".45" stroke-width=".7"/>' for d in (-15, 0, 15))
                + f'<circle cx="70" cy="{y}" r="2" fill="#fff" fill-opacity=".7"/>')
    elif kind == "Expander":  # 曲线弹道
        body = "".join(f'<path d="M4 {y + 14} Q75 {y - 26 - k * 6} 146 {y + 4 + k * 4}" {st} stroke-opacity="{.55 - k * .17:.2f}" stroke-width=".8"/>' for k in range(3))
    elif kind == "Stream":    # 远射程光束：一条很长、渐弱的直线
        # 一条直线的包围盒高度为 0，默认的 objectBoundingBox 渐变会整条失效，必须用 userSpaceOnUse
        body = (f'<defs><linearGradient id="sf" gradientUnits="userSpaceOnUse" x1="4" y1="0" x2="150" y2="0">'
                f'<stop offset="0" stop-color="{LINE}" stop-opacity=".75"/><stop offset=".7" stop-color="{LINE}" stop-opacity=".3"/>'
                f'<stop offset="1" stop-color="{LINE}" stop-opacity="0"/></linearGradient></defs>'
                f'<path d="M6 {y} L150 {y}" stroke="url(#sf)" stroke-width="1.2"/>'
                f'<path d="M6 {y - 3} L104 {y - 3} M6 {y + 3} L104 {y + 3}" stroke="url(#sf)" stroke-width=".5" stroke-opacity=".5"/>'
                f'<circle cx="6" cy="{y}" r="2.4" fill="#fff" fill-opacity=".8"/>')
    elif kind == "Pulser":    # 顷刻倾泻的粒子团
        body = "".join(f'<circle cx="{8 + i * 15 + (i * i) * .6:.1f}" cy="{y}" r="{2.2 - i * .12:.2f}" fill="{LINE}" fill-opacity="{.75 - i * .06:.2f}"/>' for i in range(9))
    elif kind == "Impulse":   # 高初速：直线与速度线
        body = (f'<path d="M4 {y} L132 {y}" {st} stroke-opacity=".6" stroke-width="1"/><path d="M124 {y - 5} L136 {y} L124 {y + 5}" {st} stroke-opacity=".6" stroke-width=".9"/>'
                + "".join(f'<path d="M{10 + i * 14} {y - 7} L{22 + i * 14} {y - 7}" {st} stroke-opacity=".18" stroke-width=".7"/>' for i in range(5)))
    elif kind == "Tracker":   # 追踪曲线：追击者始终指向移动中的目标
        tx, ty, px, py, pts = 120.0, 40.0, 4.0, 6.0, []
        for _ in range(140):
            pts.append((px, py))
            dx, dy = tx - px, ty - py
            d = math.hypot(dx, dy) or 1
            px, py = px + dx / d * 1.1, py + dy / d * 1.1
            tx += .55
            if d < 2:
                break
        body = (f'<path d="{g.poly(pts)}" {st} stroke-opacity=".55" stroke-width=".8"/>'
                f'<path d="M120 40 L{tx:.1f} 40" {st} stroke-opacity=".2" stroke-width=".7" stroke-dasharray="1 4"/>')
    else:                     # Crystal：命中后分裂溅射
        body = (f'<path d="M4 {y} L104 {y}" {st} stroke-opacity=".55" stroke-width=".8"/>'
                + "".join(f'<path d="M106 {y} L{106 + 34 * math.cos(math.radians(a)):.1f} {y + 34 * math.sin(math.radians(a)) * .6:.1f}" {st} stroke-opacity=".4" stroke-width=".7"/>' for a in (-50, -25, 0, 25, 50))
                + f'<path d="M100 {y - 5} L106 {y} L100 {y + 5} L94 {y}Z" stroke="{LINE}" stroke-opacity=".7" fill="none" stroke-width=".8"/>')
    return f'<svg class="traj" width="{w}" height="{h}" viewBox="0 0 {w} {h}" aria-hidden="true">{body}</svg>'


def arsenal_block() -> str:
    cells = []
    for cn, en, slot, line, weapons in FAMILIES:
        guns = []
        for wid, name in weapons:
            w, hh = Image.open(ROOT / "assets" / "weapons" / f"{wid}.png").size
            guns.append(f'<img src="../assets/weapons/{wid}.png" width="{w}" height="{hh}" alt="{name}">')
        cells.append(f'''
    <div class="arm">
      <div class="arm-guns">{"".join(guns)}</div>
      <div class="arm-text">
        <div class="arm-head"><h4>{cn}</h4><span class="latin">{en}</span><span class="slot s-{slot.lower()}">{SLOT[slot]}</span></div>
        {trajectory(en)}
        <p>{line}</p>
      </div>
    </div>''')
    return '<div class="armory" data-cut>' + "".join(cells) + "\n  </div>"


def arsenal() -> str:
    return f'''
<section class="slice arsenal" data-name="04_炮口与发射台">
{layers("arsenal")}  {chapter("IV", "Arsenal", "炮口与发射台", "相似，但不总是相同。", "l")}
  {arsenal_block()}
  <div class="shots" data-cut>{shot("arsenal_01.jpg", "追迹", "阵列追迹 PD", "wide")}</div>
  <div class="shots two" data-cut>{shot("arsenal_02.jpg", "曲线弹道", "激发管")}{shot("arsenal_03.jpg", "碎片风暴", "碎晶重炮")}</div>
</section>'''


# ================================================================ Ⅴ 浸染至蓝
def flutter_spiral() -> str:
    """晶格颤振 0 → 200：一条向内收紧的阿基米德螺线。越积越密，100 处变得可见，到 200 处断裂、崩解成碎片。"""
    S, c = 440, 220
    r0, r1, turns = 200, 34, 2.6
    th = lambda v: v / 200 * turns * math.tau
    rr = lambda v: r0 - (r0 - r1) * v / 200
    P = lambda v: (c + rr(v) * math.cos(th(v) - math.pi / 2), c + rr(v) * math.sin(th(v) - math.pi / 2))
    o = []
    seg, prev = 2, None
    for v in range(0, 200, seg):              # 分段画，亮度随积累升高
        a, b = P(v), P(v + seg)
        op = .14 + .7 * (v / 200) ** 1.4
        w = .6 + .9 * (v / 200)
        o.append(f'<path d="M{a[0]:.1f} {a[1]:.1f} L{b[0]:.1f} {b[1]:.1f}" stroke="{"#8fdcef" if v >= 100 else LINE}" stroke-opacity="{op:.2f}" stroke-width="{w:.2f}" stroke-linecap="round"/>')
    rnd = random.Random(9)
    ex, ey = P(200)
    for _ in range(26):                       # 崩解：断口处飞散的碎片
        a = rnd.uniform(0, math.tau)
        d = rnd.uniform(8, 64)
        L = rnd.uniform(3, 9)
        x, y = ex + d * math.cos(a), ey + d * math.sin(a)
        o.append(f'<path d="M{x:.1f} {y:.1f} L{x + L * math.cos(a + 1):.1f} {y + L * math.sin(a + 1):.1f}" stroke="#bfefff" stroke-opacity="{rnd.uniform(.2, .8):.2f}" stroke-width=".9"/>')
    o.append(f'<circle cx="{ex:.1f}" cy="{ey:.1f}" r="26" fill="url(#bodyglow)"/>')
    for v, lab in ((0, "0"), (100, "100　可视"), (150, "150"), (200, "200")):
        x, y = P(v)
        nx, ny = (x - c), (y - c)
        d = math.hypot(nx, ny) or 1
        o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2.4" fill="#ffffff" fill-opacity=".85"/>')
        tx, ty = x + nx / d * 16, y + ny / d * 16
        anchor = "start" if nx >= 0 else "end"
        o.append(f'<text x="{tx:.1f}" y="{ty + 4:.1f}" class="mono" text-anchor="{anchor}">{lab}</text>')
    return svg(S, S, "".join(o), "spiral")


MECHS = [
    ("hullmods/PLSP_twinkle_modulator", "Hullmod", "星辉调频器", "与附近同样装配它的友舰组成幅能网络，自动同步软幅能。还可与星辉分流器配合。"),
    ("hullmods/PLSP_starlight_calibrator", "Hullmod", "星核校准器", "全场每一艘装配它的友舰，都将为所有同类缩短战术系统冷却。于是战斗如同魔法一般。"),
    ("hullsys/PLSP_shell_area", "Ship System", "护盾壳层配送器", "谱斑以自身为圆心，为周围友舰的护盾分担压力。它的火力则暂时由友舰代为输出。"),
    ("hullsys/PLSP_event_disturb", "Ship System", "事件扰断", "光锥为一艘友舰套上屏障，抹除迎面而来的弹幕，让它能暂时免受绝大多数威胁。"),
    ("hullsys/PLSP_repair_link", "Ship System", "界线链接", "视界线把战机视为舰船的延伸，为所有联队持续回复结构与装甲，并卸去其幅能。"),
    ("hullsys/PLSP_time_disturb", "Ship System", "时流干扰", "象限将周围所有敌舰的时流骤降至三分之一，让它们在短时间内无法抵抗友舰的攻击。"),
]


def network_art() -> str:
    """六项机制之间的一张细网：编队的力量来自彼此相连。"""
    rnd = random.Random(21)
    pts = [(rnd.uniform(60, 1020), rnd.uniform(30, 590)) for _ in range(16)]
    o = []
    for i, a in enumerate(pts):
        for b in pts[i + 1:]:
            d = math.dist(a, b)
            if d < 260:
                o.append(f'<path d="M{a[0]:.1f} {a[1]:.1f} L{b[0]:.1f} {b[1]:.1f}" stroke="{LINE}" stroke-opacity="{.13 * (1 - d / 260):.3f}" stroke-width=".7"/>')
    o += [f'<circle cx="{x:.1f}" cy="{y:.1f}" r="1.5" fill="#ffffff" fill-opacity=".35"/>' for x, y in pts]
    return svg(W, 620, "".join(o), "art net")


def traits() -> str:
    steps = [("01", "Inject", "注入", "由某些特定来源施加，对任何实体材料生效，但<b>对护盾同样有效</b>。"),
             ("02", "Resonate", "共振", "借助晶格颤振，造成更大的毁伤效果，但也可能<b>反而利用其强化防御</b>。"),
             ("03", "Shatter", "崩解", "各类扳机式触发。往往能让目标在一阵<b>剧烈的爆炸</b>中变为粉末。")]
    step_html = "".join(f'<div class="step"><div class="latin">{n}　{en}</div><h5>{zh}</h5><p>{p}</p></div>' for n, en, zh, p in steps)
    mech_html = "".join(
        f'<div class="mech"><div class="mech-ico"><img src="../assets/icons/{ic}.png" width="40" height="40" alt=""></div>'
        f'<div><div class="latin">{k}</div><h4>{n}</h4><p>{p}</p></div></div>' for ic, k, n, p in MECHS)
    return f'''
<section class="slice traits" data-name="05_浸染至蓝">
{layers("traits")}  {chapter("V", "Combat Traits", "浸染至蓝", "效果远大于它们单个简单相加之和。", "r")}
  <div class="prose">
    <p>从 "Perun 近轨道战役" 到 "Triglav 反击战"，北极星已经证明了自己在集团作战方面的专长 —— 这或许要归功于其独特的战术系统与舰船插件，也可能是因为这些舰船从设计之初就已高度分化。</p>
    <p>但这也暗示着，北极星舰船可能不擅长小规模作战或一对一式地决斗。</p>
    <p class="beat">只是<em>可能</em>。</p>
  </div>
  <div class="flutter" data-cut>
    <div class="fl-art">{flutter_spiral()}</div>
    <div class="fl-text">
      <div class="fl-head"><img src="../assets/icons/hullmods/PLSP_core_synchronizer.png" width="36" height="36" alt=""><div><div class="latin">Mechanic</div><h4>晶格颤振</h4></div></div>
      <p class="fl-lede">深埋于船体之中的不稳定共振能量。<br>越是积累，便离粉碎的边界线越近。</p>
      {step_html}
    </div>
  </div>
  <div class="mechs" data-cut>{network_art()}{mech_html}</div>
  <div class="shots two" data-cut>{shot("flutter_01.jpg", "满层颤振", "舰体表面的电弧")}{shot("formation_01.jpg", "幅能网络", "星辉调频器")}</div>
</section>'''


# ================================================================ Ⅵ Triglav
# 轨道半径（游戏内单位，取自 Mod 的 Triglav.java）：Veles 3200 · Perun 8400 · Vesna 12500（Chernobog 900、Belobog 1900 绕其运行）· Hors 18000
# 图中保持先后次序，间距为示意
PLANETS = [  # (key, 名称, 标签, 描述, 窗口中心 x, y, 直径, 文字在左 / 右)
    ("veles", "Veles", "星系关隘", "Triglav 星系的关隘。高空的拉锯战与低空的轰炸，已在它的表面留下了无法抹除的痕迹。", 800, 210, 170, "l"),
    ("perun", "Perun", "北极星首府", "拥有脆弱生物圈的行星，运行在几条小行星带之间。独特的位置造就了它近乎完美的自然星际防御能力。", 262, 600, 236, "r"),
    ("chernobog", "Chernobog", "军事要塞", "位于小行星带之内的贫瘠星球，几乎没有生产开发价值，但依仗天险，适合作为加工基地或军事堡垒。", 760, 1000, 150, "l"),
    ("belobog", "Belobog", "穹顶都市", "阴冷且沉默的沙海。穹顶都市与生态巢区，坚韧地从崖边与谷底生长而出。", 744, 1262, 150, "l"),
    ("hors", "Hors", "海盗自由港", "被永久冰层包裹的岩质星球。只有被逼无路的落魄者，才会考虑在此休整。", 250, 1520, 170, "r"),
]
STAR = (540, -150)
VESNA = (884, 1080)


def system_art(height: int) -> str:
    sx, sy = STAR
    o = []
    pairs = []          # (游戏距离, 图上半径)
    for d, (x, y) in ((3200, PLANETS[0][4:6]), (8400, PLANETS[1][4:6]), (12500, VESNA), (18000, PLANETS[4][4:6])):
        r = math.dist((sx, sy), (x, y))
        pairs.append((d, r))
        o.append(f'<circle cx="{sx}" cy="{sy}" r="{r:.1f}" stroke="{LINE}" stroke-opacity=".26" stroke-width=".8" fill="none"/>')

    def r_of(d):
        for (d0, r0), (d1, r1) in zip(pairs, pairs[1:]):
            if d <= d1:
                return r0 + (r1 - r0) * (d - d0) / (d1 - d0)
        return pairs[-1][1]
    rnd = random.Random(4)
    for d in (4000, 4200, 4600, 7300, 7400, 7600, 9600):   # 小行星带：散点
        r = r_of(d)
        for _ in range(220):
            a = rnd.uniform(-.2, math.pi + .2)
            rr = r + rnd.gauss(0, 7)
            x, y = sx + rr * math.cos(a), sy + rr * math.sin(a)
            if 0 <= y <= height:
                o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rnd.choice((.5, .6, .8))}" fill="#cfeaf3" fill-opacity="{rnd.uniform(.12, .4):.2f}"/>')
    vx, vy = VESNA
    for key in ("chernobog", "belobog"):
        x, y = next(p[4:6] for p in PLANETS if p[0] == key)
        o.append(f'<circle cx="{vx}" cy="{vy}" r="{math.dist((vx, vy), (x, y)):.1f}" stroke="{LINE}" stroke-opacity=".18" stroke-width=".7" fill="none" stroke-dasharray="2 5"/>')
    o.append(f'<circle cx="{vx}" cy="{vy}" r="14" fill="#0b1a28" stroke="{LINE}" stroke-opacity=".5" stroke-width=".8"/>'
             f'<text x="{vx + 22}" y="{vy + 4}" class="mono">VESNA</text>')
    for key, name, tag, desc, x, y, dm, side in PLANETS:
        r = dm / 2
        o.append(f'<circle cx="{x}" cy="{y}" r="{r + 9}" stroke="{LINE}" stroke-opacity=".34" stroke-width=".8" fill="none"/>')
        o += [g.tick(x, y, r + 9, math.radians(a), 6, op=.45) for a in (-90, 0, 90, 180)]
    o.append(f'<text x="{sx + 14}" y="22" class="mono">TRIGLAV</text>')
    return svg(W, height, "".join(o), "art")


def system() -> str:
    Hs = 1780
    wins = []
    for key, name, tag, desc, x, y, dm, side in PLANETS:
        wins.append(f'<div class="pw" style="left:{x - dm / 2:.0f}px;top:{y - dm / 2:.0f}px;width:{dm}px;height:{dm}px">'
                    f'<img src="../assets/planets/{key}.png" width="480" height="300" alt="{name}"></div>')
        tx = x - dm / 2 - 44 - 360 if side == "l" else x + dm / 2 + 44
        wins.append(f'<div class="pt {side}" style="left:{tx:.0f}px;top:{y - 58:.0f}px"><h4>{name}</h4><span>{tag}</span><p>{desc}</p></div>')
    # 第六个：星图上空无一物 —— 不在任何轨道上，窗口几乎没入黑暗
    wins.append('<div class="pw ghost" style="left:760px;top:1610px;width:130px;height:130px"><img src="../assets/planets/monument.png" width="480" height="300" alt=""></div>'
                '<div class="pt l" style="left:356px;top:1617px"><h4>？</h4><span>星图上空无一物</span><p>清冷的淡淡荧光。</p></div>')
    return f'''
<section class="slice system" data-name="06_Triglav">
{layers("system")}  {chapter("VI", "The System", "Triglav", "一颗白色恒星，五个有人居住的世界。", "l")}
  <div class="orrery" data-cut style="height:{Hs}px">{system_art(Hs)}{"".join(wins)}</div>
</section>'''


# ================================================================ 台词：沿一段圆弧排列
def arc_quotes(items, cls: str, step: int, R: float, apex: float, side: str, width: int, cw: int = 888, cut: bool = True) -> str:
    """几段台词共用一条圆弧作为轴线：每段的起点落在弧上，弧上一颗星对应一段。
    side="l"：圆心在左，弧向右凸；side="r"：圆心在右，弧向左凸。items 为 (正文, 注) 列表。"""
    n = len(items)
    Hh = step * (n - 1) + 130
    cy = step * (n - 1) / 2 + 14
    sgn = 1 if side == "l" else -1
    cx = apex - sgn * R

    def x_at(y):
        return cx + sgn * math.sqrt(max(0.0, R * R - (y - cy) ** 2))
    gap = 26
    arc_pts = [(x_at(y) - sgn * gap if side == "l" else x_at(y) - gap, y) for y in range(-10, Hh - 50, 4)]
    o = [f'<path d="{g.poly(arc_pts)}" stroke="{LINE}" stroke-opacity=".26" stroke-width=".8" fill="none"/>']
    blocks = []
    for i, (q, c) in enumerate(items):
        y = i * step
        x = x_at(y + 14)
        dx = x - gap
        o.append(f'<circle cx="{dx:.1f}" cy="{y + 14:.1f}" r="9" fill="url(#bodyglow)"/>'
                 f'<circle cx="{dx:.1f}" cy="{y + 14:.1f}" r="2.2" fill="#ffffff" fill-opacity=".85"/>')
        blocks.append(f'<div class="aq" style="left:{x:.0f}px;top:{y}px;width:{width}px">'
                      f'<span class="q">{q}</span><span class="c">{c}</span></div>')
    art = (f'<svg class="aq-arc" width="{cw}" height="{Hh}" viewBox="0 0 {cw} {Hh}" aria-hidden="true">'
           f'{s.DEFS}{"".join(o)}</svg>')
    dc = " data-cut" if cut else ""
    return f'<div class="{cls} arcq"{dc} style="height:{Hh}px">{art}{"".join(blocks)}</div>'


# ================================================================ Ⅶ 北天极学院
def constellation_tree() -> str:
    """7×7 特质树画成星座：特质是星，相邻的特质以细线相连；空位只留一粒暗点。"""
    data = ROOT / "assets" / "data"
    perks = {r["id"]: r for r in csv.DictReader(open(data / "perks.csv", encoding="utf-8-sig")) if r.get("id")}
    rows = [ln.strip().split(",") for ln in (data / "polaris.tree").read_text(encoding="utf-8").splitlines() if ln.strip()]
    step, pad, ic = 62, 31, 40
    S = pad * 2 + step * 6
    cells = {}
    for j, row in enumerate(rows):
        for i, pid in enumerate(row):
            cells[(i, j)] = perks.get(pid) if pid != "empty" else None
    o, imgs = [], []
    for (i, j), p in cells.items():
        x, y = pad + i * step, pad + j * step
        for di, dj in ((1, 0), (0, 1)):
            q = cells.get((i + di, j + dj))
            if p and q:
                o.append(f'<path d="M{x} {y} L{x + di * step} {y + dj * step}" stroke="{LINE}" stroke-opacity=".2" stroke-width=".7"/>')
        if not p:
            o.append(f'<circle cx="{x}" cy="{y}" r="1.4" fill="{LINE}" fill-opacity=".25"/>')
            continue
        lvl = p["level"].lower()
        if lvl == "vital":
            o.append(f'<circle cx="{x}" cy="{y}" r="26" stroke="{LINE}" stroke-opacity=".5" stroke-width=".8" fill="none"/>'
                     f'<circle cx="{x}" cy="{y}" r="30" stroke="{LINE}" stroke-opacity=".16" stroke-width=".7" fill="none" stroke-dasharray="1 4"/>')
        elif lvl == "special":
            o.append(f'<circle cx="{x}" cy="{y}" r="24" stroke="{LINE}" stroke-opacity=".2" stroke-width=".7" fill="none" stroke-dasharray="1 4"/>')
        icon = Path(p["spritePath"]).name
        imgs.append(f'<img class="{lvl}" src="../assets/icons/perks/{icon}" width="{ic}" height="{ic}" alt="" title="{H.escape(p["name"])}" '
                    f'style="left:{x - ic / 2}px;top:{y - ic / 2}px">')
    return f'<div class="ctree" style="width:{S}px;height:{S}px">{svg(S, S, "".join(o))}{"".join(imgs)}</div>'


def academy() -> str:
    quotes = [('"船头向左旋转五度。"', "操舵手 Armorholder Chang，被问及如何精准地利用最后一块完好装甲板挡下来袭鱼雷时"),
              ('"都用上反物质了你告诉我你还在用拨号上网吗？"', "匿名黑客在卢德战舰控制台上的留言"),
              ('"我们连为一体！就是这片星域中最坚不可摧的长城！"', "Triglav 内星系战争，后期动员口号")]
    qh = arc_quotes(quotes, "quotes", step=124, R=900, apex=46, side="l", width=380, cw=440, cut=False)
    return f'''
<section class="slice academy" data-name="07_北天极学院">
{layers("academy")}  {chapter("VII", "Academy", "北天极学院", "被一些人称之为军事理论的圣地。", "r")}
  <div class="banner"><img src="../assets/planets/academy.jpg" width="2274" height="1140" alt=""></div>
  <div class="ac" data-cut>
    <div class="ac-left">
      <div class="prose">
        <p>位于北极星境内最大殖民地的学院暂不向你本人敞开大门，但你的副官可以前往进修。所获得的特质点数，将用于逐渐填充一张特质树。</p>
      </div>
      {qh}
    </div>
    <div class="ac-tree">{constellation_tree()}<div class="tree-cap">北极星特质树　　"永远铭记我们为何来到此地。"</div></div>
  </div>
</section>'''


# ================================================================ Ⅷ 一名普通学员
def halo_art() -> str:
    """人物身后的几道圆弧：像光晕，也像她所在的轨道。"""
    cx, cy = 250, 330
    o = [g.arc(cx, cy, r, math.radians(a0), math.radians(a1), op=op, w=.8)
         for r, a0, a1, op in ((210, -200, 20, .32), (246, -170, -10, .18), (300, -215, -60, .12), (330, -40, 40, .1))]
    o.append(f'<circle cx="{cx}" cy="{cy}" r="210" fill="url(#bodyglow)" opacity=".35"/>')
    o += [g.tick(cx, cy, 210, math.radians(a), 7, op=.4) for a in (-150, -90, -30)]
    return svg(500, 660, "".join(o), "halo")


def story() -> str:
    faces = "".join(f'<img src="../assets/people/PLSP_athea_{n}.png" width="64" height="64" alt="">' for n in ("relaxed", "thinking", "closed", "sad"))
    lines = [('"...加油...Skia！"', "战斗开始"), ('"北天极学院里接受的特训...是时候派上用场辽..."', "抵达前线"),
             ('"...击毁之后，能分给咱一些残片当纪念品么..."', "遭遇强敌")]
    lh = arc_quotes(lines, "lines", step=76, R=700, apex=360, side="r", width=470)
    return f'''
<section class="slice story" data-name="08_一名普通学员">
{layers("story")}  {chapter("VIII", "The Story", "一名普通学员", "当你与北极星的关系足够亲密，通讯录里会多出一个名字。", "l")}
  <div class="st" data-cut>
    <div class="st-fig">{halo_art()}<img src="../assets/people/athea_half.png" width="543" height="671" alt="Skia Athea"></div>
    <div class="st-text">
      <div class="name">SKIA ATHEA</div>
      <div class="role">北天极学院学员</div>
      <div class="prose">
        <p>说话总带着一点慢吞吞的腔调，似乎永远没睡醒，也不太愿意被人认出来。签下这份临时雇佣合同的时候，你大概还不知道自己雇来的是谁。</p>
        <p>而这只是一段<em>故事</em>的开始。</p>
      </div>
      <div class="faces">{faces}</div>
    </div>
  </div>
  {lh}
  <div class="cast" data-cut>
    <img src="../assets/people/PLSP_great.png" width="96" height="96" alt="">
    <div><h4>GREAT</h4><p>莫诺科远洋公司的船员，对黄金有着异乎寻常的执着。她会为你打理一些……理财产品。</p></div>
  </div>
</section>'''


# ================================================================ Ⅸ 天青素（公开部分沿用样张；其后接受限区）
def celestine_full() -> str:
    sec = s.celestine()
    red = (SRC / "parts" / "redzone.html").read_text(encoding="utf-8")
    # 受限区的深色底与扫描线放进一个真实元素（导出引擎只对真实元素的遮罩生效），上下两端渐隐
    red = red.replace('<div class="redzone" data-cut>', '<div class="redzone" data-cut><div class="rz-bg"></div>', 1)
    i = sec.rindex("</section>")
    return sec[:i] + red + sec[i:]


# ================================================================ Ⅹ 致谢
def credits() -> str:
    trails = g.star_trails(540, 440, seed=12, n=150, rmin=90, rmax=900)
    rings = "".join(g.arc(540, 440, r, math.radians(a0), math.radians(a1), op=op)
                    for r, a0, a1, op in ((120, -200, 20, .3), (150, -150, -30, .16)))
    return f'''
<section class="slice credits" data-name="10_致谢">
{layers("credits")}  {chapter("X", "Credits", "致谢", "", "r")}
  <div class="cr" data-cut>
    <div>
      <h4 class="latin">Contributors</h4>
      <dl>
        <dt>Lead</dt><dd>AnyIDElse　阿朴君 (A_PIAO_JUN)</dd>
        <dt>Scripting</dt><dd>AnyIDElse</dd>
        <dt>Art</dt><dd>阿朴君 (A_PIAO_JUN)　影之光 (ShadowLight)　紫猫 (Ykaris)　scythe</dd>
        <dt>Audio</dt><dd>影之光 (ShadowLight)</dd>
        <dt>Technical</dt><dd>Originem</dd>
        <dt>Original idea</dt><dd>溶子 (Tenshi)</dd>
        <dt>Translation</dt><dd>Scarlet-MagicianX26</dd>
        <dt>QA</dt><dd>AnyFarerElse 质量保证团队</dd>
      </dl>
    </div>
    <div>
      <h4 class="latin">Compatibility</h4>
      <dl>
        <dt>Nexerelin</dt><dd>作为可玩势力，附带开局选项</dd>
        <dt>UNGP</dt><dd>天极卫队　先发制人　阵面无光<small>"没了军团，我们还剩什么？"</small></dd>
        <dt>LunaLib</dt><dd>可关闭部分视觉特效</dd>
        <dt>Chatter</dt><dd>专属角色战斗台词</dd>
        <dt>其他</dt><dd>New Beginnings　Console Commands 等</dd>
      </dl>
    </div>
  </div>
  <div class="fine">
    <p>贡献者创作的素材版权归各自作者所有。</p>
    <p>部分图标来自 game-icons.net，依 Creative Commons Attribution 3.0 授权使用，作者信息见 game-icons.net/about.html#authors。</p>
    <p>第三方代码的授权信息见各自源文件。</p>
  </div>
  <div class="closing" data-cut>
    {svg(W, 900, trails + rings, "art")}
    <img src="../assets/faction/crest.png" alt="">
    <p>于是，星就此复归</p>
  </div>
</section>'''


# ================================================================ Ⅱ 舰船：样张的队列 + 实机截图
def fleet_full() -> str:
    sec = s.fleet()
    i = sec.rindex("</section>")
    shots = ('  <div class="shots" data-cut>' + shot("fleet_01.jpg", "天极之下", "战线推进", "wide") + "</div>\n"
             '  <div class="shots two" data-cut>' + shot("fleet_02.jpg", "惯性投射闪现", "凌日") + shot("fleet_03.jpg", "朔望传送门", "新月") + "</div>\n")
    return sec[:i] + shots + sec[i:]


# ================================================================ 组装
def write_stars() -> None:
    for name, seed in STARS.items():
        (ROOT / "assets" / "v2" / f"stars_{name}.svg").write_text(g.starfield2(1080, 2600, seed), encoding="utf-8")


def main() -> None:
    s.write_starfields()
    write_stars()
    body = "".join([s.cover(), arrival(), fleet_full(), doctrine(), arsenal(), traits(), system(),
                    academy(), story(), celestine_full(), credits()])
    page = f'''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>北极星之首 [Polaris Prime] · 详情页</title>
<link rel="stylesheet" href="v2.css">
<link rel="stylesheet" href="redzone.css">
<link rel="stylesheet" href="full.css">
</head>
<body>
<!--
  由 tools/gen_full.py 生成。可以直接在这里改文字，改完交给 Claude 同步回脚本；
  同步之前重新生成会被自动拦下，不会覆盖你的修改。
  · 每个 <section class="slice"> 导出为一组图片，文件名前缀取 data-name。
  · 切片超过「单张最大高度」时，只在带 data-cut 的元素顶部切开。
  · 实机截图放进 assets/shots/，缺失时打包为占位框。
  · 引号内的句子均取自 Mod 的 descriptions.csv。
-->
<main class="page">
{body}
</main>
{s.TOOLBAR}
{s.FIELD_JS}
<script src="../vendor/modern-screenshot.umd.js"></script>
<script src="export.js"></script>
</body>
</html>
'''
    # 手改保护：若 src/index.html 与上次生成的快照不同，说明有人手动改过，拒绝覆盖，等同步回脚本后再生成
    snap = SRC / ".generated_index.html"
    if OUT.exists() and snap.exists() and OUT.read_text(encoding="utf-8") != snap.read_text(encoding="utf-8") \
            and "--force" not in sys.argv:
        raise SystemExit("src/index.html 有手动修改，尚未同步回脚本。为避免覆盖，已停止。"
                         "（确认要丢弃手改时加 --force）")
    OUT.write_text(page, encoding="utf-8")
    snap.write_text(page, encoding="utf-8")
    print("写入", OUT)


if __name__ == "__main__":
    main()
