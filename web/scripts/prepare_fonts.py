"""将经核对的上游开放字体裁成展页共享 WOFF2。"""
import argparse
import io
import re
from hashlib import sha256
from html import unescape
from pathlib import Path
from urllib.request import urlopen

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont


WEB = Path(__file__).resolve().parents[1]
RAW = "https://raw.githubusercontent.com/"
GOOGLE = RAW + "google/fonts/4662aa00aa3cbe69de11428b65ead922c2ab9683/ofl/"
SERIF = RAW + "adobe-fonts/source-han-serif/7889f11bf31170b5d092a083b357c8c8130f89e0/"
SANS = RAW + "adobe-fonts/source-han-sans/a4f7cf94edfb9d7ffbdfc4841de276358bd7e0f2/"

# 输出名、Web 字族、上游地址、上游 SHA-256、裁剪后的字重。
FACES = [
    ("ShowcaseSerif.woff2", "Showcase Serif", "serif.otf", SERIF + "Variable/OTF/SourceHanSerifSC-VF.otf",
     "24980e3fdbdf7cbef800133c9bc8937cb65533ca50f0bd0565115db496f57220", (250, 400, 700)),
    ("ShowcaseSans.woff2", "Showcase Sans", "sans.otf", SANS + "Variable/OTF/SourceHanSansSC-VF.otf",
     "e4fb7711890d8237bd2dfbbcf14f2fd26c2c5cedb29a44fcc60bef1447690422", (250, 400, 700)),
    ("ShowcaseLatin-Light.woff2", "Showcase Latin", "latin-light.ttf", GOOGLE + "barlow/Barlow-Light.ttf",
     "20b1375c0c6606701867bf34c7cc97f44087850567a36587d25abb9510b183cc", 300),
    ("ShowcaseLatin-Regular.woff2", "Showcase Latin", "latin-regular.ttf", GOOGLE + "barlow/Barlow-Regular.ttf",
     "95aa02c7c43096e0dd44d787ba6216864a67157e402adab59b35572e0c1577ea", 400),
    ("ShowcaseMono.woff2", "Showcase Mono", "mono.ttf", GOOGLE + "cascadiamono/CascadiaMono%5Bwght%5D.ttf",
     "78864a1b4d03767a44731454a6f24c6b7d6e93fb5f62932860eb02e409cd50cb", (300, 400, 700)),
    ("ShowcaseNumerals.woff2", "Showcase Numerals", "roman.ttf", GOOGLE + "stixtwotext/STIXTwoText%5Bwght%5D.ttf",
     "7962b8b7811e6a896c9a91a0bccbb5241047770eb24d4997c5cb5fe21d5c0df2", 400),
]
LICENSES = {
    "ShowcaseSerif-OFL.txt": ("serif-OFL.txt", SERIF + "LICENSE.txt"),
    "ShowcaseSans-OFL.txt": ("sans-OFL.txt", SANS + "LICENSE.txt"),
    "ShowcaseLatin-OFL.txt": ("latin-OFL.txt", GOOGLE + "barlow/OFL.txt"),
    "ShowcaseMono-OFL.txt": ("mono-OFL.txt", GOOGLE + "cascadiamono/OFL.txt"),
    "ShowcaseNumerals-OFL.txt": ("roman-OFL.txt", GOOGLE + "stixtwotext/OFL.txt"),
}


def fetch(source_dir, name, url):
    if source_dir:
        return (source_dir / name).read_bytes()
    with urlopen(url, timeout=60) as response:
        return response.read()


def repertoire(paths):
    chars = set(map(chr, range(0x20, 0x7F)))
    for path in paths:
        if path.suffix not in {".html", ".css", ".js", ".json"} or path.name == "verify.js":
            continue
        text = unescape(path.read_text(encoding="utf-8"))
        chars.update(re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m[1], 16)), text))
    chars.update("\u00a0\u3000")
    return {ord(c) for c in chars | set("".join(chars).upper()) | set("".join(chars).lower())
            if c.isprintable() or c in "\u00a0\u3000"}


