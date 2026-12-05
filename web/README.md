# web/ · 沉浸式网页展示站

部署至 GitHub Pages（<https://1847905557.github.io/StarsectorModShowcase/>）的多页交互展示站，涵盖**北极星之首（Polaris Prime）**与**圣殿骑士团（Templars）**两个独立主题站。技术栈：Vite 8 + GSAP ScrollTrigger + Lenis + Three.js（仅按需动态加载）。

## 目录地图

```text
web/
├── index.html                  # 站点总入口模板（站点导航由构建生成）
├── polaris/index.html          # 北极星之首多章展示页入口
├── templars/index.html         # 圣殿骑士团多章展示页入口
├── vite.config.js              # 按站点声明生成多页入口和跨目录输入白名单
├── docs/
│   └── VIDEO_SPEC.md           # 18 段原生 2K60 实机录像拍摄、转码与验收规范
├── scripts/
│   ├── prepare_polaris.py      # 从 Mod 目录与 posters/polaris/ 同步 WebP 素材与 JSON 数据
│   ├── prepare_templars.py     # 从 Mod 目录、原版 core 与 posters/templars/ 同步 WebP 素材与音效
│   ├── sites.js                # 从 src/<站点>/site.js 读取站点声明
│   ├── prepare_fonts.py        # 按展页字库生成共享 WOFF2 与许可证
│   └── verify.js               # 当前生产产物的文件和 Chromium 验收
├── masters/                    # 本地 2K MP4 母版留档（.gitignore，不入仓、不进 dist）
├── public/                     # 线上分发静态资源（发布时视频与封面带内容指纹）
│   ├── fonts/                  # 子集化 WOFF2 字体 + OFL 许可
│   ├── polaris/                # WebP 贴图/星云、2 段 OGG 音轨、8 段 2K60 WebM + 2K WebP 封面
│   └── templars/               # WebP 贴图/封面/剪影、54 段 OGG 音效、10 段 2K60 WebM + 2K WebP 封面
└── src/
    ├── core/                   # 跨 Mod 公共运行时
    │   ├── chapters.js         # 章节按需挂载、布局依赖与目录跳转
    │   ├── reel.js             # 公共 2K 实录引擎（临近加载、可见播放）
    │   ├── reel-prefetch.js    # 站内空闲分段预取与已完成视频复用
    │   ├── audio.js            # 公共 SoundBank（支持按章 register() 动态注册音效）
    │   ├── scroll.js           # Lenis + GSAP ScrollTrigger 统一接入
    │   ├── timeline.js         # 滚动区间归一化工具（clamp01 / window01）
    │   └── support.js          # WebGL2 / 触屏窄屏 / reducedMotion / 图片加载检测
    ├── polaris/                # 北极星站源码与数据（见 web/src/polaris/README.md）
    └── templars/               # 圣殿站源码（见 web/src/templars/README.md）
```

## 站点接入

- 每站在 `src/<站点>/site.js` 声明名称、副标题、显示顺序、动态图片和浏览器验收入口。首页、Vite 多页入口、素材清单和通用验收使用这份声明。
- `<站点>/index.html` 是网页入口，`public/<站点>/` 是公共素材目录；实录次序由 `src/<站点>/reels.json` 声明，`browser.suite` 可连接站点专用的验收脚本。新增站点或调整声明后，重启开发服务器读取配置。

## 标准工作流

```bash
# 1. 安装依赖与本地开发
npm --prefix web ci
npm --prefix web run dev        # 默认 http://localhost:5173/

# 2. 生产构建（输出至 web/dist/，供预览或发布前验收）
npm --prefix web run build
npm --prefix web run preview

# 验收已构建产物（PATH 需有 ffprobe；首次安装 Chromium）
cd web
npx playwright install chromium
npm run verify -- --base ./
cd ..

# 3. Mod 素材或数据有更新时重新同步（线上 CI 无本机 Mod 目录，同步产物需入仓）
python -I web/scripts/prepare_polaris.py --mod-dir "D:/MyItems/Starsector/mods/Polaris_Prime" --dry-run
python -I web/scripts/prepare_templars.py --mod-dir "D:/MyItems/Starsector/mods/Templars" --core-dir "D:/MyItems/Starsector/starsector-core" --dry-run
```

素材脚本先核对全部必需输入；移除 `--dry-run` 才写出素材，`--out-root` 可指定隔离输出根目录。统计仅包含本次计划或实际写出的文件。

> Windows PowerShell 启用脚本策略限制时，使用 `npm.cmd --prefix web run ...`。

## 性能与拆包硬红线

