"""北极星常规舰船编成与点名元数据（供长图 generate.py 与 web/scripts/prepare_polaris.py 共用）。"""

# (舰级中文, 英文, [(hull, 中文名, 英文名)])，顺序即排列顺序
CLASSES = [
    ("主力舰", "Capital", [
        ("PLSP_transit", "凌日", "Transit"), ("PLSP_flocculus", "谱斑", "Flocculus"),
        ("PLSP_axis", "天轴", "Axis"), ("PLSP_meridian", "子午线", "Meridian"),
        ("PLSP_horizon", "视界线", "Horizon")]),
    ("巡洋舰", "Cruiser", [
        ("PLSP_gravastar", "真空星", "Gravastar"), ("PLSP_spectrum", "光谱", "Spectrum"),
        ("PLSP_heliumflash", "氦闪", "Helium Flash"), ("PLSP_collapse", "坍缩", "Collapse"),
        ("PLSP_celestialobjectscholar", "天体学者", "C.O.S."), ("PLSP_zodiac", "黄道带", "Zodiac"),
        ("PLSP_occultation", "掩星", "Occultation")]),
    ("驱逐舰", "Destroyer", [
        ("PLSP_aberration", "光行差", "Aberration"), ("PLSP_lightcone", "光锥", "Light Cone"),
        ("PLSP_penumbra", "半影", "Penumbra"), ("PLSP_corona", "冕", "Corona"),
        ("PLSP_blazar", "耀变体", "Blazar"), ("PLSP_magnitude", "星等", "Magnitude"),
        ("PLSP_octant", "卦限", "Octant")]),
    ("护卫舰", "Frigate", [
        ("PLSP_crescent", "新月", "Crescent"), ("PLSP_facula", "光斑", "Facula"),
        ("PLSP_quadrant", "象限", "Quadrant"), ("PLSP_evolution", "演化", "Evolution"),
        ("PLSP_meteoroid", "陨体", "Meteoroid")]),
    ("战机", "Fighter", [
        ("PLSP_perturbation", "摄动", "Perturbation"), ("PLSP_redshift", "红移", "Redshift"),
        ("PLSP_blueshift", "蓝移", "Blueshift"), ("PLSP_comettail", "彗尾", "Comet Tail"),
        ("PLSP_precession", "进动", "Precession"), ("PLSP_nutation", "章动", "Nutation")]),
]

# 点名介绍：hull -> (编号, 舰级英文, 中文名, 英文名, 描述原文)
PICKS = {
    "PLSP_transit": ("Ⅰ", "Battleship", "凌日", "Transit",
                     "凌日-级战列舰是纯粹的战争机器，它稳定、高效、完美。"),
    "PLSP_gravastar": ("Ⅱ", "Cruiser", "真空星", "Gravastar",
                       "北极星内部公认最为残暴的钉头锤，能在局部战场之中迅速击溃一整条战线。"),
    "PLSP_aberration": ("Ⅲ", "Destroyer", "光行差", "Aberration",
                        "它在北极星的舰队之中随处可见，且以能轻而易举地形成坚固战线而闻名于整片星域。"),
    "PLSP_crescent": ("Ⅳ", "Frigate", "新月", "Crescent",
                      "新月-级的牵制力甚至足以让主力舰不得不重视。"),
}
