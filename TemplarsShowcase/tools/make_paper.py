"""生成背景噪点纹理 assets/paper/grain.png —— “截获信号”的扫描干扰。

噪点是表现的一环：整页读起来像一份被截获、正在解码的通报。
· 发丝级：每一道干扰纹只有 1 个物理像素高。纹理按 2× 分辨率生成（1024×2048），
  页面里以 512×1024 显示，所以在 2× 导出时依然是最细的一根线，不会变粗、不会出现方块；
· 稀疏且长：大部分区域只有零星几道长短不一的细纹（40–300 CSS px），两端渐隐，中段有轻微闪烁；
· 成簇出现：纵向上随机分布几段“干扰带”，带内纹路明显更密，像信号短暂失锁；
· 偶有色散：极少数干扰纹带一条错开 1px 的暗红副纹（骑士团的青与星域的红），不做大面积染色；
· 无缝平铺：横向越界的纹路从另一侧接回；纵向上干扰带不跨越瓦片边界。
用法: python -I tools/make_paper.py
"""
import math
import random
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
W, H = 1024, 2048                  # 物理像素；页面显示为 512×1024 CSS px
TEAL = (186, 236, 230)
RED = (214, 92, 76)


def main() -> None:
    rnd = random.Random(20261105)
    a_teal = [[0.0] * W for _ in range(H)]
    a_red = [[0.0] * W for _ in range(H)]

    def streak(y, x0, length, peak, buf):
        ph1, ph2 = rnd.uniform(0, 6.28), rnd.uniform(0, 6.28)
        f1, f2 = rnd.uniform(.02, .06), rnd.uniform(.11, .23)
        row = buf[y]
        for i in range(length):
            t = i / max(1, length - 1)
            taper = math.sin(math.pi * t) ** 1.6
            flick = .72 + .18 * math.sin(f1 * i + ph1) + .10 * math.sin(f2 * i + ph2)
            v = peak * taper * flick
            x = (x0 + i) % W
            if v > row[x]:
                row[x] = v

    def one(y, short=False, dense=False):
        length = rnd.randint(60, 260) if short else int(rnd.triangular(80, 600, 180))
        peak = rnd.triangular(.05, .20, .08) * (1.2 if dense else 1.0)
        x0 = rnd.randrange(W)
        streak(y, x0, length, peak, a_teal)
        if rnd.random() < .08:                                    # 偶发色散：错开 1px 的暗红副纹
            streak(min(H - 1, y + 2), x0 + rnd.randint(-6, 6), length, peak * .8, a_red)

    # 稀疏底层：整块瓦片上零星分布
    for _ in range(90):
        one(rnd.randrange(H))

    # 干扰带：4 段，每段 30–90 物理像素高，带内纹路密集、偏短
    bands = sorted(rnd.sample(range(120, H - 220, 40), 4))
    for by in bands:
        bh = rnd.randint(30, 90)
        for _ in range(rnd.randint(10, 18)):
            one(by + rnd.randrange(bh), short=True, dense=True)
        streak(by + bh // 2, rnd.randrange(W), W, .05, a_teal)    # 带心一道极淡的整行失锁线

    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = out.load()
    for y in range(H):
        rt, rr = a_teal[y], a_red[y]
        for x in range(W):
            t, r = rt[x], rr[x]
            if t <= .004 and r <= .004:
                continue
            if r > t:
                px[x, y] = RED + (int(min(1, r) * 255),)
            else:
                px[x, y] = TEAL + (int(min(1, t) * 255),)
    dst = ROOT / "assets/paper/grain.png"
    dst.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst, optimize=True)
    print(dst, out.size, dst.stat().st_size // 1024, "KB", "bands at", bands)


if __name__ == "__main__":
    main()