1. **首屏轻量化与按章动态 `import()`**：
   - `polaris/main.js` 与 `templars/main.js`**严禁静态导入任何章节业务逻辑或 `three`**；
   - 封面基础画面和章节锚点随 HTML 交付；目录由各站 `chapters.js` 生成，同一份链接由脚本接管；
   - 各交互章节在进入视口前 `750px` 走共用挂载流程，与封面动画及字体分别启动；目录只等目标章及其前面的布局依赖，再刷新和滚动；Templars 的档案图使用构建时读出的固有尺寸稳定落点；
   - `three`（~571 KB / 143 KB gzip）只允许存在于动态 chunk 中（圣殿仅 `lattice/scene.js`，北极星仅按需章节）。
2. **图片与视频按需加载（`src/core/reel-prefetch.js`）**：
   - 舞台可见或主动打开实录时以高优先级准备当前段，舞台可见才播放；晶格贴图与 Three.js 在模拟舞台可见或主动打开时准备；
   - 图片保留原生懒加载，进入视口时提高优先级；后台在全页图片清单中优先选离视口近的未加载图片，空闲持续时继续处理远处图片。
   - 封面和正文空闲 `1.2s` 后，图片和 `64 KiB` 实录分段共用一个后台名额，按 `128 KiB/s` 的平均启动预算轮流预取。实录按视口距离先给各舞台备一段，再补齐其他片段；已完成片段可直接复用，切换预取目标会保留已经完成的分段。已就绪的续读服务接手当前片段时，让原生播放器先读已缓存的前缀，再按 Range 请求剩余字节；无前缀或续读服务未就绪时直接打开原地址。当前段完整缓冲后才继续预取其他实录；操作和前台加载会中止后台传输；全页加载状态及字体不作为预取的通行条件。简化版只预取实际展示的素材。
3. **媒体格式与 `dist/` 体积边界**：
   - 贴图/图标/舰影/武器一律**无损 WebP**；背景/封面/行星/星云一律**高质量 WebP**（仅保留 `polaris/faction/crest.png` 与 `templars/cover/layers/cross.png`）；字体一律**子集化 WOFF2**；
   - 实机录像一律交付**原生 2K60（`2560×1440`）VP9 WebM + 2K WebP 首帧封面**（详见 [docs/VIDEO_SPEC.md](docs/VIDEO_SPEC.md)）；
   - `.mp4` 母版统一留档在 `web/masters/`。
4. **实录清单和缓存**：各站 `src/<mod>/reels.json` 提供章节顺序及默认片段；生产构建按文件内容命名视频与封面，播放器和预取使用同一地址。

## 网页字体

- 总入口与各展页共用 `src/core/fonts.css`，中文用思源宋体、思源黑体的站内子集，拉丁字、等宽字和装饰数字各用发布包字体。总入口使用单独的小型导航字库，圣殿另用 Cinzel 和 Uncial Antiqua。北极星章首的 `200` 使用思源宋体 ExtraLight 字形，正文的 `300` 使用 Light 字形。
- `python -B web/scripts/prepare_fonts.py --dry-run` 校验上游输入及站内字形覆盖；移除 `--dry-run` 输出至 `web/public/fonts/`。生成需要 FontTools 和 Brotli，浏览器与发布构建直接使用仓内的 WOFF2，不访问上游字体服务。
- Chromium 发布验收比较实际渲染字族及站内 WOFF2 请求，在禁用系统本地字体匹配的条件下执行。

## 部署与发布（GitHub Pages）

- `Verify and Deploy Pages` 使用 `Build and Verify` 和 `Publish to GitHub Pages` 两个任务。浏览器日志用 `[global]`、`[shared/<站点>]`、`[site/<站点>]` 标明用例范围，并列出耗时。
- 两站整页预取用例通过原指纹地址返回仓库内的短测试片，验证轮换、远端续跑、让路续传和播放复用；实际发布素材仍做文件、媒体规格与播放验收。
- 推送到 `main` 后，[.github/workflows/pages.yml](../.github/workflows/pages.yml) 用 Pages 的实际前缀构建并写入 `dist/.nojekyll`。`npm run verify` 验收同一份 `dist` 的入口、素材、视频规格与 Chromium 操作（含桌面、平板、触屏竖屏和矮横屏），通过后才清理旧产物、上传并发布。
- 本地以同一前缀运行 `npm --prefix web run build -- --base /StarsectorModShowcase/`，再运行 `npm --prefix web run verify -- --base /StarsectorModShowcase/` 可复现发布验收；相对路径预览使用 `./`。

## 已知兼容与降级策略

- **移动端窄屏 / 无 WebGL2**：圣殿页自动切换 `body.simple` 简化版（展示三张静态晶格 WebP 与完整文案）；两站均尊重系统 `prefers-reduced-motion`（`src/core/support.js`）。
- **音频格式**：音效沿用 Mod 原版 `.ogg`，部分旧版 Safari 可能无法解码；所有音频播放均为渐进增强且吞掉未交互时的 `play()` 拒绝异常，不影响页面交互。
