# posters/polaris/ · 北极星之首静态长图

北极星之首（Polaris Prime）1080px 宽「星界线艺」完整详情页（共 11 节，`00_封面` 至 `10_致谢`）。

## 目录地图

```text
posters/polaris/
├── assets/                  # 脚本生成的预处理素材（勿手改；assets/shots/ 放实机截图除外）
│   ├── data/                # perks.csv、polaris.tree（7×7 星座特质树数据源）
│   ├── nebula/              # 星云贴片 neb_a~f 与整页连续星云场 field.jpg
│   └── v2/                  # generate.py 生成的各节独立星场 SVG
├── src/
│   ├── index.html           # 由 tools/generate.py 自动生成，不要直接手改
│   ├── parts/redzone.html   # 天青石受限区手工 HTML 片段（原样嵌入 09_天青素 后半段）
│   ├── v2.css               # 基础排版、封面、舰船队列与天青素公开部分样式
│   ├── full.css             # 其余正文章节样式
│   └── redzone.css          # 天青石受限区样式
└── tools/
    ├── prepare_assets.py    # 从 Mod 目录同步与烘焙全部素材（舰船、武器、图标、立绘等）
    ├── make_nebula.py       # 生成冷蓝星云贴片与整页三层连续星云场 field.jpg
    ├── generate.py          # 唯一 HTML 生成入口：组装 11 节输出 src/index.html
    ├── build.py             # 调用 posters/shared/bundle.py 打包 dist/北极星之首_详情页.html
    ├── save_version.py      # 调用 posters/shared/archive.py 存独立本地版本
    ├── data/                # 纯数据层（零 HTML 副作用，供长图与 web/scripts/prepare_polaris.py 共用）
    │   ├── fleet.py         # CLASSES（30 舰编成）与 PICKS（4 艘点名舰）
    │   ├── arsenal.py       # FAMILIES（8 大武器系列）与 SLOT 映射
    │   └── doctrine.py      # 从原版与 Mod ship_data.csv 计算每部署点指数（中线 = 100）
    └── render/              # 纯渲染层
        ├── geometry.py      # 星界线艺 SVG 几何原语（浑仪、轨道、进动椭圆、超立方体、玫瑰线等）
        └── sections_base.py # 封面、舰船地平线队列、天青素公开部分、工具栏与星云场脚本
```

## 标准工作流

在 `posters/polaris/` 目录下按需执行：

```bash
python -I tools/prepare_assets.py "D:/MyItems/Starsector/mods/Polaris_Prime"  # Mod 素材有更新时
python -I tools/make_nebula.py                                                # 星云参数或总页高有变时
python -I tools/generate.py                                                   # 生成 src/index.html 与各节星场
python -I tools/build.py                                                      # 打包 dist/北极星之首_详情页.html
```

## 维护注意事项与易踩坑细节

1. **页面总高与连续星云场联动红线**：
   - `make_nebula.py` 生成的 `assets/nebula/field.jpg` 实际像素为 `540×16000`，在页面中放大为 `1080×32000` 显示（`FIELD_H` 控制逻辑高度）。
   - 若后续增删章节导致整页总高度超过 `32000px`，致谢底部会露出星云场断层；必须**同时**调大 `tools/make_nebula.py` 中的 `FIELD_H` 和 `src/v2.css` 中的 `background-size: 1080px 32000px`，然后重跑 `make_nebula.py`。
2. **`data/` 模块被 `web/` 复用**：
   - `web/scripts/prepare_polaris.py` 直接 `import` 本目录 `tools/data/fleet.py` 与 `tools/data/arsenal.py`。修改 `CLASSES`、`PICKS`、`FAMILIES`、`SLOT` 的字段结构时，必须同步检查 Web 同步脚本。
3. **人物立绘去重约定**：
   - 人物头像统一使用 `PLSP_` 前缀文件（`PLSP_athea*.png`、`PLSP_great.png`），不要在 `prepare_assets.py` 中再额外复制无前缀的 `athea.png` / `great.png`。
4. **文案修改入口**：
   - 常规章节文案与结构改 `tools/generate.py`、`tools/render/sections_base.py` 或 `tools/data/*.py`；
   - 天青石受限区改 `src/parts/redzone.html`；
   - 改完后运行 `generate.py` → `build.py`，通过 `git diff` 核对变更，不再维护旧版 `.generated_index.html` 冗余副本。
5. **实机截图清单（`assets/shots/`，建议 16:9、≥1080p）**：
   - 舰队：`fleet_01.jpg`（通栏）、`fleet_02.jpg`、`fleet_03.jpg`
   - 武库：`arsenal_01.jpg`（通栏）、`arsenal_02.jpg`、`arsenal_03.jpg`
   - 特性：`flutter_01.jpg`、`formation_01.jpg`
6. **文本口径**：引号内描述全部裁自 Mod `descriptions.csv`，只删节不杜撰；`tools/data/doctrine.py` 默认读取本机原版与 Mod 的 `ship_data.csv`，更换机器路径时调整该文件顶部常量即可。
