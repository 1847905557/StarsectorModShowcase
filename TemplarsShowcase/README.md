# 圣殿骑士团 Continued · 详情页

## 目录

- `src/`：可编辑的源文件，包括 `index.html`、`style.css`（脊线、两侧声部、阶段标记）、`chapters.css`（各阶段与工具栏）和 `av.css`。导出脚本在仓库根目录的 `common/export.js`。

页面是一场遭遇的时间线：概述 → 识别 → 防御与武器 → 亚瑟之盾 → 圣战 → 结论。中间一条脊线贯穿全页，左侧 `.l` 是星域的声音，右侧 `.r` 是骑士团的声音。
- `assets/`：从 Mod 复制并预处理过的素材，由脚本生成，不要手改。`assets/shots/` 例外，放实机截图。
- `fonts/`：Cinzel（拉丁铭文）与 Uncial Antiqua（古英语），均为 OFL，许可证在同目录。
- `tools/prepare_assets.py`：从 Mod 目录重新生成 `assets/`。舰船和武器放大并烘焙辉光，任务背景压暗加颗粒。
- `tools/make_cover.py`：生成封面主视觉 `assets/cover/hero.jpg`，素材是 Antioch 星云、投光、尖拱和环十字。
- `tools/make_lattice.py`：生成晶格护盾示意图 `assets/lattice/crusader.png`，蜂巢与轮廓光取自 Mod，舰首 100% 平滑衰减到舰尾 0%。
- `tools/imgfx.py`：上面几个脚本共用的图像处理函数。
- `tools/make_bg.py`：用 Edge 无头模式实测锚点，生成整页背景线稿 `src/bg.svg`（Edge 调用在 `common/edge.py`）。
- `comps/`：方向小样脚本 `make_comps.py`，输出的截图不进 git。
- `tools/build.py`：把页面打包成单文件 `dist/圣殿骑士团_详情页.html`，打包逻辑在 `common/bundle.py`。
- `tools/save_version.py`：存一份可独立打开的完整版本到 `versions/<名称>/`（含 common/）。日常改动用仓库根目录的 git 记录，`versions/` 不进 git。

## 流程

```
python -I tools/prepare_assets.py "D:/MyItems/Starsector/mods/Templars"   # Mod 素材有更新时才需要
python -I tools/make_cover.py     # 改了封面时运行（依赖 prepare_assets 生成的 bg/antioch_src.jpg）
python -I tools/make_lattice.py   # 改了晶格示意图时运行
python -I tools/build.py
```

1. 双击 `dist/圣殿骑士团_详情页.html`。
2. 在右上角工具栏里点「导出全部切片」，或者把鼠标移到某一段上，点「导出此段」。

不要直接用浏览器打开 `src/index.html` 来导出。在 file:// 下浏览器不允许脚本读取本地图片，导出会失败。

## 切片规则

- 每个 `<section class="slice" data-name="…">` 导出一组图片，文件名是「编号_本节大标题」，编号取 `data-name` 的前缀，与目录一致（如 `00_圣殿骑士团`、`01_势力概述`）。
- 某段的高度超过「单张最大高度」时，只在带 `data-cut` 的元素上沿切开。找不到切点才按最大高度硬切，日志里会提示。
- 勾选「显示切点」可以在页面上看到所有可切位置。

## 实机截图

截图放进 `assets/shots/`，文件名与页面里的占位框一致。缺失时打包会生成占位框，并在终端提示：

- `priwen_01.jpg` 亚瑟之盾 · 环形冲击（「亚瑟之盾」末尾）
- `crusade_01.jpg` 圣战军逼近（「圣战」末尾）

建议 16:9，1920×1080 或更高。

## 文本约定

- 武器横轨列出全部「可装配」武器（有 OP 值、不带 SYSTEM 标记，共 17 件）；大型武器名称加亮。内置武器（银匕、拦截者光束、兰斯洛特之矛、机载型）不在其中。
- `.l` 里的通报和 `.r .note` 里的句子取自 Mod 文本，只删节，不加意思。
- 圣战周期那一句改写自论坛帖。
- 牧师与教皇只以剪影出现在「圣战」一节，不展示细节与数值；不出现「孤注一掷」和最终圣战。
