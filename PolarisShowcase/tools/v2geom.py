"""v2「星界线艺」用到的几何生成函数。全部确定性（固定随机种子），输出 SVG 片段字符串。"""
import math
import random

TAU = math.tau
INK_LINE = "#cfeaf3"   # 线条主色：带一点青的白
CYAN = "#8fdcef"


def f(v: float) -> str:
    return f"{v:.1f}"


def poly(pts, close=False) -> str:
    d = "M" + " L".join(f"{f(x)} {f(y)}" for x, y in pts)
    return d + (" Z" if close else "")


# ---------------------------------------------------------------- 背景星场
def starfield(w: int, h: int, seed: int, n: int = 260, bright: int = 6) -> str:
    rnd = random.Random(seed)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
           '<defs><radialGradient id="g"><stop offset="0" stop-color="#e8f8fc" stop-opacity=".9"/>'
           '<stop offset=".25" stop-color="#8fdcef" stop-opacity=".25"/>'
           '<stop offset="1" stop-color="#8fdcef" stop-opacity="0"/></radialGradient></defs>']
    for _ in range(n):
        r = rnd.choice((.35, .45, .55, .7, .9)) if rnd.random() < .93 else 1.15
        o = rnd.uniform(.12, .55) if r < .8 else rnd.uniform(.45, .85)
        c = "#ffffff" if rnd.random() < .7 else CYAN
        out.append(f'<circle cx="{f(rnd.uniform(0, w))}" cy="{f(rnd.uniform(0, h))}" r="{r}" fill="{c}" fill-opacity="{o:.2f}"/>')
    for _ in range(bright):
        x, y, s = rnd.uniform(0, w), rnd.uniform(0, h), rnd.uniform(7, 13)
        out.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(s)}" fill="url(#g)"/>'
                   f'<circle cx="{f(x)}" cy="{f(y)}" r="1.1" fill="#ffffff"/>')
    out.append("</svg>")
    return "".join(out)


# ---------------------------------------------------------------- 长曝光星轨
def star_trails(cx, cy, seed, n=170, rmin=40, rmax=1500) -> str:
    rnd = random.Random(seed)
    out = []
    for _ in range(n):
        r = rmin + (rmax - rmin) * rnd.random() ** 1.3
        a0 = rnd.uniform(0, TAU)
        da = math.radians(rnd.uniform(6, 34))
        x0, y0 = cx + r * math.cos(a0), cy + r * math.sin(a0)
        x1, y1 = cx + r * math.cos(a0 + da), cy + r * math.sin(a0 + da)
        o = rnd.uniform(.04, .22) * (1.25 if r < 500 else 1)
        w = rnd.choice((.5, .6, .8, 1.0))
        out.append(f'<path d="M{f(x0)} {f(y0)} A{f(r)} {f(r)} 0 0 1 {f(x1)} {f(y1)}" '
                   f'stroke="{INK_LINE}" stroke-opacity="{o:.2f}" stroke-width="{w}" fill="none" stroke-linecap="round"/>')
    return "".join(out)


# ---------------------------------------------------------------- 天球仪（正交投影的倾斜大圆）
def _rot_x(p, a):
    x, y, z = p
    return (x, y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a))


def _rot_z(p, a):
    x, y, z = p
    return (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), z)


def ring3d(cx, cy, R, tilt_x, spin_z, view, lat=0.0, steps=360):
    """一个纬度为 lat 的圆：先绕 x 轴倾斜 tilt_x，再绕 z 轴转 spin_z，最后整体俯视 view。
    返回 (前半段路径列表, 后半段路径列表)。"""
    front, back, cur, cur_front = [], [], [], None
    rr, zz = R * math.cos(lat), R * math.sin(lat)
    for i in range(steps + 1):
        t = TAU * i / steps
        p = (rr * math.cos(t), rr * math.sin(t), zz)
        p = _rot_z(_rot_x(p, tilt_x), spin_z)
        p = _rot_x(p, view)
        is_front = p[2] >= 0
        pt = (cx + p[0], cy - p[1])
        if cur_front is None or is_front == cur_front:
            cur.append(pt)
        else:
            (front if cur_front else back).append(cur)
            cur = [cur[-1], pt]
        cur_front = is_front
    (front if cur_front else back).append(cur)
    return front, back


