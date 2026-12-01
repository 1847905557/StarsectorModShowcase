"""从 Mod 目录复制并预处理详情页所需素材。

用法: python -I tools/prepare_assets.py "D:/MyItems/Starsector/mods/Polaris_Prime"
只读取 Mod 目录，输出到本项目的 assets/。
"""
import shutil
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets"

# (Mod 内相对路径, 输出相对路径)
COPY = [
    ("graphics/backgrounds/PLSP_background.jpg", "bg/background.jpg"),
    ("graphics/factions/plsp.png", "faction/flag.png"),
    ("graphics/portraits/characters/PLSP_athea.png", "people/athea.png"),
    ("graphics/portraits/characters/PLSP_great.png", "people/great.png"),
    ("graphics/portraits/characters/fullscale/PLSP_great_full.png", "people/great_full.png"),
    ("graphics/fx/PLSP_flutter.png", "fx/flutter.png"),
    ("graphics/icons/cargo/PLSP_celestine.png", "icons/celestine.png"),   # 天青素（不是 PLSC 的原石）
    ("graphics/fx/PLSP_clusterRing.png", "fx/cluster_ring.png"),
    ("graphics/fx/PLSP_clusterCore.png", "fx/cluster_core.png"),
]

SHIPS = [
    "PLSP_transit", "PLSP_flocculus", "PLSP_meridian", "PLSP_horizon", "PLSP_axis",
    "PLSP_gravastar", "PLSP_spectrum", "PLSP_heliumflash", "PLSP_collapse",
    "PLSP_celestialobjectscholar", "PLSP_zodiac", "PLSP_occultation",
    "PLSP_lightcone", "PLSP_penumbra", "PLSP_corona", "PLSP_aberration", "PLSP_blazar",
    "PLSP_magnitude", "PLSP_meteoroid", "PLSP_crescent", "PLSP_quadrant", "PLSP_facula",
    "PLSP_evolution", "PLSP_octant",
    "PLSP_perturbation", "PLSP_nutation", "PLSP_precession", "PLSP_redshift",
    "PLSP_blueshift", "PLSP_comettail",
]
SHIP_DIRS = ["graphics/ships", "graphics/ships/phase", "graphics/ships/sovereign",
             "graphics/ships/special", "graphics/ships/fighters"]
SPECIAL_SHIPS = ["PLSP_chiunglou", "PLSP_se", "PLSP_brawler"]   # 太乙与典藏款斗士 PCX：只出剪影
CURIO_SHIPS: list[str] = []
CELESTITE = ["PLSC_monoclinic_a", "PLSC_anorthic", "PLSC_orthorhombic", "PLSC_trigonal",
             "PLSC_tetragonal", "PLSC_pentachoronal", "PLSC_hexagonal", "PLSC_cubic",
             "PLSC_octachoronal"]
PLANETS = ["perun", "chernobog", "belobog", "veles", "hors", "monument"]


WEAPON_FAMILIES = ["phonon", "impulse", "pulser", "tracker", "stream", "crystal", "expander", "magnetic"]


def find_ship(mod: Path, hull_id: str) -> Path | None:
    for d in SHIP_DIRS:
        p = mod / d / f"{hull_id}.png"
        if p.exists():
            return p
    return None


def crest_to_alpha(src: Path, dst: Path) -> None:
    """徽记原图是青底白标，按亮度抠出白色标志为透明 PNG。"""
    im = Image.open(src).convert("RGB")
    out = Image.new("RGBA", im.size)
    px, po = im.load(), out.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b = px[x, y]
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            a = max(0, min(255, int((lum - 95) * 255 / (235 - 95))))
            po[x, y] = (230, 250, 255, a)
    # 原图底部有一条浅色底座色带（约 y>=200），只保留上方的徽标
    out.crop((0, 0, im.width, int(im.height * 0.79))).crop(out.crop((0, 0, im.width, int(im.height * 0.79))).getbbox()).save(dst)


