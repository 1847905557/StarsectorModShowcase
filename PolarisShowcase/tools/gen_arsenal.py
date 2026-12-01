"""生成「军械」章节的武器陈列，写入 src/index.html 的 ARSENAL 标记区间。

用法: python -I tools/gen_arsenal.py
标记: <!-- ARSENAL:BEGIN --> ... <!-- ARSENAL:END -->
炮塔贴图按原始像素等比缩放（SCALE），宽高比与原图一致。
每个系列的一句话均裁剪自 Mod 的 descriptions.csv，只删不增。
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
WPN = ROOT / "assets" / "weapons"
INDEX = ROOT / "src" / "index.html"
SCALE = 1.0

SLOT = {"ENERGY": "能量", "BALLISTIC": "实弹", "MISSILE": "导弹"}

# (系列名, 英文, 槽位, 一句话, [(武器 id, 名称)])
FAMILIES = [
    ("谐振", "Phonon", "ENERGY",
     "它的能量以颤振形式储存在目标内部，需要和其它扳机式武器进行配合。",
     [("PLSP_phonon_s", "谐振投射器"), ("PLSP_phonon_m", "谐振激波器"), ("PLSP_phonon_l", "谐振崩解器")]),
    ("磁星", "Magnetar", "MISSILE",
     "在接近目标时触发定向聚变，释放高能射线、强磁场与带电粒子射流。",
     [("PLSP_magnetic_s", "偏振星 MIRV 发射器"), ("PLSP_magnetic_m", "磁陀星 MIRV 发射器"), ("PLSP_magnetic_l", "磁陀星 MIRV 发射塔")]),
    ("激发管", "Expander", "ENERGY",
     "将中子展开为宏观尺度的物质云，使其沿曲线轨迹飞行。",
     [("PLSP_expander_s", "弥散态激发管"), ("PLSP_expander_m", "相干态激发管"), ("PLSP_expander_l", "拓扑态激发管")]),
    ("射流", "Stream", "ENERGY",
     "射程远超大多数主流光束武器。",
     [("PLSP_stream_s", "微波射流"), ("PLSP_stream_m", "极化射流"), ("PLSP_stream_l", "逆变射流")]),
    ("脉冲炮", "Pulser", "BALLISTIC",
     "能在顷刻之间倾泻大量重粒子团。更适合破坏装甲和结构。",
     [("PLSP_pulser_s", "重粒子脉冲炮"), ("PLSP_pulser_m", "叠加式脉冲炮"), ("PLSP_pulser_l", "超临界脉冲炮")]),
    ("冲量", "Impulse", "MISSILE",
     "以极高初速介入战斗的重型动能导弹。特别擅长击溃护盾。",
     [("PLSP_impulse_s", "冲量 级 鱼雷发射管"), ("PLSP_impulse_m", "冲量 级 鱼雷发射台"), ("PLSP_impulse_l", "冲量 级 鱼雷发射舱")]),
    ("追迹", "Tracker", "ENERGY",
     "众所周知，北极星的所有点防御角色都由反舰武器兼任。",
     [("PLSP_tracker_s", "轻型追迹 PD"), ("PLSP_tracker_m", "重型追迹 PD"), ("PLSP_tracker_l", "阵列追迹 PD")]),
    ("碎晶", "Crystal", "BALLISTIC",
     "发射菱晶弹体。命中后产生动能爆炸，并分裂出高速溅射碎片。",
     [("PLSP_crystal_s", "碎晶机炮"), ("PLSP_crystal_m", "碎晶高炮"), ("PLSP_crystal_l", "碎晶重炮")]),
]


def img(wid: str) -> str:
    w, h = Image.open(WPN / f"{wid}.png").size
    return f'<img src="../assets/weapons/{wid}.png" width="{round(w * SCALE)}" height="{round(h * SCALE)}" alt="">'


def block() -> str:
    cells = []
    for cn, en, slot, line, weapons in FAMILIES:
        guns = "".join(img(w).replace('alt=""', f'alt="{name}"') for w, name in weapons)
        cells.append(
            f'<div class="ar-cell">'
            f'<div class="ar-guns">{guns}</div>'
            f'<div class="ar-text">'
            f'<div class="ar-head"><h4>{cn}<small>{en}</small></h4><span class="slot s-{slot.lower()}">{SLOT[slot]}</span></div>'
            f'<p class="ar-line">{line}</p>'
            f'</div></div>')
    return '\n<div class="arsenal">' + "".join(cells) + "</div>\n"


def main() -> None:
    html = INDEX.read_text(encoding="utf-8")
    b, e = "<!-- ARSENAL:BEGIN -->", "<!-- ARSENAL:END -->"
    i, j = html.index(b) + len(b), html.index(e)
    INDEX.write_text(html[:i] + block() + html[j:], encoding="utf-8")
    print("已更新 ARSENAL 区块")


if __name__ == "__main__":
    main()