def armillary(cx, cy, R) -> str:
    view = math.radians(-68)          # 自上方斜视
    rings = [  # (tilt_x, spin_z, lat, 前段不透明度)
        (0, 0, 0, .55),                                   # 天赤道
        (math.radians(23.44), math.radians(20), 0, .42),  # 黄道
        (math.radians(90), 0, 0, .34),                    # 子午圈
        (math.radians(90), math.radians(62), 0, .22),
        (0, 0, math.radians(66.56), .26),                 # 极圈
        (0, 0, math.radians(-40), .14),
    ]
    out = []
    for tx, sz, lat, op in rings:
        fr, bk = ring3d(cx, cy, R, tx, sz, view, lat)
        for seg in bk:
            out.append(f'<path d="{poly(seg)}" stroke="{INK_LINE}" stroke-opacity="{op * .28:.2f}" stroke-width=".7" fill="none"/>')
        for seg in fr:
            out.append(f'<path d="{poly(seg)}" stroke="{INK_LINE}" stroke-opacity="{op:.2f}" stroke-width=".9" fill="none"/>')
    # 极轴：投影后的北天极方向
    _, py, pz = _rot_x((0, 0, R + 70), view)
    _, qy, _ = _rot_x((0, 0, -(R + 40)), view)
    out.append(f'<path d="M{f(cx)} {f(cy - py)} L{f(cx)} {f(cy - qy)}" stroke="{INK_LINE}" stroke-opacity=".3" stroke-width=".7"/>')
    out.append(f'<circle cx="{f(cx)}" cy="{f(cy - py)}" r="2.2" fill="#ffffff"/>')
    # 外框：两道正圆与刻度
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{R}" stroke="{INK_LINE}" stroke-opacity=".32" stroke-width=".8" fill="none"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{R + 16}" stroke="{INK_LINE}" stroke-opacity=".14" stroke-width=".7" fill="none"/>')
    for d in range(0, 360, 2):
        a = math.radians(d)
        L = 9 if d % 30 == 0 else (5 if d % 10 == 0 else 2.5)
        r0, r1 = R + 16 - L, R + 16
        out.append(f'<path d="M{f(cx + r0 * math.cos(a))} {f(cy + r0 * math.sin(a))} L{f(cx + r1 * math.cos(a))} {f(cy + r1 * math.sin(a))}" '
                   f'stroke="{INK_LINE}" stroke-opacity="{.4 if d % 30 == 0 else .2}" stroke-width=".7"/>')
    return "".join(out)


# ---------------------------------------------------------------- 玫瑰饰纹（外旋轮线 epitrochoid）
def guilloche(cx, cy, R=150, r=150 / 13, d=26, turns=1, steps=4000, op=.16) -> str:
    pts = []
    for i in range(steps + 1):
        t = TAU * turns * i / steps
        x = (R + r) * math.cos(t) - d * math.cos((R + r) / r * t)
        y = (R + r) * math.sin(t) - d * math.sin((R + r) / r * t)
        pts.append((cx + x, cy + y))
    return f'<path d="{poly(pts)}" stroke="{INK_LINE}" stroke-opacity="{op}" stroke-width=".6" fill="none"/>'


# ---------------------------------------------------------------- 倾斜椭圆轨道，带一颗运行中的天体
def orbit(cx, cy, a, b, rot_deg, body_t=None, op=.28, dash=None) -> str:
    rot = math.radians(rot_deg)
    pts = []
    for i in range(721):
        t = TAU * i / 720
        x, y = a * math.cos(t), b * math.sin(t)
        pts.append((cx + x * math.cos(rot) - y * math.sin(rot), cy + x * math.sin(rot) + y * math.cos(rot)))
    da = f' stroke-dasharray="{dash}"' if dash else ""
    s = f'<path d="{poly(pts)}" stroke="{INK_LINE}" stroke-opacity="{op}" stroke-width=".8" fill="none"{da}/>'
    if body_t is not None:
        t = math.radians(body_t)
        x, y = a * math.cos(t), b * math.sin(t)
        bx, by = cx + x * math.cos(rot) - y * math.sin(rot), cy + x * math.sin(rot) + y * math.cos(rot)
        s += (f'<circle cx="{f(bx)}" cy="{f(by)}" r="9" fill="url(#bodyglow)"/>'
              f'<circle cx="{f(bx)}" cy="{f(by)}" r="2.4" fill="#ffffff"/>')
    return s


