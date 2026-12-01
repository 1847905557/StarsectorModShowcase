"""生成背景用的星云贴片：assets/nebula/neb_*.jpg（只依赖 Pillow）

来源：原版 graphics/backgrounds 与本 Mod 的 PLSP_background.jpg。每张取一块区域，
去色后重新映射到冷蓝色阶，边缘不规则地衰减到纯黑。
页面里用 mix-blend-mode: screen 叠加，黑色部分自然消失，只剩若有若无的雾气。

用法: python -I tools/make_nebula.py
这些贴片在全页各节通用，放置方式见 README「星云贴片」。
"""
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "nebula"
CORE = Path("D:/MyItems/Starsector/starsector-core/graphics/backgrounds")
MOD = Path("D:/MyItems/Starsector/mods/Polaris_Prime/graphics/backgrounds")

# (输出名, 源文件, 裁切框 (x0, y0, x1, y1), 旋转角, 增益)
PATCHES = [
    ("neb_a", MOD / "PLSP_background.jpg", (120, 520, 1500, 1520), 0, 1.0),     # 本 Mod 星云：主体亮带
    ("neb_b", MOD / "PLSP_background.jpg", (900, 0, 2048, 900), 0, 1.1),        # 本 Mod 星云：右上丝状
    ("neb_c", CORE / "background5.jpg", (0, 200, 1500, 1300), 0, 1.25),         # 原版蓝星云
    ("neb_d", CORE / "background1.jpg", (300, 0, 1800, 1300), 0, 1.0),          # 原版：放射状云团（转冷色）
    ("neb_e", CORE / "background3.jpg", (500, 300, 2048, 1500), 180, 1.0),      # 原版：弧形云带（转冷色）
    ("neb_f", CORE / "background6.jpg", (300, 200, 1900, 1700), 90, 0.9),       # 原版：卷曲云团（转冷色）
]

# 冷蓝色阶：亮度 0 → 1 映射到这些颜色
RAMP = [(0.00, (0, 0, 0)), (0.18, (6, 18, 34)), (0.42, (20, 58, 92)),
        (0.68, (54, 120, 160)), (0.88, (120, 190, 215)), (1.00, (200, 235, 245))]


def ramp_lut(ch: int) -> list[int]:
    lut = []
    for i in range(256):
        t = i / 255
        for (x0, c0), (x1, c1) in zip(RAMP, RAMP[1:]):
            if t <= x1:
                k = (t - x0) / (x1 - x0)
                lut.append(round(c0[ch] + (c1[ch] - c0[ch]) * k))
                break
    return lut


LUTS = [ramp_lut(c) for c in range(3)]


def soft_mask(w: int, h: int, seed: int) -> Image.Image:
    """椭圆衰减 × 大尺度噪声，边缘不规则地消失在黑里。"""
    g = Image.radial_gradient("L").resize((w, h), Image.BICUBIC)       # 中心 0 → 边缘 255
    g = ImageOps.invert(g).point(lambda v: round(255 * max(0, (v - 70) / 185) ** 1.4))
    rnd = random.Random(seed)
    nw, nh = w // 64 + 2, h // 64 + 2
    n = Image.new("L", (nw, nh))
    n.putdata([rnd.randint(0, 255) for _ in range(nw * nh)])
    n = n.resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(40))
    n = n.point(lambda v: min(255, round(255 * (0.55 + 0.9 * v / 255) / 1.45)))
    return ImageChops.multiply(g, n)


def make(name, src, box, rot, gain, seed) -> None:
    im = Image.open(src).convert("RGB").crop(box)
    if rot:
        im = im.rotate(rot, expand=True)
    im.thumbnail((1200, 1200), Image.LANCZOS)
    lum = im.convert("L", (0.30, 0.50, 0.20, 0))
    lum = ImageOps.autocontrast(lum, cutoff=(0, 0.5))
    lum = lum.point(lambda v: min(255, round(255 * (v / 255) ** 1.15 * gain)))
    rgb = Image.merge("RGB", [lum.point(LUTS[c]) for c in range(3)])
    m = soft_mask(im.width, im.height, seed)
    out = ImageChops.multiply(rgb, Image.merge("RGB", (m, m, m))).filter(ImageFilter.GaussianBlur(1.2))
    p = OUT / f"{name}.jpg"
    out.save(p, quality=82, optimize=True, progressive=True)
    print(f"{name}.jpg  {out.width}x{out.height}  {p.stat().st_size // 1024} KB")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for i, (name, src, box, rot, gain) in enumerate(PATCHES):
        make(name, src, box, rot, gain, seed=11 + i * 7)


if __name__ == "__main__" and False:
    main()


# ================================================================ 整页连续星云场
# 不再逐节摆放：生成一张与长图等宽、远长于页面的星云场，各节按自己在页面里的纵向位置取对应的一段。
# 星云沿一条蜿蜒的"河"分布：两条周期互不成比例的正弦叠加 + 抖动，时而偏左、时而偏右、时而斜穿内容；
# 另一条慢变化的密度曲线让某些段落几乎没有星云，某些段落较浓。相邻两节天然连续，没有接缝。
FIELD_H = 32000          # 页面像素；保存时缩到一半，页面里再放大 2 倍（星云本身是虚的，看不出差别）


