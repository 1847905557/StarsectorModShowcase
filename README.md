# Starsector Mod 详情页

每个 Mod 一个目录，各自生成一张 1080px 宽的长图详情页，打包成单文件 HTML，在浏览器里分段导出图片。

- `PolarisShowcase/`：北极星之首（Polaris Prime）。
- `TemplarsShowcase/`：圣殿骑士团 Continued（Templars）。
- `common/`：两个项目共用的部分。
  - `bundle.py`：打包，把 `src/` 下的页面连同 CSS、JS、图片、字体内联成一个 HTML。各项目的 `tools/build.py` 只写输出文件名。
  - `export.js`：页面里的导出工具栏、目录和分段导出逻辑。页面在 `--bg0` 里给导出底色。
  - `vendor/modern-screenshot.umd.js`：modern-screenshot 4.7.0（MIT），负责 DOM 转图片。
  - `archive.py`：存一份可独立打开的完整版本到 `<项目>/versions/<名称>/`，带一份 `common/`。
  - `edge.py`：Edge 无头模式的截图与取 DOM，每次用独立的临时配置目录。

页面里引用共用文件写成 `../../common/...`。具体流程见各项目的 README。

- `web/`：部署到 GitHub Pages（<https://1847905557.github.io/StarsectorModShowcase/>）的沉浸式演示站，见 `web/README.md`。

## git

- 改动用 git 记录。
- 不进 git：`versions/`（完整版本存档，留在磁盘上）、`dist/`（打包产物，`python -I tools/build.py` 重新生成）、`comps/` 下的截图、`__pycache__`。
