"""从圣殿骑士团 Mod 与 posters/templars/ 同步演示站所需素材到 web/public/templars/。

演示站在 GitHub Actions 上构建，拿不到本机的 Mod 目录，所以素材同步后入仓。
贴图统一输出无损 WebP（着色器按原尺寸精确取样），背景/封面输出高质量 WebP，保留 cover/layers/cross.png，音效保持 ogg。

用法:
  python -I web/scripts/prepare_templars.py --mod-dir "D:/MyItems/Starsector/mods/Templars" --core-dir "D:/MyItems/Starsector/starsector-core"
原版特效贴图（粒子、爆炸）取自 starsector-core，按原版 EULA 非商业使用。
"""
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from prepare_assets import AssetPlan, arguments  # noqa: E402

WEB = Path(__file__).resolve().parent.parent
REPO = WEB.parent
POSTER = REPO / "posters" / "templars"
OUT = Path("public/templars")
FONTS = POSTER / "fonts"

# (Mod 内相对路径, 输出相对路径, 是否无损 WebP)
MOD_IMAGES = [
    ("graphics/templars/ships/tem_martyr.png", "ships/tem_martyr.webp", True),
    ("graphics/templars/ships/tem_jesuit.png", "ships/tem_jesuit.webp", True),
    ("graphics/templars/ships/tem_crusader.png", "ships/tem_crusader.webp", True),
    ("graphics/templars/ships/tem_chevalier.png", "ships/tem_chevalier.webp", True),
    ("graphics/templars/ships/tem_paladin.png", "ships/tem_paladin.webp", True),
    ("graphics/templars/ships/tem_archbishop.png", "ships/tem_archbishop.webp", True),
    ("graphics/templars/ships/tem_teuton.png", "ships/tem_teuton.webp", True),
    ("graphics/templars/lattice/tem_all_lattice.png", "lattice/tem_all_lattice.webp", True),
    ("graphics/templars/lattice/tem_crusader_shield_01.png", "lattice/tem_crusader_shield_01.webp", True),
    ("graphics/templars/backgrounds/tem_antioch_background.jpg", "bg/antioch.webp", False),
    ("graphics/templars/backgrounds/tem_smite_background.jpg", "bg/smite.webp", False),
    ("graphics/templars/hullmods/tem_excaliburdrive.png", "icons/tem_excaliburdrive.webp", True),
]

SOUNDS = [
    "sfx_shields/tem_lattice_hit_weak_1.ogg", "sfx_shields/tem_lattice_hit_weak_2.ogg",
    "sfx_shields/tem_lattice_hit_solid_1.ogg", "sfx_shields/tem_lattice_hit_solid_2.ogg",
    "sfx_shields/tem_lattice_hit_solid_3.ogg",
    "sfx_shields/tem_lattice_hit_heavy_1.ogg", "sfx_shields/tem_lattice_hit_heavy_2.ogg",
    "sfx_shields/tem_lattice_hit_heavy_3.ogg",
    "sfx_systems/tem_latticeshield_up.ogg", "sfx_systems/tem_latticeshield_down.ogg",
    "sfx_systems/tem_latticeshield_warning.ogg",
    "sfx_systems/tem_excaliburdrive_charge.ogg", "sfx_systems/tem_excaliburdrive_blast.ogg",
    "sfx_systems/tem_riastrad_activate.ogg", "sfx_systems/tem_schismdrive_activate.ogg", "sfx_systems/tem_aegisshield_activate.ogg",
    "sfx_systems/tem_reach_toggle.ogg", "sfx_systems/tem_holycharge_charge.ogg", "sfx_systems/tem_holycharge_activate.ogg",
    "sfx_systems/tem_interdictordrone_launch.ogg", "sfx_impacts/tem_schismdrive_hit0.ogg", "sfx_wpn_energy/tem_lancelot_fire.ogg",
    "sfx_wpn_energy/tem_juger_charge.ogg", "sfx_wpn_energy/tem_juger_fire1.ogg",
    "sfx_impacts/tem_juger_impact.ogg", "sfx_impacts/tem_juger_zap1.ogg", "sfx_impacts/tem_juger_zap2.ogg", "sfx_impacts/tem_juger_zap3.ogg",
    "sfx_wpn_energy/tem_joyeuse_charge.ogg", "sfx_wpn_energy/tem_joyeuse_fire.ogg",
    "sfx_wpn_energy/tem_joyeuse_split1.ogg", "sfx_wpn_energy/tem_joyeuse_split2.ogg", "sfx_wpn_energy/tem_joyeuse_split3.ogg",
    "sfx_wpn_missiles/tem_roland_fire.ogg", "sfx_wpn_missiles/tem_clarent_fire.ogg",
    "sfx_impacts/tem_clarent_impact1.ogg", "sfx_impacts/tem_clarent_impact2.ogg",
    "sfx_wpn_guns/tem_arondight_charge.ogg", "sfx_wpn_guns/tem_arondight_fire.ogg",
    "sfx_impacts/tem_arondight_impact1.ogg", "sfx_impacts/tem_arondight_impact2.ogg", "sfx_impacts/tem_arondight_impact3.ogg",
    *[f"sfx_systems/tem_priwenburstshield_activate_{ms}ms.ogg" for ms in (400, 600, 900, 1200)],
    *[f"sfx_systems/tem_priwenburstshield_blast_{k}.ogg" for k in ("weak", "mid", "strong", "ultra", "mega")],
    *[f"sfx_systems/tem_priwenburstshield_underlay_{k}.ogg" for k in ("short", "med", "long")],
]

