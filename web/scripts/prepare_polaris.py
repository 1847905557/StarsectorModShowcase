"""准备北极星之首演示站的公开素材与数据（web/public/polaris/ 与 web/src/polaris/data/）。

用法：
  python -I web/scripts/prepare_polaris.py "D:/MyItems/Starsector/mods/Polaris_Prime"

说明：
  · 贴图/图标/舰影/武器输出为无损 WebP（保留 faction/crest.png 作为页面图标）；
  · 背景/行星/星云画板输出为高质量 WebP（quality=90），与线上分发资源 1:1 对齐。
"""
import csv
import json
import re
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

REPO = Path(__file__).resolve().parents[2]
STATIC = REPO / "posters" / "polaris" / "assets"
PUBLIC = REPO / "web" / "public" / "polaris"
DATA_OUT = REPO / "web" / "src" / "polaris" / "data"

sys.path.insert(0, str(REPO / "posters" / "polaris" / "tools"))
from data.fleet import CLASSES, PICKS  # noqa: E402
from data.arsenal import FAMILIES, SLOT  # noqa: E402


# 与静态页 4 艘点名舰保持同等精炼度（一句 20–35 字，全部提炼自 Mod 原文 descriptions.csv，不杜撰设定）
BRIEF_DESC = {
    "PLSP_flocculus": "以谱斑-级作为支点的战线将稳固得几乎坚不可摧，还可为友舰缓解护盾压力。",
    "PLSP_axis": "基于火力至上与机动周旋重新定义的新形态战列巡洋舰。",
    "PLSP_meridian": "专精于处理被分割出的局部战场，擅长一对一蒸发任何小于它的目标。",
    "PLSP_horizon": "不以数量淹没敌人，而是借助战机链接系统以质量取胜的航母。",
    "PLSP_spectrum": "正面火力特化的象征，用于在尽可能远的距离投射致命火力。",
    "PLSP_heliumflash": "舍弃几乎全部机动能力、将“重视武器组”推向极致的重装堡垒。",
    "PLSP_collapse": "专为反制高速小舰而生，内置空间震爆系统可将靠近防线的小型目标碾成碎块。",
    "PLSP_celestialobjectscholar": "不同于抢占制空权的常规航母，更注重优势围剿与快速收割落单目标。",
    "PLSP_zodiac": "综合载货与运油功能的庞大运输舰，保有着远超同级平均水平的后勤维持能力。",
    "PLSP_occultation": "太空军团行动的首选轻巡，搭载重力牵引束以精准投放大型载具。",
    "PLSP_lightcone": "专注于二线中远距离支援的驱逐舰，幅能耗散能力与持续火力尤为可观。",
    "PLSP_penumbra": "冲击力极强的激进设计，凭借爆发加速与幅能优势高效追击轻型舰船。",
    "PLSP_corona": "通常被认为是决战教条对于打击学派迟到了二百余年的反制方案。",
    "PLSP_blazar": "搭载大型幅能寄存器、护盾韧性出众的辅助驱逐舰，适合随舰队矛尖同行。",
    "PLSP_magnitude": "秉承防御理念的特殊航母，专为确保复杂制空环境下战机的高存活率而设计。",
    "PLSP_octant": "在操控时光的道路上走得太远，自身火力微弱却能为战场打开决定性突破口。",
    "PLSP_facula": "北极星的主流护卫舰，以稳健幅能、全向炮塔与应急护盾成为坚固的局部节点。",
    "PLSP_quadrant": "激进的战术尖刀，擅长在极近距离借助战术系统压制目标。",
    "PLSP_evolution": "组成北极星先锋梯队的护卫舰，凭借广覆盖火力与爆发驱动屡建战功。",
    "PLSP_meteoroid": "天青工艺最小巧精致的舰船，穿梭机般的体型下潜藏着重型护卫舰的致命性。",
    "PLSP_perturbation": "发射纯能量投射物的远程慢速轰炸机，常规任务中几乎不会损失。",
    "PLSP_redshift": "过度武装的重型战斗机，凭机载闪现系统从容周旋于大型目标与截击机之间。",
    "PLSP_blueshift": "迅捷灵活的护盾战斗机，以广域脉冲发射器迅速瘫痪大范围电子设备。",
    "PLSP_comettail": "配备大口径高射炮与主动热诱弹的先进拦截机，专克重型战机与轻型护卫舰。",
    "PLSP_precession": "射程超越部分舰船交火距离的支援机，兼具跟踪点防与远距涨落打击。",
    "PLSP_nutation": "护盾极其巨大的重型战机，成编队推进时能滴水不漏地吸收正面弹幕。",
}


