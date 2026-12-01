"""从 Mod 目录复制并预处理详情页所需素材。

用法: python -I tools/prepare_assets.py "D:/MyItems/Starsector/mods/Templars"
只读取 Mod 目录，输出到本项目的 assets/。
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageEnhance, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import imgfx  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets"
G = "graphics/templars"

SHIPS = ["tem_martyr", "tem_jesuit", "tem_crusader", "tem_chevalier", "tem_paladin",
         "tem_archbishop", "tem_teuton"]
DRONE = "ships/drone/tem_drone_interdictor"
# 武器 ID（去掉 tem_ 前缀）。贴图图层从 .wpn 读取：基座 + 炮管（GunSprite）+ 装填导弹（RENDER_LOADED_MISSILES）
WEAPONS = ["rhon", "longinus", "merced", "pax", "sentenia", "juger", "secace", "galatine",
           "joyeuse", "arondight", "clarent", "clarent_single", "clarent_tube", "crucifix", "crucifix_array",
           "trucidare", "roland"]
MISSIONS = ["smite", "excommunication", "massacre", "ahardplace"]   # 不含「孤注一掷」（if 线）
FX = ["tem_lancelotcore", "tem_lancelotfringe", "tem_lancetip", "tem_jugerblast", "tem_galatineblast"]


def save(im: Image.Image, rel: str, **kw) -> None:
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    im.save(p, **kw)


def ships(mod: Path) -> None:
    for s in SHIPS:
        im = imgfx.rgba(mod / G / "ships" / f"{s}.png")
        k = 3 if s == "tem_teuton" else 2
        save(imgfx.glow_sprite(im, k=k), f"ships/{s}.png", optimize=True)
        print("ship", s, im.size)
    im = imgfx.rgba(mod / G / f"{DRONE}.png")
    save(imgfx.glow_sprite(im, k=4, padding=24), "ships/tem_drone_interdictor.png", optimize=True)


def _wpn_field(text: str, key: str) -> str | None:
    m = re.search(rf'"{key}"\s*:\s*"([^"]+)"', text)
    return m.group(1) if m else None


def _wpn_list(text: str, key: str) -> list[float]:
    m = re.search(rf'"{key}"\s*:\s*\[([^\]]*)\]', text)
    return [float(v) for v in m.group(1).split(",") if v.strip()] if m else []


def compose_weapon(mod: Path, wid: str) -> Image.Image:
    """按游戏的绘制顺序合成硬点贴图：
    · hardpointGunSprite：默认画在基座之上，RENDER_BARREL_BELOW 时画在基座之下；
    · RENDER_LOADED_MISSILES：在每个 hardpointOffsets 处画出待发导弹（在基座之上）。
    硬点的安装点位于贴图水平中线、距底边 1/4 高度处；偏移量 [前, 左] 以此为原点。"""
    text = (mod / "data/weapons" / f"tem_{wid}.wpn").read_text(encoding="utf-8-sig")
    base = imgfx.rgba(mod / _wpn_field(text, "hardpointSprite"))
    gun_path = _wpn_field(text, "hardpointGunSprite")
    hints = re.search(r'"renderHints"\s*:\s*\[([^\]]*)\]', text)
    hints = hints.group(1) if hints else ""

    out = Image.new("RGBA", base.size, (0, 0, 0, 0))
    gun = imgfx.rgba(mod / gun_path) if gun_path else None
    if gun and "RENDER_BARREL_BELOW" in hints:
        out.alpha_composite(gun)
    out.alpha_composite(base)
    if gun and "RENDER_BARREL_BELOW" not in hints:
        out.alpha_composite(gun)

    if "RENDER_LOADED_MISSILES" in hints:
        proj = (mod / "data/weapons/proj" / f"{_wpn_field(text, 'projectileSpecId')}.proj").read_text(encoding="utf-8-sig")
        missile = imgfx.rgba(mod / _wpn_field(proj, "sprite"))
        cx, cy = _wpn_list(proj, "center") or [missile.width / 2, missile.height / 2]
        mx, my = base.width / 2, base.height * 0.75
        offs = _wpn_list(text, "hardpointOffsets")
        for fwd, left in zip(offs[0::2], offs[1::2]):
            out.alpha_composite(missile, (round(mx - left - cx), round(my - fwd - cy)))
    return out


def weapons(mod: Path) -> None:
    for wid in WEAPONS:
        im = compose_weapon(mod, wid)
        save(imgfx.glow_sprite(im, k=4, padding=28, rim_strength=0.4), f"weapons/{wid}.png", optimize=True)
    print("weapons", len(WEAPONS))


def silhouettes(mod: Path) -> None:
    """改装舰只以剪影出现：不显示任何细节与数值。"""
    for hid in ["tem_boss_paladin", "tem_boss_archbishop"]:
        im = imgfx.rgba(mod / G / "ships/boss" / f"{hid}.png")
        save(imgfx.silhouette(im, k=2), f"silhouettes/{hid}.png", optimize=True)


def missions(mod: Path) -> None:
    for m in MISSIONS:
        im = Image.open(mod / G / "backgrounds" / f"tem_{m}_background.jpg").convert("RGB")
        im = im.resize((2160, 2160), Image.LANCZOS)
        im = ImageEnhance.Brightness(im).enhance(0.82)
        im = imgfx.grain(im, 7)
        save(im, f"missions/{m}.jpg", quality=86, optimize=True)
    print("missions", MISSIONS)


def misc(mod: Path) -> None:
    for f in FX:
        save(imgfx.rgba(mod / G / "fx" / f"{f}.png"), f"fx/{f[4:]}.png")
    for p in ["tem_portrait1", "tem_portrait2"]:
        im = imgfx.rgba(mod / G / "portraits" / f"{p}.png").resize((384, 384), Image.LANCZOS)
        save(im, f"people/{p[4:]}.png")
    save(imgfx.rgba(mod / G / "icons/cargo/tem_fluxcore.png"), "icons/fluxcore.png")
    save(imgfx.rgba(mod / G / "factions/crest_knights_templar.png"), "faction/crest.png")   # 封面十字的来源
    # 船体插件图标：整数倍放大，保持像素边缘
    for hm in ["tem_excaliburdrive"]:
        im = imgfx.rgba(mod / G / "hullmods" / f"{hm}.png")
        save(imgfx.up(im, 4), f"icons/{hm}.png", optimize=True)
    # 原始横幅图仅作参考，不进页面
    im = Image.open(mod / G / "backgrounds/tem_antioch_background.jpg").convert("RGB")
    save(im, "bg/antioch_src.jpg", quality=92)
    im = Image.open(mod / G / "backgrounds/tem_smite_background.jpg").convert("RGB")
    save(im, "bg/smite_src.jpg", quality=92)


def main() -> None:
    mod = Path(sys.argv[1] if len(sys.argv) > 1 else "D:/MyItems/Starsector/mods/Templars")
    ships(mod)
    weapons(mod)
    silhouettes(mod)
    missions(mod)
    misc(mod)


if __name__ == "__main__":
    main()
