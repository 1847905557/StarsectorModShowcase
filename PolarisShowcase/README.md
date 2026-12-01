# 北极星之首 · 详情页

## 目录

- `src/`：页面源文件。`index.html` 由 `tools/gen_full.py` 生成；样式是 `v2.css`、`full.css`、`redzone.css`，受限区 HTML 在 `parts/redzone.html`。
- `assets/`：从 Mod 复制并预处理过的素材，由脚本生成，不要手改。`assets/shots/` 例外，放实机截图。
- `tools/gen_full.py`：生成完整版 `src/index.html`，见下文「完整版（v3 起）」。
- `tools/gen_v2.py`、`tools/v2geom.py`：样张生成脚本与线艺几何，`gen_full.py` 复用其中的封面、舰船队列和天青素公开部分。
- `tools/gen_fleet.py`、`tools/gen_blocks.py`、`tools/gen_arsenal.py`、`tools/calc_index.py`：v1 的区块生成脚本。现在只作为数据来源被 `gen_full.py` / `gen_v2.py` 导入（舰船名单、点名、指数、武器系列）；v1 的区块标记已不在页面里，不要再单独运行。
- `tools/prepare_assets.py`：从 Mod 目录重新生成 `assets/`。`tools/make_nebula.py`：生成星云贴片与整页星云场。
- `tools/build.py`：打包成单文件 `dist/北极星之首_详情页.html`。打包逻辑、导出脚本和 modern-screenshot 在仓库根目录的 `common/`。

## 流程

```
python -I tools/prepare_assets.py "D:/MyItems/Starsector/mods/Polaris_Prime"   # Mod 素材有更新时才需要
python -I tools/make_nebula.py   # 星云有变时
python -I tools/gen_full.py      # 生成 src/index.html
python -I tools/build.py
```

1. 双击 `dist/北极星之首_详情页.html`。
2. 在右上角工具栏里点「导出全部切片」，或者把鼠标移到某一段上，点「导出此段」。

不要直接用浏览器打开 `src/index.html` 来导出。在 file:// 下浏览器不允许脚本读取本地图片，导出会失败。

## 切片规则

- 每个 `<section class="slice" data-name="…">` 导出一组图片，文件名是「编号_本节大标题」，编号取 `data-name` 的前缀，与目录一致（如 `00_北极星之首`、`03_后-决战教条`）。
- 某段的高度超过「单张最大高度」时，只在带 `data-cut` 的元素上沿切开。找不到切点才按最大高度硬切，日志里会提示。
- 勾选「显示切点」可以在页面上看到所有可切位置。

## 实机截图

截图放进 `assets/shots/`，文件名与页面里的占位框一致，缺失时打包会生成占位框并在终端提示：

- `fleet_01.jpg` 集团作战 · 战线推进（通栏）
- `fleet_02.jpg` 凌日 · 惯性投射闪现，`fleet_03.jpg` 新月 · 朔望传送门（并排）
- `flutter_01.jpg` 满层颤振电弧，`formation_01.jpg` 星辉调频器幅能网络（并排，位于「战斗特性」）

- `arsenal_01.jpg` 阵列追迹 PD（通栏），`arsenal_02.jpg` 激发管曲线弹道、`arsenal_03.jpg` 碎晶重炮碎片风暴（并排，均位于「军械」）

建议 16:9，1920×1080 或更高。


## 版本管理

改动用仓库根目录的 git 记录。需要一份可独立打开的完整存档时：`python -I tools/save_version.py v<号>_<说明>`，存到 `versions/<名称>/`，含完整 src、tools、assets、common 和打包好的 dist，旧版永不覆盖。`versions/` 不进 git。

- `v1_档案风`：第一版完整页面。
- `v2.0_样张_星界线艺`：新方向样张（封面 / 目击到的舰船们 / 天青素公开部分），由 `tools/gen_v2.py` 生成 `src/sample_v2.html`，打包：`python -I tools/build.py sample_v2.html`。
- `v2.1_样张_点名并入全家福`：点名三舰并入队列（作图圆 + 引线 + 注记），取消单独介绍区；章首、留白、超立方体收紧。

完整版固定输出为 `dist/北极星之首_详情页.html`，文件名不随版本改变；用一小节演示的样张单独命名（如 `dist/sample_v2.html`），存档时版本名带「样张」。
- `v2.2_样张_可读性`：给人读的文字分级：17px 以上宋体提亮，15px 以下改思源黑体；读物加深色晕；装饰性文字不动。
- `v2.3_样张_文字层级回正`：黑体小字改 Light 并压暗一级；宋体读物保持 Light、去掉会描粗笔画的深色晕。
- `v2.4_样张_星云贴片`：各节加稀疏的冷蓝星云贴片；封面主星云提亮。

## 星云

`python -I tools/make_nebula.py` 先从原版 `graphics/backgrounds` 和本 Mod 的 `PLSP_background.jpg` 各取一块，转成冷蓝贴片 `assets/nebula/neb_a` 到 `neb_f`，再用它们拼出一张整页连续星云场 `assets/nebula/field.jpg`（文件 540×16000，页面里显示为 1080×32000）。