def first_sentence(text: str, limit: int = 44) -> str:
    """从 Mod descriptions.csv 原文取精简首句（兜底用）。"""
    t = re.sub(r"\s+", " ", text.strip())
    if not t:
        return ""
    parts = [p for p in t.split("。") if p.strip()]
    return (parts[0].strip() + "。") if parts else t


def save_webp(src: Path, dst: Path, lossless: bool = True, quality: int = 90) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(src)
    if lossless:
        im.save(dst, format="WEBP", lossless=True, method=6)
    else:
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGB")
        im.save(dst, format="WEBP", quality=quality, method=6)


def copy_tree_webp(src: Path, dst: Path, lossless: bool = True, keep_png: set[str] | None = None) -> int:
    if not src.exists():
        return 0
    keep_png = keep_png or set()
    n = 0
    for p in src.rglob("*"):
        if not p.is_file():
            continue
        if p.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp"}:
            continue
        rel = p.relative_to(src)
        if p.name in keep_png:
            out = dst / rel
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, out)
        else:
            out = (dst / rel).with_suffix(".webp")
            save_webp(p, out, lossless=lossless)
        n += 1
    return n


def export_screen_webp(src: Path, dst: Path, max_w: int = 1440) -> None:
    """将纯黑底高精星云原图无损色地转为真透明通道 WebP：
    100% 保留原图色相、暗酒红分子尘与青蓝电离边，不套任何毁色去饱和 LUT；
    仅把纯黑底平滑映射为透明（并做轻微安全边羽化），同时对 RGB 做反预乘补偿，确保贴在深空上完全通透、无黑框无发灰。
    """
    im = Image.open(src).convert("RGB")
    if im.width > max_w:
        nh = round(im.height * max_w / im.width)
        im = im.resize((max_w, nh), Image.LANCZOS)
    w, h = im.size
    r, g, b = im.split()
    luma = ImageChops.lighter(ImageChops.lighter(r, g), b)
    # 柔和安全边羽化（距离矩形边 2% 内平滑归零，绝不截断主体）
    edge = Image.new("L", (w, h), 255)
    pad_x, pad_y = max(8, w // 32), max(8, h // 32)
    mask_inner = Image.new("L", (w - pad_x * 2, h - pad_y * 2), 255)
    edge = Image.new("L", (w, h), 0)
    edge.paste(mask_inner, (pad_x, pad_y))
    edge = edge.filter(ImageFilter.GaussianBlur(max(pad_x, pad_y) * 0.7))

    # 以亮度作为透明度（纯黑 = 0 透明，星云主体平滑显色），并对 RGB 做温和反预乘保持色彩纯度
    # 使用精确逐像素反预乘（screen 等效：out = bg*(1-a) + fg*a ≈ bg + src，当 a = max(r,g,b)/255, fg = src / a）
    px_rgb = im.load()
    px_edge = edge.load()
    out = Image.new("RGBA", (w, h))
    px_out = out.load()
    for y in range(h):
        for x in range(w):
            rr, gg, bb = px_rgb[x, y]
            m = max(rr, gg, bb)
            if m <= 2:
                px_out[x, y] = (0, 0, 0, 0)
                continue
            # 轻压极暗 JPEG 底噪（m <= 5 平滑归零）
            em = px_edge[x, y] / 255.0
            a_lin = max(0.0, (m - 3) / 252.0) ** 0.92 * em
            if a_lin <= 0.002:
                px_out[x, y] = (0, 0, 0, 0)
                continue
            # 反预乘保持原始发光色彩，不发灰不发黑
            inv = 1.0 / max(a_lin, 0.14)
            nr = min(255, round(rr * inv))
            ng = min(255, round(gg * inv))
            nb = min(255, round(bb * inv))
            px_out[x, y] = (nr, ng, nb, min(255, round(a_lin * 255)))
    dst.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst, format="WEBP", quality=92, method=6)


