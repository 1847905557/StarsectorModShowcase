"""生成晶格护盾示意图 assets/lattice/crusader.png。

依据（均来自 Mod 的着色器与脚本）：
· 晶格是一张 365×365 的六边形蜂巢灰度图（tem_all_lattice.png），格子填充亮、格线暗；
  着色器按舰体轮廓裁剪（hullAlpha），并以较短边为基准居中取样（latticeAspect / quadAspect）。
· 平时晶格不可见，受击点附近按距离衰减地被点亮；色调为 (100, 200, 255)，幅能过高转红。
· 舰体外沿另有一圈由 tem_<hull>_shield_01.png 绘制的护盾轮廓光。
这里把「受击点」简化为舰首，亮度沿舰首→舰尾由 100% 平滑衰减到 0%，呈半隐半现。

用法: python -I tools/make_lattice.py [Mod 目录]
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
MOD = Path(sys.argv[1] if len(sys.argv) > 1 else "D:/MyItems/Starsector/mods/Templars")
G = MOD / "graphics/templars"
K, PAD = 3, 70
TINT = (100 / 255, 200 / 255, 255 / 255)


def smooth(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def main(hull: str = "crusader") -> None:
    ship = Image.open(G / "ships" / f"tem_{hull}.png").convert("RGBA")
    w, h = ship.size
    big = ship.resize((w * K, h * K), Image.NEAREST)
    SX, SY = w * K + 2 * PAD, h * K + 2 * PAD
    canvas = Image.new("RGBA", (SX, SY), (0, 0, 0, 0))
    canvas.paste(big, (PAD, PAD))

    # 蜂巢：与着色器一致，宽高比小于 1 时在横向取中间一段
    lat = Image.open(G / "lattice/tem_all_lattice.png").convert("L")
    aspect = w / h
    if aspect < 1:
        cw = round(lat.width * aspect)
        lat = lat.crop(((lat.width - cw) // 2, 0, (lat.width - cw) // 2 + cw, lat.height))
    else:
        ch = round(lat.height / aspect)
        lat = lat.crop((0, (lat.height - ch) // 2, lat.width, (lat.height - ch) // 2 + ch))
    lat = lat.resize((w * K, h * K), Image.BILINEAR)
    lat_full = Image.new("L", (SX, SY), 0)
    lat_full.paste(lat, (PAD, PAD))

    # 外沿轮廓光 + 外溢光晕
    ol = Image.open(G / "lattice" / f"tem_{hull}_shield_01.png").convert("RGBA").getchannel("A")
    ol = ol.resize((w * K, h * K), Image.BILINEAR)
    ol_full = Image.new("L", (SX, SY), 0)
    ol_full.paste(ol, (PAD, PAD))
    halo = ol_full.filter(ImageFilter.GaussianBlur(14))

    px_ship, px_lat = list(canvas.getdata()), list(lat_full.getdata())
    px_ol, px_halo = list(ol_full.getdata()), list(halo.getdata())

    def render(grfn, cellk, edgek, tint):
        out = []
        for i in range(SX * SY):
            y = i // SX
            gr = grfn((y - PAD) / (h * K))
            r, g, b, a = px_ship[i]
            an = a / 255
            base = (r / 255 * an, g / 255 * an, b / 255 * an)
            cell = max(0.0, (px_lat[i] / 255 - 0.22) / 0.78) * an      # 格子亮、格线暗，限制在舰体内
            edge = px_ol[i] / 255 * 0.95 + px_halo[i] / 255 * 0.55
            k = gr * (cell * cellk + edge * edgek)
            add = (tint[0] * k, tint[1] * k, tint[2] * k)
            aout = max(an, min(1.0, max(add)))
            if aout <= 0.002:
                out.append((0, 0, 0, 0))
                continue
            col = [(1 - (1 - base[c]) * (1 - min(1.0, add[c]))) / aout for c in range(3)]   # 滤色叠加，保留舰体细节
            out.append((min(255, int(col[0] * 255)), min(255, int(col[1] * 255)),
                        min(255, int(col[2] * 255)), int(aout * 255)))
        im = Image.new("RGBA", (SX, SY))
        im.putdata(out)
        return im

    def save(im, name):
        dst = ROOT / "assets/lattice" / f"{hull}{name}.png"
        dst.parent.mkdir(parents=True, exist_ok=True)
        im.save(dst, optimize=True)
        print(dst, im.size)

    # 常态：受击处（舰首）100% → 舰尾 0%
    save(render(lambda t: 1.0 - smooth(t), 0.75, 0.9, TINT), "")

    # 亚瑟之盾爆发：舰体整体被点亮，两侧各一段环形冲击弧（只画局部，两端渐隐）
    burst_ship = render(lambda t: 1.0, 0.35, 1.25, (50 / 255, 255 / 255, 255 / 255))
    cx, cy = SX / 2, SY / 2
    core, wide, outer = (Image.new("L", (SX, SY), 0) for _ in range(3))
    dc, dw, do = ImageDraw.Draw(core), ImageDraw.Draw(wide), ImageDraw.Draw(outer)
    R = 318
    for side in (180, 0):
        for step in range(-62, 62):
            fade = max(0.0, math.cos(step / 62 * math.pi / 2)) ** 1.4
            v = int(255 * fade)
            a0, a1 = side + step, side + step + 1.4
            dc.arc((cx - R, cy - R, cx + R, cy + R), a0, a1, fill=v, width=9)
            dw.arc((cx - R, cy - R, cx + R, cy + R), a0, a1, fill=v, width=26)
            do.arc((cx - R - 22, cy - R - 22, cx + R + 22, cy + R + 22), a0, a1, fill=int(v * 0.75), width=3)
    glow = wide.filter(ImageFilter.GaussianBlur(16))
    arcs = Image.new("RGBA", (SX, SY), (0, 0, 0, 0))
    arcs.alpha_composite(solid_layer((192, 50, 42), outer.filter(ImageFilter.GaussianBlur(1.2))))
    arcs.alpha_composite(solid_layer((60, 200, 200), glow.point(lambda v: int(v * 0.55))))
    arcs.alpha_composite(solid_layer((200, 250, 245), core.filter(ImageFilter.GaussianBlur(1.4))))
    arcs.alpha_composite(burst_ship)
    save(arcs, "_burst")

    # 冲击之后：晶格熄灭，只剩一圈暗红余波
    save(render(lambda t: 1.0, 0.0, 0.5, (255 / 255, 100 / 255, 100 / 255)), "_after")


def solid_layer(color, mask):
    layer = Image.new("RGBA", mask.size, color + (0,))
    layer.putalpha(mask)
    return layer


if __name__ == "__main__":
    main()