def rename(font, family, weight):
    # 裁剪后使用站内字族名，保留版权和许可证记录。
    name = font["name"]
    style = {300: "Light", 400: "Regular"}.get(weight, "Regular")
    prefix = family.replace(" ", "")
    ids = {1, 2, 3, 4, 6, 16, 17, 18, 20, 21, 22, 25}
    instances = {}
    if "fvar" in font:
        for instance in font["fvar"].instances:
            ps_id = instance.postscriptNameID
            if ps_id != 0xFFFF:
                instances[ps_id] = f"{prefix}-{int(instance.coordinates['wght'])}"
    for record in list(name.names):
        if record.nameID in ids | instances.keys():
            name.removeNames(record.nameID, record.platformID, record.platEncID, record.langID)
    for id, value in {1: family, 2: style, 3: f"{prefix}-{style}", 4: f"{family} {style}",
                      6: f"{prefix}-{style}", 16: family, 17: style, 25: prefix, **instances}.items():
        name.setName(value, id, 3, 1, 0x409)
        name.setName(value, id, 1, 0, 0)


def encode(data, family, weights, chars):
    font = TTFont(io.BytesIO(data), recalcTimestamp=False)
    options = subset.Options()
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    recipe = subset.Subsetter(options=options)
    recipe.populate(unicodes=chars)
    recipe.subset(font)
    if "fvar" in font:
        font = instantiateVariableFont(font, {"wght": weights}, inplace=True)
    rename(font, family, weights)
    font.flavor = "woff2"
    buffer = io.BytesIO()
    font.save(buffer)
    return buffer.getvalue(), set(font.getBestCmap())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="可选：使用已缓存的上游原件")
    parser.add_argument("--out-root", default=WEB, type=Path)
    parser.add_argument("--dry-run", action="store_true", help="编码、校验并列出输出，不写文件")
    args = parser.parse_args()
    target = args.out_root.resolve() / "public/fonts"
    home_chars = repertoire([WEB / "index.html", *sorted((WEB / "src").glob("*/site.js"))])
    chars = repertoire([WEB / "index.html", *sorted(WEB.glob("*/index.html")),
                        *sorted((WEB / "src").rglob("*")), WEB.parent / "posters/templars/src/av.css"])
    outputs, coverage = {}, set()
    for dst, family, source, url, signature, weights in FACES:
        data = fetch(args.source_dir, source, url)
        if sha256(data).hexdigest() != signature:
            raise SystemExit(f"上游字体校验失败：{source}")
        outputs[dst], glyphs = encode(data, family, weights, chars)
        coverage.update(glyphs)
        print(f"{dst}：{len(glyphs)} 个字符，{len(outputs[dst]):,} 字节")
        if dst == "ShowcaseSerif.woff2":
            home = "ShowcaseIndex.woff2"
            outputs[home], home_glyphs = encode(data, "Showcase Index", (400, 400, 600), home_chars)
            if home_chars - home_glyphs:
                raise SystemExit(f"总入口缺少字形：{sorted(home_chars - home_glyphs)}")
            print(f"{home}：{len(home_glyphs)} 个字符，{len(outputs[home]):,} 字节")
    missing = chars - coverage
    if missing:
        codepoints = " ".join(f"U+{value:04X}" for value in sorted(missing))
        raise SystemExit(f"站内文本缺少字形：{codepoints}")
    for dst, (source, url) in LICENSES.items():
        outputs[dst] = fetch(args.source_dir, source, url)
    print(f"{len(outputs) - len(LICENSES)} 份 WOFF2、{len(LICENSES)} 份许可；输出至 {target}")
    if not args.dry_run:
        target.mkdir(parents=True, exist_ok=True)
        for file, data in outputs.items():
            (target / file).write_bytes(data)


if __name__ == "__main__":
    main()