# ---------------------------------------------------------------- 正八胞体（超立方体）投影
def tesseract(cx, cy, scale, a_xw=.30, a_yz=.0, a_zw=.18, view=.42, persp=2.4) -> str:
    import itertools
    verts = list(itertools.product((-1, 1), repeat=4))
    edges = [(i, j) for i in range(16) for j in range(i + 1, 16)
             if sum(a != b for a, b in zip(verts[i], verts[j])) == 1]

    def rot(p, i, j, a):
        p = list(p)
        p[i], p[j] = p[i] * math.cos(a) - p[j] * math.sin(a), p[i] * math.sin(a) + p[j] * math.cos(a)
        return p

    proj = []
    for v in verts:
        p = rot(rot(rot(v, 0, 3, a_xw), 1, 2, a_yz), 2, 3, a_zw)
        k = persp / (persp - p[3])                       # 四维 → 三维
        x, y, z = p[0] * k, p[1] * k, p[2] * k
        x, z = x * math.cos(.62) + z * math.sin(.62), -x * math.sin(.62) + z * math.cos(.62)
        y, z = y * math.cos(view) - z * math.sin(view), y * math.sin(view) + z * math.cos(view)
        proj.append((cx + x * scale, cy - y * scale, z, p[3]))
    zs = [p[2] for p in proj]
    lo, hi = min(zs), max(zs)
    out = []
    for i, j in sorted(edges, key=lambda e: proj[e[0]][2] + proj[e[1]][2]):
        a, b = proj[i], proj[j]
        depth = ((a[2] + b[2]) / 2 - lo) / (hi - lo)       # 0 远 → 1 近
        inner = (a[3] + b[3]) / 2 < 0                       # 内胞
        op = (.16 + .62 * depth) * (.7 if inner else 1)
        out.append(f'<path d="M{f(a[0])} {f(a[1])} L{f(b[0])} {f(b[1])}" stroke="{INK_LINE}" '
                   f'stroke-opacity="{op:.2f}" stroke-width="{.6 + .5 * depth:.2f}" stroke-linecap="round"/>')
    for x, y, z, _ in proj:
        depth = (z - lo) / (hi - lo)
        out.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{1.1 + 1.3 * depth:.2f}" fill="#ffffff" fill-opacity="{.35 + .6 * depth:.2f}"/>')
    return "".join(out)


# ---------------------------------------------------------------- 玫瑰线 r = cos(kθ)
def rose(cx, cy, R, n, dd, op=.7) -> str:
    k = n / dd
    turns = dd if (n * dd) % 2 else 2 * dd
    pts = [(cx + R * math.cos(k * t) * math.cos(t), cy + R * math.cos(k * t) * math.sin(t))
           for t in (math.pi * turns * i / 2400 for i in range(2401))]
    return f'<path d="{poly(pts)}" stroke="{INK_LINE}" stroke-opacity="{op}" stroke-width=".7" fill="none"/>'


# ---------------------------------------------------------------- 圆弧与弧上刻度
def arc(cx, cy, r, a0, a1, op=.3, w=.8, dash=None) -> str:
    x0, y0 = cx + r * math.cos(a0), cy + r * math.sin(a0)
    x1, y1 = cx + r * math.cos(a1), cy + r * math.sin(a1)
    large = 1 if abs(a1 - a0) > math.pi else 0
    sweep = 1 if a1 > a0 else 0
    da = f' stroke-dasharray="{dash}"' if dash else ""
    return (f'<path d="M{f(x0)} {f(y0)} A{f(r)} {f(r)} 0 {large} {sweep} {f(x1)} {f(y1)}" '
            f'stroke="{INK_LINE}" stroke-opacity="{op}" stroke-width="{w}" fill="none"{da}/>')