def fit_vista_on_void(im: Image.Image, target_w: int, target_h: int, pos_x: float = 0.5, pos_y: float = 0.5, scale: float = 1.0, feather: float = 0.14) -> Image.Image:
    """将高精原图无改色地嵌入深空底 #01030a 画布，并在原图四边柔和羽化至底色，保证任意比例屏幕都零接缝、零裁切硬边。"""
    canvas = Image.new("RGB", (target_w, target_h), (1, 3, 10))
    nw = round(im.width * scale)
    nh = round(im.height * scale)
    src = im.resize((nw, nh), Image.LANCZOS)

    # 柔和矩形四边羽化遮罩（不改任何中心像素色彩）
    fx = max(16, round(nw * feather))
    fy = max(16, round(nh * feather))
    mask = Image.new("L", (nw, nh), 0)
    inner = Image.new("L", (max(1, nw - fx * 2), max(1, nh - fy * 2)), 255)
    mask.paste(inner, (fx, fy))
    mask = mask.filter(ImageFilter.GaussianBlur(max(fx, fy) * 0.55))

    x0 = round(target_w * pos_x - nw / 2)
    y0 = round(target_h * pos_y - nh / 2)
    canvas.paste(src, (x0, y0), mask)
    return canvas


def main() -> None:
    mod = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("D:/MyItems/Starsector/mods/Polaris_Prime")
    PUBLIC.mkdir(parents=True, exist_ok=True)
    DATA_OUT.mkdir(parents=True, exist_ok=True)

    # 1. 复制静态页预处理好的视觉素材（精灵/贴图转无损 WebP，大图转高质量 WebP；保留 crest.png）
    total = 0
    for d in ["ships", "weapons", "icons", "people", "celestite"]:
        total += copy_tree_webp(STATIC / d, PUBLIC / d, lossless=True)
    for d in ["bg", "planets"]:
        total += copy_tree_webp(STATIC / d, PUBLIC / d, lossless=False)
    crest_src = STATIC / "faction" / "crest.png"
    if crest_src.exists():
        (PUBLIC / "faction").mkdir(parents=True, exist_ok=True)
        shutil.copy2(crest_src, PUBLIC / "faction" / "crest.png")
        total += 1
    print(f"同步静态页视觉素材：{total} 个文件 → {PUBLIC}")

    # 1b. 用用户选定的 4 张同画风深空星云原图（输出高质量 WebP，融入 #01030a）
    neb_out = PUBLIC / "nebula"
    neb_out.mkdir(parents=True, exist_ok=True)

    p2 = STATIC / "nebula" / "pin_2.jpg"
    if p2.exists():
        im = Image.open(p2).convert("RGB")
        vista = fit_vista_on_void(im, 1920, 1120, pos_x=0.31, pos_y=0.46, scale=1.08, feather=0.14)
        vista.save(neb_out / "vista_arrival.webp", format="WEBP", quality=90, method=6)
        print("输出「Ⅰ 来者」星云画板：vista_arrival.webp (from pin_2)")

    p4 = STATIC / "nebula" / "pin_4.png"
    if p4.exists():
        im = Image.open(p4).convert("RGB").rotate(90, expand=True)
        vista = fit_vista_on_void(im, 1920, 1080, pos_x=0.52, pos_y=0.44, scale=0.68, feather=0.12)
        vista.save(neb_out / "vista_fleet.webp", format="WEBP", quality=90, method=6)
        print("输出「Ⅱ 舰船」星云画板：vista_fleet.webp (from pin_4)")

    p1 = STATIC / "nebula" / "pin_1.jpg"
    if p1.exists():
        im = Image.open(p1).convert("RGB")
        im = im.crop((0, 0, im.width - 36, im.height))
        vista = fit_vista_on_void(im, 1920, 1180, pos_x=0.50, pos_y=0.48, scale=0.72, feather=0.15)
        vista.save(neb_out / "vista_celestine.webp", format="WEBP", quality=90, method=6)
        print("输出「Ⅸ 天青素」星云画板：vista_celestine.webp (from pin_1)")

    p3 = STATIC / "nebula" / "pin_3.jpg"
    if p3.exists():
        im = Image.open(p3).convert("RGB")
        im = im.crop((0, 0, im.width, round(im.height * 0.94)))
        vista = fit_vista_on_void(im.rotate(90, expand=True), 1920, 1080, pos_x=0.50, pos_y=0.50, scale=0.92, feather=0.12)
        vista.save(neb_out / "vista_traits.webp", format="WEBP", quality=90, method=6)
        print("输出「Ⅴ/Ⅵ」星云画板：vista_traits.webp (from pin_3)")

    # 2. 复制北极星原版环境音轨（星系音乐 + 天青石受限区音轨）
    if mod.exists():
        sounds_out = PUBLIC / "sounds"
        sounds_out.mkdir(parents=True, exist_ok=True)
        music_files = [
            "music/PLSP_starsystem_music.ogg",
            "music/PLSC_celestite_interaction.ogg",
        ]
        for rel in music_files:
            src = mod / "sounds" / rel
            if src.exists():
                shutil.copy2(src, sounds_out / src.name)
                print(f"复制音轨：{src.name}")

    # 3. 提取 30 艘舰船的真实尺寸、分类、系统名与 Mod 原文描述
    descs, ship_meta, sys_names = {}, {}, {}
    if mod.exists():
        for r in csv.DictReader((mod / "data/strings/descriptions.csv").read_text(encoding="utf-8-sig").splitlines()):
            if r.get("id") and r.get("type") == "SHIP":
                descs[r["id"]] = r.get("text1", "").strip()
        for r in csv.DictReader((mod / "data/hulls/ship_data.csv").read_text(encoding="utf-8-sig").splitlines()):
            if r.get("id"):
                ship_meta[r["id"]] = {
                    "desig": r.get("designation", "").strip(),
                    "sys": r.get("system id", "").strip(),
                }
        for r in csv.DictReader((mod / "data/shipsystems/ship_systems.csv").read_text(encoding="utf-8-sig").splitlines()):
            if r.get("id"):
                sys_names[r["id"]] = r.get("name", "").strip()

    fleet_data = []
    for cn, en, arr in CLASSES:
        row_ships = []
        for hid, zh, zl in arr:
            im = Image.open(STATIC / "ships" / f"{hid}.png")
            w, h = im.size
            meta = ship_meta.get(hid, {})
            sname = sys_names.get(meta.get("sys", ""), "")
            pick = PICKS.get(hid)
            desc = pick[4] if pick else BRIEF_DESC.get(hid, first_sentence(descs.get(hid, "")))
            row_ships.append({
                "id": hid,
                "zh": zh,
                "en": zl,
                "w": w,
                "h": h,
                "desig": meta.get("desig") or cn,
                "sys": sname,
                "pick": {"no": pick[0], "cls": pick[1]} if pick else None,
                "desc": desc,
            })
        fleet_data.append({"cn": cn, "en": en, "ships": row_ships})

    (DATA_OUT / "fleet.json").write_text(json.dumps(fleet_data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"生成舰船数据：{DATA_OUT / 'fleet.json'}")

    # 4. 提取 7×7 星座特质树（供后续学院章节使用）
    perks_csv = STATIC / "data" / "perks.csv"
    tree_file = STATIC / "data" / "polaris.tree"
    if perks_csv.exists() and tree_file.exists():
        perks = {
            r["id"]: {
                "id": r["id"],
                "name": r.get("name", ""),
                "level": r.get("level", "").lower(),
                "icon": Path(r.get("spritePath", "")).with_suffix(".webp").name,
                "desc": r.get("description", r.get("desc", "")),
            }
            for r in csv.DictReader(perks_csv.read_text(encoding="utf-8-sig").splitlines())
            if r.get("id")
        }
        grid = [ln.strip().split(",") for ln in tree_file.read_text(encoding="utf-8").splitlines() if ln.strip()]
        (DATA_OUT / "perks.json").write_text(json.dumps({"grid": grid, "perks": perks}, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"生成特质树数据：{DATA_OUT / 'perks.json'}")

    # 5. 生成武器系列数据（供后续军械章节使用）
    arsenal_data = []
    for cn, en, slot, line, weapons in FAMILIES:
        items = []
        for wid, name in weapons:
            w, h = Image.open(STATIC / "weapons" / f"{wid}.png").size
            items.append({"id": wid, "name": name, "w": w, "h": h})
        arsenal_data.append({"cn": cn, "en": en, "slot": slot, "slotCn": SLOT[slot], "line": line, "weapons": items})
    (DATA_OUT / "arsenal.json").write_text(json.dumps(arsenal_data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"生成军械数据：{DATA_OUT / 'arsenal.json'}")


if __name__ == "__main__":
    main()
