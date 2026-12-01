"""素材后处理用的小工具（仅依赖 Pillow）。"""
from PIL import Image, ImageChops, ImageDraw, ImageFilter

CYAN = (89, 171, 171)        # 旗帜青
CYAN_HI = (150, 235, 230)    # brightUIColor 一带，略提亮
BLOOD = (127, 0, 0)          # 旗帜暗红


def rgba(path) -> Image.Image:
    return Image.open(path).convert("RGBA")


def up(im: Image.Image, k: int) -> Image.Image:
    """像素图整数倍放大，保持锐利。"""
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


def pad(im: Image.Image, p: int) -> Image.Image:
    out = Image.new("RGBA", (im.width + 2 * p, im.height + 2 * p), (0, 0, 0, 0))
    out.paste(im, (p, p))
    return out


def cyan_mask(im: Image.Image, thresh: int = 30) -> Image.Image:
    """取出舰体上的青色线路：(G+B)/2 - R 足够大的像素。返回 L 通道。"""
    r, g, b, a = im.split()
    gb = ImageChops.add(g, b, scale=2.0)
    d = ImageChops.subtract(gb, r)
    d = d.point(lambda v: 0 if v < thresh else min(255, (v - thresh) * 4))
    return ImageChops.multiply(d, a)


def solid(size, color, mask: Image.Image) -> Image.Image:
    layer = Image.new("RGBA", size, color + (0,))
    layer.putalpha(mask)
    return layer


def scale_alpha(mask: Image.Image, k: float) -> Image.Image:
    return mask.point(lambda v: min(255, int(v * k)))


def glow_sprite(im: Image.Image, k: int = 2, padding: int = 48,
                rim=BLOOD, rim_strength=0.55, line_strength=1.0) -> Image.Image:
    """放大并烘焙辉光：背后一圈暗红轮廓光，青色线路向外溢光。"""
    big = pad(up(im, k), padding)
    size = big.size
    alpha = big.getchannel("A")
    cm = cyan_mask(big)

    out = Image.new("RGBA", size, (0, 0, 0, 0))
    # 暗红背光：轮廓整体外扩并模糊
    if rim_strength:
        halo = alpha.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(14 * k / 2))
        out.alpha_composite(solid(size, rim, scale_alpha(halo, rim_strength)))
    # 青色宽辉光（在舰体之下）
    wide = cm.filter(ImageFilter.GaussianBlur(10 * k / 2))
    out.alpha_composite(solid(size, CYAN, scale_alpha(wide, 1.6 * line_strength)))
    out.alpha_composite(big)
    # 线路本身再提亮一层（在舰体之上），让青线像在发光
    tight = cm.filter(ImageFilter.GaussianBlur(1.6 * k / 2))
    out.alpha_composite(solid(size, CYAN_HI, scale_alpha(tight, 0.75 * line_strength)))
    return out


def screen_layer(base_rgb: Image.Image, color, mask: Image.Image, strength: float = 1.0) -> Image.Image:
    """把 color × mask 以「滤色」叠到 RGB 底图上（相当于加光）。"""
    m = scale_alpha(mask, strength) if strength != 1.0 else mask
    layer = Image.composite(Image.new("RGB", base_rgb.size, color),
                            Image.new("RGB", base_rgb.size, (0, 0, 0)), m)
    return ImageChops.screen(base_rgb, layer)


def gradient_map(gray: Image.Image, stops) -> Image.Image:
    """灰度 → 多段渐变色。stops: [(0..255, (r,g,b)), ...]"""
    lut = [[], [], []]
    for v in range(256):
        for i in range(len(stops) - 1):
            a, ca = stops[i]
            b, cb = stops[i + 1]
            if a <= v <= b:
                t = (v - a) / max(1, b - a)
                for c in range(3):
                    lut[c].append(int(ca[c] + (cb[c] - ca[c]) * t))
                break
    chans = [gray.point(lut[c]) for c in range(3)]
    return Image.merge("RGB", chans)


def vignette(size, inner=0.45, power=1.0) -> Image.Image:
    """中心为 255、边缘为 0 的椭圆渐隐蒙版。"""
    w, h = size
    small = Image.new("L", (256, 256), 0)
    d = ImageDraw.Draw(small)
    for i in range(128, 0, -1):
        t = i / 128
        v = 255 if t < inner else int(255 * max(0, 1 - (t - inner) / (1 - inner)) ** power)
        d.ellipse((128 - i, 128 - i, 128 + i, 128 + i), fill=v)
    return small.resize(size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(max(w, h) / 60))


def grain(im: Image.Image, amount: int = 10, seed_sigma: int = 48) -> Image.Image:
    """胶片颗粒：以 128 为中线的噪声，正负两部分分别加减。"""
    n = Image.effect_noise(im.size, seed_sigma)
    pos = n.point(lambda v: max(0, v - 128) * amount // 64)
    neg = n.point(lambda v: max(0, 128 - v) * amount // 64)
    pos3 = Image.merge("RGB", (pos, pos, pos))
    neg3 = Image.merge("RGB", (neg, neg, neg))
    return ImageChops.subtract(ImageChops.add(im, pos3), neg3)


def silhouette(im: Image.Image, k: int = 2, padding: int = 40) -> Image.Image:
    """剪影：近黑的体块 + 暗红外沿微光 + 内沿一道冷青细光，自上而下平滑隐去（头部 100% → 尾部 0%）。
    体块与页面底色几乎同色，只靠轮廓光显形。"""
    big = pad(up(im, k), padding)
    a = big.getchannel("A")
    size = big.size
    out = Image.new("RGBA", size, (0, 0, 0, 0))
    halo = a.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(11))
    out.alpha_composite(solid(size, (150, 36, 30), scale_alpha(halo, 0.55)))
    out.alpha_composite(solid(size, (9, 4, 6), a))
    edge = ImageChops.subtract(a, a.filter(ImageFilter.MinFilter(5))).filter(ImageFilter.GaussianBlur(1.2))
    out.alpha_composite(solid(size, (115, 205, 200), scale_alpha(edge, 0.6)))
    fade = ImageChops.invert(Image.linear_gradient("L").resize(size)).point(lambda v: int(255 * (v / 255) ** 1.4))
    out.putalpha(ImageChops.multiply(out.getchannel("A"), fade))
    return out
