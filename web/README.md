# web/ · 沉浸式网页展示站

部署至 GitHub Pages（<https://1847905557.github.io/StarsectorModShowcase/>）的多页交互展示站，涵盖**北极星之首（Polaris Prime）**与**圣殿骑士团（Templars）**两个独立主题站。技术栈：Vite 8 + GSAP ScrollTrigger + Lenis + Three.js（仅按需动态加载）。

## 目录地图

```text
web/
├── index.html                  # 站点总入口（导航至 /polaris/ 与 /templars/）
├── polaris/index.html          # 北极星之首多章展示页入口
├── templars/index.html         # 圣殿骑士团多章展示页入口
├── vite.config.js              # 多页入口配置（base: "./"，fs.allow: [".."] 以复用 posters/templars/src/av.css）
├── docs/
│   └── VIDEO_SPEC.md           # 18 段原生 2K60 实机录像拍摄、转码与验收规范
├── scripts/
│   ├── prepare_polaris.py      # 从 Mod 目录与 posters/polaris/ 同步 WebP 素材与 JSON 数据
│   └── prepare_templars.py     # 从 Mod 目录、原版 core 与 posters/templars/ 同步 WebP 素材与音效
├── masters/                    # 本地 2K MP4 母版留档（.gitignore，不入仓、不进 dist）
├── public/                     # 线上分发静态资源（构建时原样拷入 dist/）
│   ├── fonts/                  # 子集化 WOFF2 字体 + OFL 许可
│   ├── polaris/                # WebP 贴图/星云、2 段 OGG 音轨、8 段 2K60 WebM + 2K WebP 封面
│   └── templars/               # WebP 贴图/封面/剪影、54 段 OGG 音效、10 段 2K60 WebM + 2K WebP 封面
└── src/
    ├── core/                   # 跨 Mod 公共运行时
    │   ├── reel.js             # 公共 2K 实录引擎（T=0 零抢跑、900px 预热、Blob 切帧、MEDIA_VER 缓存击穿）
    │   ├── audio.js            # 公共 SoundBank（支持按章 register() 动态注册音效）
    │   ├── scroll.js           # Lenis + GSAP ScrollTrigger 统一接入
    │   ├── timeline.js         # 滚动区间归一化工具（clamp01 / window01）
    │   └── support.js          # WebGL2 / 触屏窄屏 / reducedMotion / 图片加载检测
    ├── polaris/                # 北极星站源码与数据（见 web/src/polaris/README.md）
    └── templars/               # 圣殿站源码（见 web/src/templars/README.md）
```

## 标准工作流

```bash
# 1. 安装依赖与本地开发
npm --prefix web install
npm --prefix web run dev        # 默认 http://localhost:5173/

# 2. 生产构建（输出至 web/dist/，供预览或发布前验收）
npm --prefix web run build
npm --prefix web run preview

# 3. Mod 素材或数据有更新时重新同步（线上 CI 无本机 Mod 目录，同步产物需入仓）
python -I web/scripts/prepare_polaris.py "D:/MyItems/Starsector/mods/Polaris_Prime"
python -I web/scripts/prepare_templars.py "D:/MyItems/Starsector/mods/Templars" "D:/MyItems/Starsector/starsector-core"
```

> Windows PowerShell 启用脚本策略限制时，使用 `npm.cmd --prefix web run ...`。

## 性能与拆包硬红线

1. **首屏轻量化与按章动态 `import()`**：
   - `polaris/main.js`（首屏入口 ~11.4 KB gzip）与 `templars/main.js`（首屏入口 ~7.3 KB gzip）**严禁静态导入任何章节业务逻辑或 `three`**；
   - 各交互章节统一由 `IntersectionObserver`（提前 `1400px`）或用户点击目录跳转时动态 `import()`，音效通过 `sound.register(mod.SOUNDS)` 随章延迟注册；
   - `three`（~571 KB / 143 KB gzip）只允许存在于动态 chunk 中（圣殿仅 `lattice/scene.js`，北极星仅按需章节）。
2. **视频按需加载红线（`src/core/reel.js`）**：
   - `T=0` 首屏**零视频流量**（`<video preload="none">`）；
   - 视口临近 `900px`、舞台激活或用户主动跳转时才拉取当前片段；
   - 当前片段可播 `700ms` 后，才以 `priority: "low"` 静默预热同舞台下一段并缓存为内存 `Blob` URL，切 Tab 实现 0ms 切换；切换时立即 `abort()` 旧预热以保障当前片段独占带宽。
3. **媒体格式与 `dist/` 体积边界**：
   - 贴图/图标/舰影/武器一律**无损 WebP**；背景/封面/行星/星云一律**高质量 WebP**（仅保留 `polaris/faction/crest.png` 与 `templars/cover/layers/cross.png`）；字体一律**子集化 WOFF2**；
   - 实机录像一律交付**原生 2K60（`2560×1440`）VP9 WebM + 2K WebP 首帧封面**（详见 [docs/VIDEO_SPEC.md](docs/VIDEO_SPEC.md)）；
   - **严禁将 `.mp4` 母版放进 `web/public/`**（本地留档统一放 `web/masters/`）。当前全站 `web/dist/` 约 **98 MB**（其中 18 段 2K WebM 占 86.6 MB，全部按需单段拉取，非视频资源仅 ~9.3 MB）。
4. **媒体缓存击穿（`MEDIA_VER`）**：
   - 只要替换了 `web/public/*/video/` 下的任何 `.webm` 或 `.webp`，**必须递增 `src/core/reel.js` 顶部的 `MEDIA_VER`**（如 `v=2k` → `v=2k2`）。浏览器对 `<video>` 的磁盘缓存很顽固，仅靠 `Ctrl+F5` 经常仍命中旧片。

## 部署与发布（GitHub Pages）

- 推送到 `main` 分支后，[.github/workflows/pages.yml](../.github/workflows/pages.yml) 自动执行 `npm ci` → `npm run build -- --base '<pages_base_path>/'` → 写入 `dist/.nojekyll` → 清理历史 `github-pages` 产物与旧 deployment → 发布至 GitHub Pages。
- 发布前务必先本地跑一次 `npm --prefix web run build`，确认 0 报错、0 遗漏 `.mp4`、入口 chunk 体积未异常膨胀。

## 已知兼容与降级策略

- **移动端窄屏 / 无 WebGL2**：圣殿页自动切换 `body.simple` 简化版（展示三张静态晶格 WebP 与完整文案）；两站均尊重系统 `prefers-reduced-motion`（`src/core/support.js`）。
- **音频格式**：音效沿用 Mod 原版 `.ogg`，部分旧版 Safari 可能无法解码；所有音频播放均为渐进增强且吞掉未交互时的 `play()` 拒绝异常，不影响页面交互。
