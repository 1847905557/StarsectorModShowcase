# posters/templars/ · 圣殿骑士团静态长图

圣殿骑士团 Continued（Templars）1080px 宽遭遇战时间线详情页（概述 → 识别 → 防御与武器 → 亚瑟之盾 → 圣战 → 结论）。一条中轴脊线贯穿全页，左侧 `.l` 为英仙座星域通报，右侧 `.r` 为骑士团侧注释。

## 目录地图

```text
posters/templars/
├── assets/                  # 脚本生成的预处理素材（勿手改；assets/shots/ 放实机截图除外）
│   ├── cover/               # hero.jpg 与 layers/（base/arches/glow/cross/pattern 分层，供 web 复用）
│   ├── lattice/             # crusader.png / crusader_burst.png / crusader_after.png 晶格示意图
│   ├── paper/               # grain.png 纸面纹理（供 web 复用）
│   ├── ships/ & weapons/    # 放大并烘焙辉光的贴图（供 web 纸面档案与武器带复用）
│   └── silhouettes/         # 改装舰剪影（牧师与教皇，供 web「圣战」节复用）
├── fonts/                   # Cinzel（拉丁铭文）与 Uncial Antiqua（古英语），均为 OFL 授权
├── comps/                   # 方向样张脚本 make_comps.py 与测高脚本 measure.js（输出图不入仓）
├── src/
│   ├── index.html           # 手工维护的主页面源码
│   ├── style.css            # 脊线、双声部布局与阶段标记
│   ├── chapters.css         # 各章节样式与导出工具栏
│   ├── av.css               # 纸面条目排版（被 web/src/templars/main.js 直接 import 复用）
│   └── bg.svg               # 由 tools/make_bg.py 实测锚点生成的背景线稿
└── tools/
    ├── prepare_assets.py    # 从 Mod 目录复制并烘焙舰船、武器、任务背景等素材
    ├── make_cover.py        # 合成封面 hero.jpg 及 web 所需的开场分层 cover/layers/
    ├── make_lattice.py      # 生成三张晶格护盾示意图（蜂巢与轮廓光取自 Mod）
    ├── make_paper.py        # 生成信纸颗粒纹理 assets/paper/grain.png
    ├── make_bg.py           # 通过 posters/shared/edge.py 无头测高生成整页线稿 src/bg.svg
    ├── imgfx.py             # 上述脚本共用的图像处理函数
    ├── build.py             # 调用 posters/shared/bundle.py 打包 dist/圣殿骑士团_详情页.html
    └── save_version.py      # 调用 posters/shared/archive.py 存独立本地版本
```

## 标准工作流

在 `posters/templars/` 目录下按依赖顺序执行：

```bash
python -I tools/prepare_assets.py "D:/MyItems/Starsector/mods/Templars"  # 1. Mod 素材更新时
python -I tools/make_cover.py                                            # 2. 封面改动时（依赖 antioch_src.jpg）
python -I tools/make_lattice.py                                          # 3. 晶格示意图改动时
python -I tools/make_bg.py                                               # 4. 页面高度/版式大改后重算锚点
python -I tools/build.py                                                 # 5. 打包 dist/圣殿骑士团_详情页.html
```

## 维护注意事项与跨线耦合

1. **与 `web/` 的共享契约（改之前必查）**：
   - `src/av.css` 被 `web/src/templars/main.js` 直接 `import` 作为线上站纸面档案样式的唯一真源。修改 `av.css` 时务必同步用 `npm --prefix web run build` 与预览确认线上圣殿页不受破坏。
   - `assets/{cover,lattice,paper,ships,weapons,silhouettes}` 是 `web/scripts/prepare_templars.py` 的上游来源；更新完静态长图素材后，若要同步到线上站需再运行 `prepare_templars.py`。
   - `make_cover.py` 输出的 `cover/layers/cross.json` 坐标数据已内联到 `web/src/templars/kv.js`，若调整了封面十字裁切框，需同步核对 `kv.js`。
2. **内容与设定口径红线**：
   - 武器横轨只列全部**可装配武器**（有 OP 值、不带 `SYSTEM` 标记，共 17 件），大型武器名称高亮；内置武器（银匕、拦截者光束、兰斯洛特之矛、机载型）不列入其中。
   - `.l` 通报与 `.r .note` 文案均取自 Mod 原文，只做删节、不篡改或编造含义；圣战周期句改写自论坛帖。
   - 牧师与教皇仅以剪影出现在「圣战」节，不公开细节与数值；不提及「孤注一掷」与最终圣战。
3. **实机截图（`assets/shots/`，建议 16:9、≥1080p）**：
   - `priwen_01.jpg`（亚瑟之盾 · 环形冲击）
   - `crusade_01.jpg`（圣战军逼近）