- 星云场里的云沿一条蜿蜒的带状路径分布：两条周期互不成比例的正弦叠加，再加随机抖动，所以时而偏左、时而偏右、时而斜穿内容；另一条慢变化的密度曲线让有的段落几乎没有云，有的段落较浓。大小从 600 到 2500px 不等，角度和翻转随机。
- 三个纵深层，由远及近叠加：远层是与河道无关、全宽随机的深空底雾，极大、极暗、很虚；中层沿河道但偏离更远，亮度是近层的 0.3 到 0.55，稍虚；近层是 v2.8 的亮度（"较亮"基线），约占河中云块的 50%。
- 不再逐节摆放。每节放一个 `<div class="field">`，页面脚本按该节在整页里的纵向位置取星云场对应的一段，所以相邻两节天然连续，没有接缝。
- 改了章节高度不用管，位置在页面加载时自动重算；改分布规律就改 `make_nebula.py` 里的 `river_x` / `density` 和种子，重新运行。
- 星场每节一张独立的 `stars_<节>.svg`（`STARS` 里给不同种子），疏密不均，不平铺。
- 做完整版时，所有正文章节都放 `.field`，星云自然覆盖全页。
- `v2.8_样张_整页连续星云场`：撤掉逐节摆放的星云，改为一张整页连续星云场，各节取对应一段。
- `v2.9_样张_星云分层`：星云场分远、中、近三层，近层保持 v2.8 亮度，其余变暗变虚。
- `v2.10_样张_近层50`：近层比例从 40% 提到 50%。

## 完整版（v3 起）

```
python -I tools/make_nebula.py   # 星云有变时
python -I tools/gen_full.py      # 生成 src/index.html（不要手改）
python -I tools/build.py         # 打包为 dist/北极星之首_详情页.html（文件名固定）
```

- `tools/gen_full.py` 组装全部 11 节，复用 `gen_v2.py` 的封面、舰船队列与天青素公开部分；各章节的线艺（双曲线轨道、星图雷达、弹道线符、颤振螺线、星系图、特质星座、光晕弧、星轨）都在这里生成。
- 样式：`src/v2.css`（基础与样张三节）、`src/full.css`（其余章节）、`src/redzone.css`（天青石受限区，v1 原样沿用）。
- 受限区 HTML 在 `src/parts/redzone.html`，原样插在天青素公开部分之后。
- 每节星场 `assets/v2/stars_<节>.svg`，种子见 `gen_full.py` 的 `STARS`。
- `data-name` 固定为 `00_封面` 到 `10_致谢`；导出文件名取本节大标题，封面导出为 `00_北极星之首`。

- `v3.0_完整版_星界线艺`：第一版完整篇幅。- `v3.1_完整版_台词圆弧与星系图接缝`：学院四段、学员三段台词改为沿一条圆弧排列；Triglav 星系图上沿淡入，恒星辉光改为整节渐变，消除截断。
- `v3.2_完整版_学院台词并栏与接缝`：学院删前两段、台词移入左栏、删「主动调频」一条；核心特质去光晕；学员台词收紧；GREAT 居中单行；受限区底色改为真实元素遮罩渐隐；撤掉旧的逐节星云渐变，十处接缝亮度差均在 0.3 以内。

## 手动改文字

1. 用任意文本编辑器打开 `src/index.html`，直接改文字，保存。
2. 想看效果：运行 `python -I tools/build.py`，打开 `dist/北极星之首_详情页.html`。build 只打包，不会覆盖 `src/index.html`。
3. 改完告诉 Claude「同步回去」。Claude 会对比 `src/index.html` 和上次生成的快照 `src/.generated_index.html`，把每处改动写回对应的脚本或 `src/parts/redzone.html`。

保护：`src/index.html` 有尚未同步的手改时，`gen_full.py` 会拒绝运行，不会覆盖你的修改。确认要丢弃手改时才加 `--force`。- `v3.4_完整版_同步手改`：同步 19 处手改文字；控制台起即逐渐压暗；修复射流弹道线符不显示。
- `v3.5_完整版_封面进动与删注`：封面徽记旁的外旋轮线（像电话线）换成拱点进动的同焦点椭圆；删去 Triglav 底部注释。
- `v3.6_完整版_圈选真空星`：巡洋舰行圈选真空星（文案删节自原文），点名编号改为 Ⅰ 凌日 / Ⅱ 真空星 / Ⅲ 光行差 / Ⅳ 新月。
- `v3.7_完整版_星云场加长`：页面总高 24791px 已超出星云场的 24000px，致谢底部露出星云场边界；星云场加长到 32000px，致谢底部淡出。页面再变长超过 32000px 时，把 `make_nebula.py` 的 `FIELD_H` 和 `v2.css` 里的 `1080px 32000px` 一起调大。