def tick(cx, cy, r, a, L, op=.4) -> str:
    return (f'<path d="M{f(cx + r * math.cos(a))} {f(cy + r * math.sin(a))} '
            f'L{f(cx + (r + L) * math.cos(a))} {f(cy + (r + L) * math.sin(a))}" stroke="{INK_LINE}" stroke-opacity="{op}" stroke-width=".7"/>')


# ---------------------------------------------------------------- 不重复的星场：疏密不均（星团 + 一条斜向星带 + 零散）
def starfield2(w: int, h: int, seed: int) -> str:
    rnd = random.Random(seed)
    pts = []
    for _ in range(rnd.randint(560, 660)):                        # 零散
        pts.append((rnd.uniform(0, w), rnd.uniform(0, h)))
    for _ in range(rnd.randint(2, 4)):                            # 星团：大小、密度各不相同
        cx, cy = rnd.uniform(-.1 * w, 1.1 * w), rnd.uniform(0, h)
        s, n = rnd.uniform(90, 380), rnd.randint(70, 170)
        pts += [(rnd.gauss(cx, s * rnd.uniform(.6, 1.4)), rnd.gauss(cy, s)) for _ in range(n)]
    a = rnd.uniform(-1.2, 1.2)                                    # 星带
    ox, oy, sw = rnd.uniform(0, w), rnd.uniform(0, h), rnd.uniform(140, 260)
    for _ in range(rnd.randint(170, 260)):
        t, d = rnd.uniform(-1.5 * h, 1.5 * h), rnd.gauss(0, sw)
        pts.append((ox + t * math.cos(a) - d * math.sin(a), oy + t * math.sin(a) + d * math.cos(a)))
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
           '<defs><radialGradient id="g"><stop offset="0" stop-color="#e8f8fc" stop-opacity=".9"/>'
           '<stop offset=".25" stop-color="#8fdcef" stop-opacity=".25"/>'
           '<stop offset="1" stop-color="#8fdcef" stop-opacity="0"/></radialGradient></defs>']
    for x, y in pts:
        if not (0 <= x <= w and 0 <= y <= h):
            continue
        r = rnd.choice((.4, .5, .6, .7, .85)) if rnd.random() < .95 else rnd.uniform(.95, 1.25)
        o = rnd.uniform(.22, .65) if r < .9 else rnd.uniform(.5, .9)
        c = "#ffffff" if rnd.random() < .7 else CYAN
        out.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{r:.2f}" fill="{c}" fill-opacity="{o:.2f}"/>')
    for _ in range(rnd.randint(4, 9)):                            # 亮星：数量与位置每节不同
        x, y, s = rnd.uniform(0, w), rnd.uniform(0, h), rnd.uniform(5, 13)
        out.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(s)}" fill="url(#g)"/><circle cx="{f(x)}" cy="{f(y)}" r="{rnd.uniform(.7, 1.2):.2f}" fill="#ffffff"/>')
    out.append("</svg>")
    return "".join(out)


# ---------------------------------------------------------------- 拱点进动：同一焦点的椭圆轨道，依次转过一个小角度
def precession(cx, cy, a=150, e=.62, n=9, op=.13, sweep=200) -> str:
    """焦点固定在 (cx, cy)，n 条平滑椭圆的近拱点依次转过 sweep/n 度。只有大曲率的柔和弧线，没有小圈。"""
    b = a * math.sqrt(1 - e * e)
    c = a * e
    out = []
    for k in range(n):
        rot = math.radians(-100 + sweep * k / n)
        o = op * (0.55 + 0.45 * math.sin(math.pi * (k + .5) / n))   # 中间几条略亮，两头渐弱
        pts = []
        for i in range(361):
            t = TAU * i / 360
            x, y = a * math.cos(t) - c, b * math.sin(t)          # 焦点在原点
            pts.append((cx + x * math.cos(rot) - y * math.sin(rot), cy + x * math.sin(rot) + y * math.cos(rot)))
        out.append(f'<path d="{poly(pts, close=True)}" stroke="{INK_LINE}" stroke-opacity="{o:.3f}" stroke-width=".6" fill="none"/>')
    return "".join(out)
