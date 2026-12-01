"""三张方向小样（不影响正式页面）：同一块内容「舰船识别」y 2380–3720，基于 v1.5。
A = 背景质感：背景粗线与底面按封面流程渲染（明暗起伏、颗粒、景深），不用任何图片
B = 纹样规格：舰船条目外围一组从旗帜折线衍生的大型框线
C = 版面组织：按威胁分级的主次构图
用法: python -I comps/make_comps.py
"""
import random
import re
import subprocess
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

D = Path(__file__).resolve().parent
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
Y0, HH = 2380, 1340
BG = (3, 10, 11)


def shot(html: str, out: Path, y: int, h: int, scale: float = 1, extra_css: str = ""):
    css = (f"<style>html,body{{overflow:hidden}} body{{margin-top:-{y}px !important}} "
           f".toolbar,.slice-btn{{display:none !important}} {extra_css}</style></head>")
    tmp = D / "_shot.html"
    tmp.write_text(html.replace("</head>", css, 1), encoding="utf-8")
    subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--force-device-scale-factor={scale}",
                    f"--window-size=1080,{h}", "--virtual-time-budget=9000", f"--screenshot={out}", tmp.as_uri()],
                   capture_output=True, timeout=180)
    tmp.unlink(missing_ok=True)


def noise(size, scale, seed):
    """低频噪声：小图随机灰度 → 放大 → 模糊，得到大尺度的平滑起伏（0–255）。"""
    rnd = random.Random(seed)
    w, h = max(2, size[0] // scale), max(2, size[1] // scale)
    im = Image.new("L", (w, h))
    im.putdata([rnd.randrange(256) for _ in range(w * h)])
    return im.resize(size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(scale * .35))


# ---------------------------------------------------------------- A
def comp_a(base: str):
    W2, H2 = 2160, HH * 2
    # 1) 背景线蒙版：把 v1.5 的 bg.svg 单独渲染出来（黑底），按亮度取蒙版
    svg = (D / "bg_v15.svg").read_text(encoding="utf-8")
    page = f"<!doctype html><html><head></head><body style='margin:0;background:#000'>{svg}</body></html>"
    raw = D / "_lanes.png"
    shot(page, raw, Y0, HH, 2)
    lanes = Image.open(raw).convert("RGB")
    lum = lanes.convert("L").point(lambda v: min(255, max(0, (v - 6) * 5)))   # 线 = 亮，底 = 0

    # 2) 底面：深青黑 + 大尺度明暗起伏（极弱），左下一层极淡的血色雾
    field = Image.new("RGB", (W2, H2), BG)
    n1 = noise((W2, H2), 360, 11).point(lambda v: int(max(0, v - 110) * .09))
    field = ImageChops.add(field, Image.merge("RGB", (n1.point(lambda v: v // 3), n1, n1)))
    haze = noise((W2, H2), 520, 23).point(lambda v: int(max(0, v - 120) * .16))
    side = Image.linear_gradient("L").rotate(90, expand=True).resize((W2, H2))   # 左亮右暗
    haze = ImageChops.multiply(haze, side.point(lambda v: int(v * .8)))
    field = ImageChops.add(field, Image.merge("RGB", (haze, haze.point(lambda v: v // 6), haze.point(lambda v: v // 6))))

    # 3) 背景线：在 v1.5 的颜色上整体提一档（×1.9），再乘两层起伏：
    #    沿线的细起伏（蚀刻金属带）+ 纵向的大尺度明暗（线从暗处浮出、再沉回暗处），边缘略软；
    #    线下一层极淡的投影，让线“浮”在底面之上
    fine = noise((W2, H2), 140, 37).point(lambda v: int(128 + (v - 128) * .7))
    slow = noise((W2 // 8, H2), 900, 41).resize((W2, H2)).point(lambda v: int(60 + v * .9))
    mod = ImageChops.multiply(fine, slow).point(lambda v: min(255, int(v * 2.6)))
    lift = lanes.point(lambda v: min(255, int(v * 1.5)))
    band = ImageChops.multiply(lift, Image.merge("RGB", (mod, mod, mod)))
    band = ImageChops.add(band, Image.new("RGB", (W2, H2), BG))
    soft = lum.filter(ImageFilter.GaussianBlur(1.2))
    cast = lum.filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v * .5))
    img = Image.composite(Image.new("RGB", (W2, H2), (0, 2, 3)), field, cast)
    img = Image.composite(band, img, soft)

    # 4) 颗粒
    rnd = Image.effect_noise((W2, H2), 40)
    pos = rnd.point(lambda v: max(0, v - 128) * 7 // 64)
    neg = rnd.point(lambda v: max(0, 128 - v) * 7 // 64)
    img = ImageChops.subtract(ImageChops.add(img, Image.merge("RGB", (pos,) * 3)), Image.merge("RGB", (neg,) * 3))
    img.save(D / "A_bg.jpg", quality=90)
    raw.unlink(missing_ok=True)

    css = (f".page{{background-image:url('A_bg.jpg') !important;background-size:1080px {HH}px !important;"
           f"background-position:0 {Y0}px !important;background-repeat:no-repeat !important}}")
    shot(base, D / "A_背景质感.png", Y0, HH, 1, css)


# ---------------------------------------------------------------- B
def comp_b(base: str):
    """舰船条目区外围：旗帜式多重折线框。线宽与背景线同档、颜色比背景线亮一级；左重右轻。"""
    # 框的范围（页面坐标）：x 40–1040，y 2872–3690；左右竖边在文字栏之外
    x0, x1, y0, y1 = 10, 1070, 2872, 3690
    w, h = x1 - x0, y1 - y0
    c = 46       # 切角
    m = (h // 2)  # 竖边中部台阶
    def frame(i, lw, col):
        d = 10 * i     # 第 i 重框向内缩
        L, R, T, B = d, w - d, d, h - d
        cc = c - d * .4
        p = (f"M{w/2-44} {T} L{L+cc} {T} L{L+18} {T+cc} L{L+18} {m-60} L{L} {m-42} L{L} {m+42} L{L+18} {m+60} "
             f"L{L+18} {B-cc} L{L+cc} {B} L{w/2-44} {B} "
             f"M{w/2+44} {T} L{R-cc} {T} L{R-18} {T+cc} L{R-18} {m-60} L{R} {m-42} L{R} {m+42} L{R-18} {m+60} "
             f"L{R} {B-cc} L{R-cc} {B} L{w/2+44} {B}")
        return f"<path d='{p}' stroke='{col}' stroke-width='{lw}' fill='none'/>"
    # 脊线穿过上下边处：一枚向内的 V 形折口（旗帜正中那道箭头）
    def chev(y, s):
        return (f"<path d='M{w/2-44} {y} L{w/2-14} {y + s*30} M{w/2+44} {y} L{w/2+14} {y + s*30}' "
                f"stroke='rgb(70,138,134)' stroke-width='2' fill='none'/>")
    svg = (f"<svg xmlns='http://www.w3.org/2000/svg' width='{w}' height='{h}' viewBox='0 0 {w} {h}' "
           f"stroke-linejoin='miter' shape-rendering='geometricPrecision'>"
           + frame(0, 6, "rgb(22,62,62)") + frame(1, 2, "rgb(52,112,110)") + frame(2, 1, "rgb(36,86,86)")
           + chev(0, 1) + chev(h, -1) + "</svg>")
    (D / "B_frame.svg").write_text(svg, encoding="utf-8")
    # 右半边整体降一档：左重右轻
    css = (f".page::after{{content:'';position:absolute;left:{x0}px;top:{y0}px;width:{w}px;height:{h}px;z-index:-1;"
           f"background:url('B_frame.svg') no-repeat;"
           f"-webkit-mask:linear-gradient(90deg,#000 0,#000 50%,rgba(0,0,0,.55) 50%,rgba(0,0,0,.55) 100%)}}")
    shot(base, D / "B_纹样规格.png", Y0, HH, 1, css)


# ---------------------------------------------------------------- C
def comp_c(base: str):
    """按威胁分级：大主教 = 主条目（巨大拉丁名作底、通栏的应对结论）；帕拉丁 / 十字军 / 枪骑士 = 中条目；
    殉道者 / 耶稣士 / 条顿 = 一行紧凑名录。内容与顺序按威胁重排，原文不改。"""
    s, e = base.index('<div class="ships" data-cut>'), base.index("</section>", base.index('<div class="ships" data-cut>'))
    new = '''<div class="ships cc" data-cut>
  <div class="cc-hero">
    <div class="cc-ghost">ARCHBISHOP</div>
    <div class="st dot crit">
      <div class="l"><span class="log">霸主战争委员会 · 现行悬赏</span>
        <p class="cc-verdict">目前没有已知战术能够有效抵消该舰级的优势。</p>
        <p class="cc-sub">提供稳定击败方法者，可领取现行悬赏 · 1,200,000 星币</p></div>
      <div class="r"><div class="nm">大主教<small>否决者</small></div><span class="latin">Archbishop · Nullifier</span>
        <p class="sys">拦截者无人机 · <b>Interdictor Drones</b></p></div>
    </div>
  </div>
  <div class="cc-mid">
    <div class="st dot crit">
      <div class="l"><span class="log">应对建议</span><p>已知唯一不致惨重伤亡的战术：以一艘主力舰牵制，再由重型突击驱逐舰与巡洋舰利用其偶尔暴露的弱点。</p></div>
      <div class="r"><div class="nm">帕拉丁<small>惩戒者</small></div><span class="latin">Paladin · Retributor</span><p class="sys">神圣冲锋 · <b>Holy Charge</b></p></div>
    </div>
    <div class="st dot warn">
      <div class="l"><span class="log">应对建议</span><p>应尽可能避免交战。最有效的摧毁方法是施加压倒性火力，迫使其陷入无法取胜的 “幅能战”。</p></div>
      <div class="r"><div class="nm">十字军<small>卫道士</small></div><span class="latin">Crusader · Bulwark</span><p class="sys">庇护之盾 · <b>Aegis Shield</b></p></div>
    </div>
    <div class="st dot warn">
      <div class="l"><span class="log">应对建议</span><p>以更快的舰船从侧翼包抄，在其无法正面对准目标时攻击相对脆弱的舰体。</p></div>
      <div class="r"><div class="nm">枪骑士<small>复仇者</small></div><span class="latin">Chevalier · Avenger</span><p class="sys">神引之触 · <b>Divine Reach</b></p></div>
    </div>
  </div>
  <div class="cc-low">
    <div class="cc-item"><b>殉道者</b><i>Martyr · Illuminator</i><p>被摧毁时反应堆猛烈爆炸，波及附近所有舰船。</p></div>
    <div class="cc-item"><b>耶稣士</b><i>Jesuit · Elucidator</i><p>应视为相当于重型驱逐舰的威胁，集中全部火力尽快消灭。</p></div>
    <div class="cc-item"><b>条顿</b><i>Teuton</i><p>有航母支援时，是极其危险的威胁。</p></div>
  </div>
</div>
'''
    html = base[:s] + new + base[e:]
    css = """
.cc-hero{position:relative;padding:34px 0 46px}
.cc-ghost{position:absolute;left:-56px;right:-56px;top:-6px;text-align:center;font-family:var(--f-latin);font-weight:700;
  font-size:150px;letter-spacing:.06em;line-height:1;color:#0c2224;z-index:-1;white-space:nowrap}
.cc-hero .r .nm{font-size:44px;letter-spacing:.18em}.cc-hero .r .nm small{font-size:16px}
.cc-hero .r .nm + .latin{font-size:12.5px;margin-top:6px}
.cc-verdict{font-size:26px !important;line-height:1.55;color:#f3e3de !important;letter-spacing:.06em;text-shadow:0 0 24px rgba(127,0,0,.8)}
.cc-sub{margin-top:10px !important;font-size:13px;letter-spacing:.14em;color:var(--muted)}
.cc-hero .st.dot::before{top:24px}.cc-hero .st.dot::after{top:27px}
.cc-mid .st + .st{margin-top:34px}.cc-mid .r .nm{font-size:28px}.cc-mid .l p{font-size:16.5px}
.cc-low{display:flex;margin:64px 0 0;padding-top:22px;position:relative}
.cc-low::before{content:'';position:absolute;left:12%;right:12%;top:0;height:1px;background:linear-gradient(90deg,transparent,var(--hair) 20%,var(--hair) 80%,transparent)}
.cc-item{flex:1 1 0;text-align:center;padding:0 22px}
.cc-item b{display:block;font-size:19px;font-weight:600;letter-spacing:.2em;color:var(--text-hi)}
.cc-item i{display:block;font-style:normal;font-family:var(--f-latin);font-size:9.5px;letter-spacing:.24em;text-transform:uppercase;color:var(--cyan)}
.cc-item p{margin-top:8px;font-family:var(--f-sans);font-weight:300;font-size:12.5px;line-height:1.7;color:var(--muted)}
"""
    shot(html, D / "C_版面组织.png", Y0, HH, 1, css)


def main():
    base = (D / "base.html").read_text(encoding="utf-8")
    comp_a(base)
    comp_b(base)
    comp_c(base)
    shot(base, D / "0_现状v1.5.png", Y0, HH, 1)
    for f in sorted(D.glob("*.png")):
        print(f.name, Image.open(f).size)


if __name__ == "__main__":
    main()
