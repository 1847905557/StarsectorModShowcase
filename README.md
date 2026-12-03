# StarsectorModShowcase

《远行星号》（Starsector）Mod 宣传展示工程，围绕**两条独立产品线**组织，各自内部按 Mod ID 对称平铺：

- **线上沉浸式展示站（`web/`）**：部署于 GitHub Pages（<https://1847905557.github.io/StarsectorModShowcase/>），基于 Vite 多页应用、GSAP ScrollTrigger、Lenis、Three.js（按需拆包）与原生 2K60 实机录像。
- **静态长图详情页（`posters/`）**：面向论坛发布帖的 1080px 宽长图生成器，将每个 Mod 页面打包为单文件 HTML，在浏览器内按语义切点分段导出 PNG/JPEG。

## 仓库地图

```text
StarsectorModShowcase/
├── .github/workflows/pages.yml   # main 推送自动构建 web/dist 并清理式部署 GitHub Pages
├── posters/                      # 产品线 A：1080px 静态长图（见 posters/README.md）
│   ├── shared/                   # 长图线公共打包、导出、存档与 Edge 无头工具
│   ├── polaris/                  # 北极星之首（Polaris Prime）静态长图
│   └── templars/                 # 圣殿骑士团 Continued（Templars）静态长图
└── web/                          # 产品线 B：线上交互展示站（见 web/README.md）
    ├── docs/VIDEO_SPEC.md        # 18 段原生 2K60 实录录制与转码规范
    ├── scripts/                  # 从本机 Mod 目录与 posters/ 同步素材/数据的脚本
    ├── masters/                  # 本地 2K MP4 母版留档（.gitignore，不入仓、不进 dist）
    ├── public/                   # 线上静态分发资源（WebP / WOFF2 / OGG / 2K WebM）
    └── src/                      # core/（公共运行时）+ polaris/ + templars/
```

## 运行环境

| 工具 | 作用域 | 用途 |
|---|---|---|
| Node.js 22+ & npm | `web/` | Vite 开发、生产构建与产物检查 |
| Python 3.10+ & Pillow | `posters/`、`web/scripts/` | 长图生成、素材烘焙、WebP 同步与数据提取 |
| Microsoft Edge | `posters/shared/edge.py` | 静态长图无头测高与背景线稿锚点采样 |
| FFmpeg（支持 `libvpx-vp9` / `libx264` / `libwebp`） | `web/docs/VIDEO_SPEC.md` | 2K 实录母带转码与封面抽取 |

## 资产与 Git 边界规范

- **必须入仓**：源码、样式、数据 JSON、线上构建必需的精简静态资源（`web/public/` 与 `posters/<mod>/assets/`）。因为 GitHub Actions 无法读取本机 Mod 目录，线上依赖素材必须同步进仓库。
- **禁止入仓（已在 `.gitignore` 收口）**：
  - `dist/` 与 `web/dist/`：构建产物，随时重生成；
  - `versions/`：长图独立历史归档，只留本地磁盘；
  - `web/masters/`：2K MP4 视频母版，只留本地磁盘，严禁放入 `web/public/`；
  - `**/comps/*.html` 与 `**/comps/**/*.{png,jpg,webp}`：方向样张与审阅截图。
- **单向数据流**：`本机 Starsector Mod 目录` → `posters/<mod>/tools/prepare_assets.py` → `posters/<mod>/assets/` → `web/scripts/prepare_<mod>.py` → `web/public/<mod>/` 与 `web/src/<mod>/data/`。不要手改生成的素材目录。

## 新增 Mod 检查清单

接入第 N 个 Mod（假设 ID 为 `<mod>`）时，按以下对称结构落地：

1. **静态长图线**：新建 `posters/<mod>/{src,assets,tools,README.md}`，`tools/build.py` 与 `tools/save_version.py` 复用 `posters/shared/`。
2. **线上展示站**：
   - 新建入口 `web/<mod>/index.html`，在 `web/vite.config.js` 的 `build.rollupOptions.input` 中注册；
   - 在 `web/index.html` 站点总入口补充导航卡片；
   - 新建 `web/src/<mod>/`（含专属 `README.md`）、`web/public/<mod>/` 与同步脚本 `web/scripts/prepare_<mod>.py`；
   - 如有实机录像，在 `web/docs/VIDEO_SPEC.md` 补录 2K 拍摄规格，复用 `web/src/core/reel.js` 播放。
3. **验证**：跑通 `posters/<mod>/tools/build.py` 与 `npm --prefix web run build`，确认零断链且首屏包体积符合 `web/README.md` 红线。