def build_field(seed: int = 12) -> None:
    """三个纵深层，由远及近依次叠加：
    · 远（深空底雾）：不跟随"河"，在全宽上随机散布，极大、极暗、很虚，给画面一个更深的底；
    · 中：跟随"河"但偏离更远，亮度约为近层的 0.3 – 0.55，稍虚；
    · 近：即 v2.8 的亮度基线（"较亮"），约占河中云块的一半。
    同一段落里明暗、虚实不同的云彼此交叠，才有前后关系，不再像一条亮度均匀的带子。"""
    import math
    rnd = random.Random(seed)
    W = 1080
    canvas = Image.new("RGB", (W, FIELD_H))
    srcs = [Image.open(OUT / f"{n}.jpg").convert("RGB") for n, *_ in PATCHES]
    p1, p2, p3 = rnd.uniform(0, 6.3), rnd.uniform(0, 6.3), rnd.uniform(0, 6.3)

    def river_x(y):
        return (540 + 300 * math.sin(y / 1730 + p1) + 170 * math.sin(y / 610 + p2))

    def density(y):                     # 0 – 1，慢变化：决定这一段有没有云、浓不浓
        return min(1.0, max(0.12, 0.5 + 0.5 * math.sin(y / 2300 + p3) + 0.25 * math.sin(y / 870 + p1)))

    TIERS = {  # 名称: (亮度系数, 模糊半径, 尺寸系数, 偏离河道的标准差)
        "far": (0.0, 9, 1.0, 0),        # 远层单独生成，这里只占位
        "mid": (0.42, 4, 1.15, 300),
        "near": (1.0, 0, 1.0, 150),
    }
    items = []                          # (层, x, y, w, op)

    # 远层：与河无关，全宽随机，稀疏
    y = 0
    while y < FIELD_H:
        w = round(rnd.uniform(2200, 3400))
        items.append(("far", rnd.uniform(-200, W + 200), y, w, rnd.uniform(0.07, 0.15)))
        y += rnd.uniform(700, 1500)

    # 中、近层：沿河分布；近层约 50%，其余退为中层
    y = 900                             # 封面上半部已有 KV 星云，从它的下缘开始流出
    while y < FIELD_H:
        d = density(y)
        if rnd.random() < 0.45 + 0.55 * d:
            tier = "near" if rnd.random() < 0.5 else "mid"
            k, _, ws, spread = TIERS[tier]
            big = rnd.random() < 0.22
            w = round((rnd.uniform(1700, 2500) if big else rnd.uniform(600, 1400)) * ws)
            op = rnd.uniform(0.30, 0.55) * (0.5 + 0.6 * d) * (0.85 if big else 1.0)
            if tier == "mid":
                op *= rnd.uniform(0.3, 0.55) / 0.42 * k
            items.append((tier, river_x(y) + rnd.gauss(0, spread), y, w, op))
        y += rnd.uniform(150, 430)

    counts = {}
    for tier in ("far", "mid", "near"):           # 由远及近叠加
        blur = TIERS[tier][1]
        for _, x, y, w, op in (it for it in items if it[0] == tier):
            im = rnd.choice(srcs)
            if rnd.random() < 0.5:
                im = im.transpose(Image.FLIP_LEFT_RIGHT)
            im = im.rotate(rnd.uniform(0, 360), resample=Image.BICUBIC, expand=True)
            h = round(im.height * w / im.width)
            # 先在小尺寸上模糊再放大，省时间，效果等同于大半径模糊
            if blur:
                small = im.resize((max(1, w // 4), max(1, h // 4)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur / 2))
                im = small.resize((w, h), Image.BICUBIC)
            else:
                im = im.resize((w, h), Image.LANCZOS)
            im = im.point(lambda v, kk=op: round(v * kk))
            x0, y0 = round(x - w / 2), round(y - h / 2)
            box = (max(0, x0), max(0, y0), min(W, x0 + w), min(FIELD_H, y0 + h))
            if box[2] > box[0] and box[3] > box[1]:
                part = im.crop((box[0] - x0, box[1] - y0, box[2] - x0, box[3] - y0))
                canvas.paste(ImageChops.screen(canvas.crop(box), part), box[:2])
                counts[tier] = counts.get(tier, 0) + 1
    canvas = canvas.filter(ImageFilter.GaussianBlur(1.5)).resize((W // 2, FIELD_H // 2), Image.LANCZOS)
    p = OUT / "field.jpg"
    canvas.save(p, quality=80, optimize=True, progressive=True)
    print(f"field.jpg  {W // 2}x{FIELD_H // 2}（页面里显示为 {W}x{FIELD_H}）  远 {counts.get('far', 0)} / 中 {counts.get('mid', 0)} / 近 {counts.get('near', 0)} 块  {p.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
    build_field()
