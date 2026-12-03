# posters/ · 静态长图详情页产品线

本目录管理面向论坛发帖的 1080px 宽静态长图详情页。每个 Mod 一个子目录，通过 Python 脚本生成/打包为单文件 HTML，在浏览器内分段导出高质量 PNG/JPEG。

## 目录结构

```text
posters/
├── shared/          # 长图线专用共享模块（不服务于 web/）
│   ├── bundle.py    # 单文件 HTML 打包器：内联 CSS、JS、图片、字体（data URI）
│   ├── export.js    # 浏览器端导出工具栏、目录导航与语义切片导出
│   ├── archive.py   # 将当前完整状态归档到 posters/<mod>/versions/<名称>/
│   ├── edge.py      # Edge 无头模式封装（每次使用独立临时配置目录）
│   └── vendor/      # modern-screenshot 4.7.0 (MIT) DOM 转图库
├── polaris/         # 北极星之首长图（见 posters/polaris/README.md）
└── templars/        # 圣殿骑士团长图（见 posters/templars/README.md）
```

## 通用构建与导出流程

在对应 Mod 子目录（`posters/polaris/` 或 `posters/templars/`）下执行：

```bash
python -I tools/build.py                   # 输出单文件 dist/<中文名>_详情页.html
python -I tools/save_version.py vX.Y_说明   # 可选：存一份可离线独立重建的完整本地存档
```

导出图片步骤：
1. 双击打开 `dist/<中文名>_详情页.html`（已全量内联为 data URI）。
2. 使用右上角工具栏选择格式（JPEG/PNG）、质量、倍率（建议 2×）与单张最大高度，点击「导出全部切片」或悬停单节点击「导出此段」。

## 硬规范与注意事项

- **禁止直接打开 `src/index.html` 导出**：`file://` 协议下浏览器跨域策略会阻止 `modern-screenshot` 读取本地图片，导出必然失败；必须打开 `tools/build.py` 生成的 `dist/*.html`。
- **`shared/` 路径解析约定**：页面源码中统一用 `../../shared/...` 引用 `export.js` 与 `modern-screenshot.umd.js`。`bundle.py` 内置路径回退（同时兼容旧存档里的 `common/`），确保 `versions/` 内的独立快照仍可脱离仓库重新打包。
- **语义切片规则**：
  - 每个 `<section class="slice" data-name="编号_标题">` 导出为一组图片，文件名前缀取自 `data-name` 与本节大标题；
  - 单节高度超过「单张最大高度」时，仅在带 `data-cut` 属性的元素顶部切开；找不到切点才会触发硬切并在导出日志中警告（可勾选工具栏「显示切点」预览）；
  - 导出图片底色由 CSS 变量 `--bg0` 提供（`shared/export.js` 读取）。
- **缺失截图占位机制**：`bundle.py` 检测到 `<img>` 指向不存在的本地实机截图时，会自动替换为 `.shot-ph` 占位框并在终端打印缺失路径，不会中断打包。
- **Python 安全模式**：所有脚本均用 `python -I` 运行，避免受用户全局环境变量或当前目录杂包干扰。
