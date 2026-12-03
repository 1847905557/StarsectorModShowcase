"""计算「后-决战教条」星图雷达所用指数：每部署点折算，各舰级先与中线技术同级均值相比，再取四个舰级平均（中线技术 = 100）。

用法: python -I tools/data/doctrine.py
"""
import csv
import io
import statistics as st
import sys
from pathlib import Path

DEFAULT_CORE_CSV = Path("D:/MyItems/Starsector/starsector-core/data/hulls/ship_data.csv")
DEFAULT_MOD_CSV = Path("D:/MyItems/Starsector/mods/Polaris_Prime/data/hulls/ship_data.csv")

SAMPLES = {
    "低端技术": {
        "F": ["lasher", "vanguard", "hound"],
        "D": ["enforcer", "manticore"],
        "C": ["dominator", "eradicator"],
        "K": ["onslaught", "legion", "retribution"],
    },
    "中线技术": {
        "F": ["brawler", "centurion", "vigilance"],
        "D": ["hammerhead", "sunder"],
        "C": ["falcon", "eagle", "champion"],
        "K": ["conquest", "pegasus"],
    },
    "高新技术": {
        "F": ["wolf", "tempest", "hyperion", "scarab"],
        "D": ["medusa", "shrike"],
        "C": ["aurora", "fury", "apogee"],
        "K": ["paragon", "odyssey"],
    },
    "天青工艺": {
        "F": ["PLSP_meteoroid", "PLSP_crescent", "PLSP_quadrant", "PLSP_facula", "PLSP_evolution"],
        "D": ["PLSP_lightcone", "PLSP_penumbra", "PLSP_corona", "PLSP_aberration", "PLSP_blazar", "PLSP_magnitude", "PLSP_octant"],
        "C": ["PLSP_gravastar", "PLSP_spectrum", "PLSP_heliumflash", "PLSP_collapse", "PLSP_celestialobjectscholar"],
        "K": ["PLSP_transit", "PLSP_flocculus", "PLSP_meridian", "PLSP_horizon", "PLSP_axis"],
    },
}


def _f(row: dict, key: str) -> float:
    return float(row[key])


MET = {
    "cap": lambda r: _f(r, "max flux") / _f(r, "supplies/mo"),
    "dis": lambda r: _f(r, "flux dissipation") / _f(r, "supplies/mo"),
    "ratio": lambda r: _f(r, "flux dissipation") / _f(r, "max flux"),
    "armor": lambda r: _f(r, "armor rating") / _f(r, "supplies/mo"),
    "hp": lambda r: _f(r, "hitpoints") / _f(r, "supplies/mo"),
    "spd": lambda r: _f(r, "max speed"),
}


def compute_indices(core_csv: Path = DEFAULT_CORE_CSV, mod_csv: Path = DEFAULT_MOD_CSV) -> dict[str, dict[str, float]]:
    with open(core_csv, encoding="utf-8-sig") as f_v:
        vanilla = {r["id"]: r for r in csv.DictReader(f_v) if r.get("id")}
    with open(mod_csv, encoding="utf-8-sig") as f_m:
        mod = {r["id"]: r for r in csv.DictReader(f_m) if r.get("id")}

    def mean(tech: str, size: str, metric: str) -> float:
        src = mod if tech == "天青工艺" else vanilla
        return st.mean(MET[metric](src[i]) for i in SAMPLES[tech][size])

    for tech in SAMPLES:
        src = mod if tech == "天青工艺" else vanilla
        for hull_id in sum(SAMPLES[tech].values(), []):
            assert hull_id in src, hull_id

    out: dict[str, dict[str, float]] = {}
    for tech in SAMPLES:
        out[tech] = {
            m: round(st.mean(100 * mean(tech, s, m) / mean("中线技术", s, m) for s in "FDCK"))
            for m in MET
        }
        out[tech]["_ratio_abs"] = round(100 * st.mean(mean(tech, s, "ratio") for s in "FDCK"), 1)
    return out


if __name__ == "__main__":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
    for k, v in compute_indices().items():
        print(k, v)