def remove_black_bg(src: Path, dst: Path, tol: int = 18) -> None:
    """半身立绘为纯黑底：从四周向内泛洪，把与边缘连通的近黑像素设为透明，边缘做 1px 羽化。"""
    from collections import deque
    im = Image.open(src).convert("RGBA")
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    q = deque((x, y) for x in range(w) for y in (0, h - 1))
    q.extend((x, y) for y in range(h) for x in (0, w - 1))
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        r, g, b, a = px[x, y]
        if max(r, g, b) > tol:
            continue
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx]:
                q.append((nx, ny))

    # 被人物包围的大块纯黑（如尾巴与身体之间的空隙）不与边缘连通，按连通块面积再清一次；
    # 线稿属于细小连通块，面积阈值可以把它们排除在外。
    for sy in range(h):
        for sx in range(w):
            if seen[sy * w + sx] or max(px[sx, sy][:3]) > tol:
                continue
            comp, q = [], deque([(sx, sy)])
            seen[sy * w + sx] = 1
            while q:
                x, y = q.popleft()
                comp.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    j = ny * w + nx
                    if 0 <= nx < w and 0 <= ny < h and not seen[j] and max(px[nx, ny][:3]) <= tol:
                        seen[j] = 1
                        q.append((nx, ny))
            if len(comp) > 1500:
                for x, y in comp:
                    px[x, y] = (0, 0, 0, 0)

    # 羽化：紧贴透明区的暗像素按亮度降低不透明度，去掉黑边
    for _ in range(2):
        edge = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a and max(r, g, b) < 70 and any(px[x + dx, y + dy][3] == 0
                                                  for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    edge.append((x, y, int(a * max(r, g, b) / 70)))
        for x, y, na in edge:
            r, g, b, _ = px[x, y]
            px[x, y] = (r, g, b, na)
    im.save(dst)


def silhouette(src: Path, dst: Path) -> None:
    """天青石悬念页用：保留轮廓，内部压暗为深色剪影。"""
    im = Image.open(src).convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            a = px[x, y][3]
            px[x, y] = (8, 30, 44, a)
    im.save(dst)


def main() -> None:
    mod = Path(sys.argv[1])
    if not (mod / "mod_info.json").exists():
        sys.exit(f"不是 Mod 目录: {mod}")
    OUT.mkdir(exist_ok=True)
    for rel, out in COPY:
        dst = OUT / out
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(mod / rel, dst)

    (OUT / "faction").mkdir(exist_ok=True)
    crest_to_alpha(mod / "graphics/factions/crest_plsp.png", OUT / "faction/crest.png")

    # 半身立绘是纯黑底的调色板 PNG，去底后输出 RGBA
    (OUT / "people").mkdir(exist_ok=True)
    remove_black_bg(mod / "graphics/portraits/characters/fullscale/PLSP_athea_half.png",
                    OUT / "people/athea_half.png")

    ships = OUT / "ships"
    ships.mkdir(exist_ok=True)
    for h in SHIPS + SPECIAL_SHIPS + CURIO_SHIPS:
        p = find_ship(mod, h)
        if p is None and h == "PLSP_lightcone":
            continue  # 下方按 Mod 中的实际文件名单独处理
        if p is None:
            print("缺少舰船贴图:", h)
            continue
        shutil.copyfile(p, ships / f"{h}.png")
    # 光锥的贴图文件名在 Mod 中拼写为 linghtcone
    lc = mod / "graphics/ships/PLSP_linghtcone.png"
    if lc.exists():
        shutil.copyfile(lc, ships / "PLSP_lightcone.png")

    cel = OUT / "celestite"
    cel.mkdir(exist_ok=True)
    for h in CELESTITE:
        p = mod / "graphics/ships/celestite" / f"{h}.png"
        if p.exists():
            silhouette(p, cel / f"{h}.png")

    pl = OUT / "planets"
    pl.mkdir(exist_ok=True)
    for n in PLANETS:
        shutil.copyfile(mod / f"graphics/illustrations/PLSP_{n}.png", pl / f"{n}.png")

    academy = mod / "graphics/icons/industry/PLSP_militaryacademy_original.jpg"
    if academy.exists():
        shutil.copyfile(academy, pl / "academy.jpg")

    # 天军（太乙）与天青石同级保密：只输出剪影
    for h in SPECIAL_SHIPS:
        p = find_ship(mod, h)
        if p:
            silhouette(p, cel / f"{h}.png")
    # 剪影只用于机密章节，常规舰船目录里不保留天军原图
    for h in SPECIAL_SHIPS:
        (ships / f"{h}.png").unlink(missing_ok=True)

    # 特质图标、船插与战术系统图标、人物表情
    for sub, src in (("perks", "graphics/icons/perks"), ("perks/trees", "graphics/icons/perks/trees"),
                     ("hullmods", "graphics/hullmods"), ("hullsys", "graphics/icons/hullsys")):
        d = OUT / "icons" / sub
        d.mkdir(parents=True, exist_ok=True)
        for f in (mod / src).glob("PLSP_*.png"):
            shutil.copyfile(f, d / f.name)
    for f in (mod / "graphics/portraits/characters").glob("PLSP_*.png"):
        if f.stem.startswith(("PLSP_athea", "PLSP_great")):
            shutil.copyfile(f, OUT / "people" / f.name)
    # 武器：按 .wpn 中的 turretSprite 复制炮塔贴图
    import re as _re
    wd = OUT / "weapons"
    wd.mkdir(exist_ok=True)
    for fam in WEAPON_FAMILIES:
        for size in "sml":
            wid = f"PLSP_{fam}_{size}"
            t = (mod / "data/weapons" / f"{wid}.wpn").read_text(encoding="utf-8")
            m = _re.search(r'"turretSprite"\s*:\s*"([^"]+)"', t)
            shutil.copyfile(mod / m.group(1), wd / f"{wid}.png")
    print("完成:", OUT)


if __name__ == "__main__":
    main()