# 原版特效贴图（仅供 lattice WebGL 舞台：粒子与爆炸）
CORE_FX = [
    "hit_glow.png", "explosion0.png", "explosion1.png", "explosion2.png",
    "explosion_ring0.png", "particlealpha32sq.png",
]


def main() -> None:
    args = arguments(WEB, core=True)
    plan = AssetPlan(args.out_root)
    for s, d, lossless in MOD_IMAGES:
        plan.webp(args.mod_dir / s, OUT / d, lossless=lossless)
    for s in SOUNDS:
        plan.copy(args.mod_dir / "sounds/templars" / s, OUT / "sounds" / Path(s).name)
    for f in CORE_FX:
        plan.webp(args.core_dir / "graphics/fx" / f, OUT / "fx" / Path(f).with_suffix(".webp").name, lossless=True)

    # 字体许可证（字体本身在 web/public/fonts/*.woff2 子集化维护）
    for f in ("Cinzel-OFL.txt", "UncialAntiqua-OFL.txt"):
        plan.copy(FONTS / f, Path("public/fonts") / f)

    # 简化版（手机、无 WebGL2）用静态长图做好的三张晶格示意图
    for f in ("crusader.png", "crusader_burst.png", "crusader_after.png"):
        plan.webp(POSTER / "assets" / "lattice" / f, OUT / "static" / Path(f).with_suffix(".webp").name, lossless=True)

    # 「圣战」里的两艘改装舰只以剪影出现
    for f in ("tem_boss_paladin.png", "tem_boss_archbishop.png"):
        plan.webp(POSTER / "assets" / "silhouettes" / f, OUT / "silhouettes" / Path(f).with_suffix(".webp").name, lossless=True)

    # 纸面图片直接取长图原件；网页引用的文件是必需输入。
    html = (WEB / "templars/index.html").read_text(encoding="utf-8")
    for name in re.findall(r'src="static/((?:ships|weapons)/[^"/]+)\.webp"', html):
        plan.require(POSTER / "assets" / Path(name).with_suffix(".png"))
    for f in plan.glob(POSTER / "assets/ships", "*.png"):
        plan.webp(f, OUT / "static" / "ships" / f.with_suffix(".webp").name, lossless=True)
    for f in plan.glob(POSTER / "assets/weapons", "*.png"):
        plan.webp(f, OUT / "static" / "weapons" / f.with_suffix(".webp").name, lossless=True)

    # 信纸纹理与封面主 KV / 分层（保留 cross.png 透明贴图，其余层转高质量 WebP）
    plan.webp(POSTER / "assets" / "paper" / "grain.png", OUT / "paper" / "grain.webp", lossless=False, quality=88)
    plan.webp(POSTER / "assets" / "cover" / "hero.jpg", OUT / "cover" / "hero.webp", lossless=False, quality=90)
    layers_out = OUT / "cover" / "layers"
    for f in plan.glob(POSTER / "assets/cover/layers", "*"):
        if f.name == "cross.png":
            plan.copy(f, layers_out / "cross.png")
        elif f.suffix.lower() in (".jpg", ".jpeg", ".png"):
            plan.webp(f, layers_out / f.with_suffix(".webp").name, lossless=False, quality=90)

    plan.require(POSTER / "assets/cover/layers/cross.png")
    plan.run(dry_run=args.dry_run)


if __name__ == "__main__":
    main()
