"""从圣殿骑士团 Mod 复制演示站需要的原始素材到 web/public/templars/。

演示站在 GitHub Actions 上构建，拿不到本机的 Mod 目录，所以素材复制进仓库。
贴图保持原始像素（着色器按原尺寸取样），音效保持 ogg。

用法: python -I web/tools/prepare_templars.py ["D:/MyItems/Starsector/mods/Templars"] ["D:/MyItems/Starsector/starsector-core"]
原版的特效贴图（粒子、爆炸）取自 starsector-core，按原版 EULA 非商业使用。
"""
import shutil
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
OUT = WEB / "public" / "templars"
MOD = Path(sys.argv[1] if len(sys.argv) > 1 else "D:/MyItems/Starsector/mods/Templars")
CORE = Path(sys.argv[2] if len(sys.argv) > 2 else "D:/MyItems/Starsector/starsector-core")
FONTS = WEB.parent / "TemplarsShowcase" / "fonts"

FILES = {
    "graphics/templars/ships/tem_martyr.png": "ships/tem_martyr.png",
    "graphics/templars/ships/tem_jesuit.png": "ships/tem_jesuit.png",
    "graphics/templars/ships/tem_crusader.png": "ships/tem_crusader.png",
    "graphics/templars/ships/tem_chevalier.png": "ships/tem_chevalier.png",
    "graphics/templars/ships/tem_paladin.png": "ships/tem_paladin.png",
    "graphics/templars/ships/tem_archbishop.png": "ships/tem_archbishop.png",
    "graphics/templars/ships/tem_teuton.png": "ships/tem_teuton.png",
    "graphics/templars/ships/drone/tem_drone_interdictor.png": "ships/tem_drone_interdictor.png",
    "graphics/templars/lattice/tem_all_lattice.png": "lattice/tem_all_lattice.png",
    "graphics/templars/lattice/tem_crusader_shield_01.png": "lattice/tem_crusader_shield_01.png",
    "graphics/templars/backgrounds/tem_antioch_background.jpg": "bg/antioch.jpg",
    "graphics/templars/backgrounds/tem_smite_background.jpg": "bg/smite.jpg",       # 「圣战」一节的背景
    "graphics/templars/hullmods/tem_excaliburdrive.png": "icons/tem_excaliburdrive.png",
    "graphics/templars/fx/tem_lancelotfringe.png": "fx/tem_lancelotfringe.png",   # 兰斯洛特之矛的光束贴图
    "graphics/templars/fx/tem_lancelotcore.png": "fx/tem_lancelotcore.png",
}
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
# 原版特效贴图：TEM_BoxBasedUtils 的平滑粒子用 hit_glow，spawnExplosion 用 EXPLOSION_PICKER 里的几张
# 战例里的对手：原版低技术舰，护盾贴图
CORE_SHIPS = {"graphics/ships/dominator/dominator_base.png": "ships/dominator.png",
              "graphics/ships/enforcer/enforcer_base.png": "ships/enforcer.png",
              "graphics/fx/shields256.png": "fx/shields256.png", "graphics/fx/shields256ring.png": "fx/shields256ring.png"}
CORE_FX = ["hit_glow.png", "explosion0.png", "explosion1.png", "explosion2.png", "explosion_ring0.png",
           "particlealpha32sq.png"]


def copy(src: Path, dst: Path) -> None:
    if not src.exists():
        print("缺少:", src)
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)


def main() -> None:
    for s, d in FILES.items():
        copy(MOD / s, OUT / d)
    for s in SOUNDS:
        copy(MOD / "sounds/templars" / s, OUT / "sounds" / Path(s).name)
    for s, d in CORE_SHIPS.items():
        copy(CORE / s, OUT / d)
    for f in CORE_FX:
        copy(CORE / "graphics/fx" / f, OUT / "fx" / f)
    for f in ("Cinzel.ttf", "Cinzel-OFL.txt", "UncialAntiqua-Regular.ttf", "UncialAntiqua-OFL.txt"):
        copy(FONTS / f, WEB / "public" / "fonts" / f)
    # 简化版（手机、无 WebGL2）用静态页已经做好的三张晶格示意图
    for f in ("crusader.png", "crusader_burst.png", "crusader_after.png"):
        copy(WEB.parent / "TemplarsShowcase" / "assets" / "lattice" / f, OUT / "static" / f)
    # 「圣战」里的两艘改装舰只以剪影出现，用静态页做好的剪影
    for f in ("tem_boss_paladin.png", "tem_boss_archbishop.png"):
        copy(WEB.parent / "TemplarsShowcase" / "assets" / "silhouettes" / f, OUT / "silhouettes" / f)
    # 纸上的舰图：静态页 prepare_assets.py 放大并烘焙过辉光的版本，与静态页一致
    for f in (WEB.parent / "TemplarsShowcase" / "assets" / "ships").glob("*.png"):
        copy(f, OUT / "static" / "ships" / f.name)
    # 信纸纹理：静态页 tools/make_paper.py 的输出
    copy(WEB.parent / "TemplarsShowcase" / "assets" / "paper" / "grain.png", OUT / "paper" / "grain.png")
    # 主 KV：静态页封面，以及 make_cover.py --layers 输出的分层（开场逐层出场）
    copy(WEB.parent / "TemplarsShowcase" / "assets" / "cover" / "hero.jpg", OUT / "cover" / "hero.jpg")
    # 十字本体是带透明度的 cross.png，cross.json 记它在整张封面里的裁切框
    layers_out = OUT / "cover" / "layers"
    old = layers_out / "cross.jpg"
    if old.exists():
        old.unlink()
    for f in (WEB.parent / "TemplarsShowcase" / "assets" / "cover" / "layers").glob("*"):
        if f.suffix in (".jpg", ".png", ".json"):
            copy(f, layers_out / f.name)
    # 「交火」的武器贴图：静态页 prepare_assets.py 放大过的版本，与静态页的贴图带一致
    for f in (WEB.parent / "TemplarsShowcase" / "assets" / "weapons").glob("*.png"):
        copy(f, OUT / "static" / "weapons" / f.name)
    n = sum(1 for f in OUT.rglob("*") if f.is_file())
    print(f"已复制 {n} 个文件到 {OUT}")


if __name__ == "__main__":
    main()
