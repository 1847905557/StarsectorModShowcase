"""生成封面主视觉 assets/cover/hero.jpg（2× 像素，对应页面 1080×1500）。

构成：Antioch 星云（重映射为血色）→ 自上而下的光束 → 尖拱发丝线 → 交织环十字（青光）→ 颗粒。
用法: python -I tools/make_cover.py
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import imgfx  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
W, H = 2160, 3000
CX, CY = 1080, 1240           # 十字交点


def nebula() -> Image.Image:
    src = Image.open(ROOT / "assets/bg/antioch_src.jpg").convert("L")
    src = src.resize((2300, 2300), Image.LANCZOS)
    mapped = imgfx.gradient_map(src, [
        (0, (6, 2, 3)), (30, (34, 5, 7)), (90, (110, 14, 14)),
        (170, (178, 44, 36)), (255, (236, 150, 120))])
    canvas = Image.new("RGB", (W, H), (5, 2, 3))
    mask = imgfx.vignette(mapped.size, inner=0.42, power=1.3)
    canvas.paste(mapped, (CX - 1150, CY - 1150), mask)
    return canvas


def rays() -> Image.Image:
    """高窗投光：从画面上方一点向下发散的若干楔形，强模糊。"""
    m = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(m)
    ox, oy = CX, -900
    spec = [(-11, 2.2, 70), (-6, 1.2, 55), (-2, 3.0, 90), (3, 1.6, 60), (7, 2.6, 75), (12, 1.0, 40)]
    for ang, wdeg, a in spec:
        a0, a1 = math.radians(90 + ang - wdeg / 2), math.radians(90 + ang + wdeg / 2)
        L = 4600
        d.polygon([(ox, oy), (ox + L * math.cos(a0), oy + L * math.sin(a0)),
                   (ox + L * math.cos(a1), oy + L * math.sin(a1))], fill=a)
    m = m.filter(ImageFilter.GaussianBlur(26))
    fade = Image.linear_gradient("L").resize((W, H))            # 上黑下白
    fade = ImageChops.invert(fade).point(lambda v: int(v * 0.85))
    return ImageChops.multiply(m, fade)


def arches() -> Image.Image:
    """三重等边尖拱，只有发丝线；越往下越淡。"""
    m = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(m)
    spring = 1000                    # 起拱线
    for span, a, wid in [(1380, 120, 2), (1560, 70, 2), (1740, 40, 2)]:
        xl, xr = CX - span / 2, CX + span / 2
        r = span
        # 左弧：圆心在右起拱点；右弧：圆心在左起拱点。弧从起拱线到尖顶（60°）
        d.arc((xr - r, spring - r, xr + r, spring + r), 180, 240, fill=a, width=wid)
        d.arc((xl - r, spring - r, xl + r, spring + r), 300, 360, fill=a, width=wid)
        d.line((xl, spring, xl, H), fill=a, width=wid)
        d.line((xr, spring, xr, H), fill=a, width=wid)
    fade = ImageChops.invert(Image.linear_gradient("L").resize((W, H)))
    fade = fade.point(lambda v: min(255, int(v * 1.6)))
    return ImageChops.multiply(m, fade)


def crest_cross(u: float) -> Image.Image:
    """直接取旗帜 crest_knights_templar.png 的青色十字，高质量放大（1 格 = u px）。
    旗帜底色 (127,0,0)、十字 (89,171,171)，G 通道恰好是 0 → 171，可直接当透明度；
    放大后用 S 形曲线收紧边缘，保留臂端缺口、侧缘细齿和内角倒角等原始形状。"""
    src = Image.open(ROOT / "assets/faction/crest.png").convert("RGB").getchannel("G")
    k = round(u * 256)
    big = src.resize((k, k), Image.LANCZOS)
    big = big.point(lambda v: max(0, min(255, int((v / 171 - 0.5) * 3.2 * 255 + 127.5))))
    m = Image.new("L", (W, H), 0)
    m.paste(big, (round(CX - k * 128.5 / 256), round(CY - k * 128.5 / 256)))
    return m


U = 7.4                                       # 旗帜 1 格 = 7.4 px，十字总跨度 ≈ 1270 px
EDGE = 13.5                                   # 臂外沿到中线的距离（格）
ARM = 86                                      # 臂端到中心的距离（格）


def crest_pattern(cross: Image.Image) -> Image.Image:
    """旗帜 knights_templar.png（410×256）里围着十字的粗折线框：
    · 旗帜里十字与 crest 同比例（臂端距中心 88 格），中心在 (205, 128)；
    · 先把十字本体（及一圈余量）从纹样里抹掉，只留折线框与斜线；
    · 按旗帜 1 格 = U px 放回十字外围，再按到中心的距离渐隐：
      紧邻十字处最亮，向外平滑衰减到 0，边角的大块实心三角也一并淡出。"""
    ban = Image.open(ROOT / "assets/faction/banner.png").convert("RGB").getchannel("G")
    ban = ban.point(lambda v: 255 if v > 85 else 0)
    # 抹掉十字：crest 的十字蒙版放到旗帜中心 (205,128)，膨胀 5 格作余量
    c = Image.open(ROOT / "assets/faction/crest.png").convert("RGB").getchannel("G").point(lambda v: 255 if v > 85 else 0)
    cm = Image.new("L", ban.size, 0)
    cm.paste(c, (205 - 128, 0))
    cm = cm.filter(ImageFilter.MaxFilter(11))
    ban = ImageChops.subtract(ban, cm)
    k = round(U * 8)
    big = ban.resize((ban.width * k // 8, ban.height * k // 8), Image.NEAREST).filter(ImageFilter.GaussianBlur(1.0))
    m = Image.new("L", (W, H), 0)
    m.paste(big, (round(CX - 205 * U), round(CY - 128 * U)))
    # 径向渐隐：椭圆距离，水平方向衰减放缓（纹样主要在左右两侧）
    fade = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(fade)
    r0, r1 = 620, 1260
    steps = 90
    for i in range(steps, -1, -1):
        t = i / steps
        r = r0 + (r1 - r0) * t
        v = int(255 * (1 - t) ** 1.6)
        d.ellipse((CX - r * 1.0, CY - r * 0.82, CX + r * 1.0, CY + r * 0.82), fill=v)
    return ImageChops.multiply(m, fade)


GLOWS = [(140, (40, 110, 110), 0.9), (48, (70, 170, 170), 0.9), (14, (120, 220, 215), 0.9)]


def save_layers(arch: Image.Image, cross: Image.Image, pat: Image.Image, fade: Image.Image) -> None:
    """演示站的开场分层（web/scripts/prepare_templars.py 复制）。页面里按 base → arches → glow → cross → pattern 叠回去：
    · base：星云 + 光束 + 颗粒（不透明底）；arches / glow / pattern：黑底，用 screen 叠加
    · cross：十字本体，带透明度的 PNG，正常覆盖（与成品里 Image.composite 的覆盖方式相同）
    与 hero.jpg 的差别只剩颗粒：成品的颗粒加在最后、铺满全图，这里只在 base 上，且噪声不是同一次生成"""
    out = ROOT / "assets/cover/layers"
    out.mkdir(parents=True, exist_ok=True)
    black = Image.new("RGB", (W, H), (0, 0, 0))
    dark = lambda im: im   # 底部压暗不烘进各层：成品里压暗是最后一步，页面在最上面盖一层 shade（见 cross.json），顺序相同
    base = imgfx.screen_layer(nebula(), (120, 190, 190), rays(), 0.55)
    base = imgfx.grain(base, 9)
    glow = black
    for radius, color, k in GLOWS:
        glow = imgfx.screen_layer(glow, color, cross.filter(ImageFilter.GaussianBlur(radius)), k)
    layers = {
        "base": base,
        "arches": dark(imgfx.screen_layer(black, (110, 200, 200), arch, 1.0)),
        "glow": dark(glow),
        "pattern": dark(imgfx.screen_layer(imgfx.screen_layer(black, (40, 100, 100), pat.filter(ImageFilter.GaussianBlur(10)), 0.28),
                                           (70, 150, 150), pat, 0.2)),
    }
    for name, im in layers.items():
        im.save(out / f"{name}.jpg", quality=88, optimize=True)
    # 十字：颜色为核心色，透明度 = 覆盖量（与成品的 Image.composite 相同）；压暗由顶层 shade 统一完成
    alpha = cross.point(lambda v: int(v * 0.92))
    # shade：颜色 (6,2,3)，透明度沿纵向线性，从 y0 处的 0 升到底边的 a1（成品 fade 的取值）
    col = [fade.getpixel((0, y)) for y in range(H)]
    y0 = next(y for y, v in enumerate(col) if v > 0) - 1
    shade = {"color": [6, 2, 3], "y0": round(y0 / H, 5), "a1": round(col[-1] / 255, 4)}
    rgba = Image.new("RGB", (W, H), (205, 250, 245)).convert("RGBA")
    rgba.putalpha(alpha)
    box = alpha.getbbox()
    rgba.crop(box).save(out / "cross.png", optimize=True)
    import json
    (out / "cross.json").write_text(json.dumps({"w": W, "h": H, "box": list(box), "shade": shade}) + "\n", encoding="utf-8")
    old = out / "cross.jpg"
    if old.exists():
        old.unlink()
    print(out, "已输出", len(layers) + 1, "层，十字裁切到", box)


def main() -> None:
    img = nebula()
    img = imgfx.screen_layer(img, (120, 190, 190), rays(), 0.55)
    arch = arches()
    img = imgfx.screen_layer(img, (110, 200, 200), arch, 1.0)

    cross = crest_cross(U)
    for radius, color, k in GLOWS:
        img = imgfx.screen_layer(img, color, cross.filter(ImageFilter.GaussianBlur(radius)), k)
    core = Image.new("RGB", (W, H), (205, 250, 245))
    img = Image.composite(core, img, cross.point(lambda v: int(v * 0.92)))

    # 外扩纹样：压低强度，只在近处有一点辉光
    pat = crest_pattern(cross)
    img = imgfx.screen_layer(img, (40, 100, 100), pat.filter(ImageFilter.GaussianBlur(10)), 0.28)
    img = imgfx.screen_layer(img, (70, 150, 150), pat, 0.2)

    # 底部压暗，给标题留位
    fade = Image.linear_gradient("L").resize((W, H)).point(lambda v: max(0, v - 150) * 2)
    img = Image.composite(Image.new("RGB", (W, H), (6, 2, 3)), img, fade)
    img = imgfx.grain(img, 9)
    if "--layers" in sys.argv:
        save_layers(arch, cross, pat, fade)
    out = ROOT / "assets/cover/hero.jpg"
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, quality=88, optimize=True)
    img.resize((W // 4, H // 4), Image.LANCZOS).save(
        Path.home() / "AppData/Local/Temp/tem/cover_prev.jpg", quality=85)
    print(out, out.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
