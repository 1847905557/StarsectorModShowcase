"""准备北极星之首演示站的公开素材与数据（web/public/polaris/ 与 web/src/polaris/data/）。

用法：
  python -I web/scripts/prepare_polaris.py --mod-dir "D:/MyItems/Starsector/mods/Polaris_Prime"

说明：
  · 贴图/图标/舰影/武器输出为无损 WebP（保留 faction/crest.png 作为页面图标）；
  · 背景/行星/星云画板输出为高质量 WebP（quality=90），与线上分发资源 1:1 对齐。
"""
import csv
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

WEB = Path(__file__).resolve().parent.parent
REPO = WEB.parent
STATIC = REPO / "posters" / "polaris" / "assets"
PUBLIC = Path("public/polaris")
DATA_OUT = Path("src/polaris/data")

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from prepare_assets import AssetPlan, arguments, encode_webp  # noqa: E402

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
    args = arguments(WEB)
    mod = args.mod_dir
    plan = AssetPlan(args.out_root)

    # 精灵与贴图无损同步，大图保留高质量压缩。
    for directories, lossless in ((["ships", "weapons", "icons", "people", "celestite"], True),
                                  (["bg", "planets"], False)):
        for name in directories:
            directory = STATIC / name
            for src in plan.glob(directory, "*", recursive=True):
                if src.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
                    dst = PUBLIC / name / src.relative_to(directory).with_suffix(".webp")
                    plan.webp(src, dst, lossless=lossless)
    plan.copy(STATIC / "faction/crest.png", PUBLIC / "faction/crest.png")

    # 四张星云画板各自保留构图和裁切。
    vista_specs = (
        ("pin_2.jpg", "vista_arrival.webp", (1920, 1120), (0.31, 0.46, 1.08, 0.14), None, 0),
        ("pin_4.png", "vista_fleet.webp", (1920, 1080), (0.52, 0.44, 0.68, 0.12), None, 90),
        ("pin_1.jpg", "vista_celestine.webp", (1920, 1180), (0.50, 0.48, 0.72, 0.15),
         lambda im: (0, 0, im.width - 36, im.height), 0),
        ("pin_3.jpg", "vista_traits.webp", (1920, 1080), (0.50, 0.50, 0.92, 0.12),
         lambda im: (0, 0, im.width, round(im.height * 0.94)), 90),
    )
    for name, output, size, placement, crop, rotation in vista_specs:
        src = STATIC / "nebula" / name
        def write(dst, src=src, size=size, placement=placement, crop=crop, rotation=rotation):
            with Image.open(src) as image:
                im = image.convert("RGB")
            if crop:
                im = im.crop(crop(im))
            if rotation:
                im = im.rotate(rotation, expand=True)
            vista = fit_vista_on_void(im, *size, *placement)
            encode_webp(vista, dst, lossless=False, quality=90)
        plan.add(PUBLIC / "nebula" / output, write, src)

    for name in ("PLSP_starsystem_music.ogg", "PLSC_celestite_interaction.ogg"):
        plan.copy(mod / "sounds/music" / name, PUBLIC / "sounds" / name)

    descriptions = mod / "data/strings/descriptions.csv"
    ship_data = mod / "data/hulls/ship_data.csv"
    ship_systems = mod / "data/shipsystems/ship_systems.csv"
    perks_csv = STATIC / "data/perks.csv"
    tree_file = STATIC / "data/polaris.tree"
    academy_file = Path(__file__).with_name("polaris-academy.json")
    plan.require(descriptions, ship_data, ship_systems, perks_csv, tree_file, academy_file)
    plan.require(*(STATIC / "ships" / f"{hid}.png" for _, _, ships in CLASSES for hid, _, _ in ships))
    plan.require(*(STATIC / "weapons" / f"{wid}.png" for _, _, _, _, weapons in FAMILIES for wid, _ in weapons))
    plan.validate()

    # 本机 Mod 文件的 CSV 可带编码签名，网页输出始终是 UTF-8 无 BOM。
    descs, ship_meta, sys_names = {}, {}, {}
    for r in csv.DictReader(descriptions.read_text(encoding="utf-8").lstrip("\ufeff").splitlines()):
        if r.get("id") and r.get("type") == "SHIP":
            descs[r["id"]] = r.get("text1", "").strip()
    for r in csv.DictReader(ship_data.read_text(encoding="utf-8").lstrip("\ufeff").splitlines()):
        if r.get("id"):
            ship_meta[r["id"]] = {
                "desig": r.get("designation", "").strip(),
                "sys": r.get("system id", "").strip(),
            }
    for r in csv.DictReader(ship_systems.read_text(encoding="utf-8").lstrip("\ufeff").splitlines()):
        if r.get("id"):
            sys_names[r["id"]] = r.get("name", "").strip()

    fleet_data = []
    for cn, en, arr in CLASSES:
        row_ships = []
        for hid, zh, zl in arr:
            with Image.open(STATIC / "ships" / f"{hid}.png") as im:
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

    plan.json(DATA_OUT / "fleet.json", fleet_data)

    # 学院的编排、分支及网页文案取自站点配置，主树和特质元数据取自长图原件。
    academy = json.loads(academy_file.read_text(encoding="utf-8"))
    branches = {pid: branch for branch, ids in academy["branches"].items() for pid in ids}
    perks = {}
    for row in csv.DictReader(perks_csv.read_text(encoding="utf-8").lstrip("\ufeff").splitlines()):
        pid = row["id"]
        if not pid:
            continue
        icon = Path(row["spritePath"]).with_suffix(".webp").name if pid != "empty" else ""
        perks[pid] = {
            "id": pid, "name": row["name"], "level": row["level"].lower(), "icon": icon,
            "desc": row["description"], "author": row["author"], "branch": branches[pid],
        }
        perks[pid].update(academy["text"].get(pid, {}))
    grid = [ln.strip().split(",") for ln in tree_file.read_text(encoding="utf-8").splitlines() if ln.strip()]
    trees = academy["trees"]
    trees[0]["grid"] = grid
    for tree in trees:
        for row in tree["grid"]:
            for pid in row:
                if pid not in perks:
                    raise ValueError(f"{tree['id']}：未登记的特质 {pid}")
                if pid != "empty":
                    plan.require(STATIC / "icons/perks" / Path(perks[pid]["icon"]).with_suffix(".png"))
    plan.json(DATA_OUT / "perks.json", {"grid": grid, "trees": trees, "perks": perks})

    # 5. 生成武器系列数据（供后续军械章节使用）
    arsenal_data = []
    for cn, en, slot, line, weapons in FAMILIES:
        items = []
        for wid, name in weapons:
            with Image.open(STATIC / "weapons" / f"{wid}.png") as im:
                w, h = im.size
            items.append({"id": wid, "name": name, "w": w, "h": h})
        arsenal_data.append({"cn": cn, "en": en, "slot": slot, "slotCn": SLOT[slot], "line": line, "weapons": items})
    plan.json(DATA_OUT / "arsenal.json", arsenal_data)
    plan.run(dry_run=args.dry_run)


if __name__ == "__main__":
    main()
