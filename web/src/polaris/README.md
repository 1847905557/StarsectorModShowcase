# web/src/polaris/ · 北极星之首展示站

北极星之首（Polaris Prime）十章星界线艺交互展示页源码。入口 HTML 为 `web/polaris/index.html`，静态资源位于 `web/public/polaris/`。

## 模块地图

| 文件 | 职责与对应章节 |
|---|---|
| `main.js` | 首屏核心编排：开场星场/星云/浑仪、全站章节标尺、音频切换、按章动态 `import()` 调度 |
| `starfield.js` / `nebula.js` / `armillary.js` | 首屏深空背景、冷蓝星云场与 3D 实时投影浑仪（几何参数对齐 `posters/polaris/tools/render/geometry.py`） |
| `arrival.js` | **Ⅰ 来者**：双曲线轨道入场动效 |
| `fleet.js` | **Ⅱ 目击到的舰船们**：5 道同心行星地平线弧 + 30 舰真实比例交互点选 + 3 段 2K 实录舞台（`fleet_01~03`） |
| `sections_mid.js` | **Ⅲ 后-决战教条**（五轴星图雷达，数值对齐 `posters/polaris/tools/data/doctrine.py`）、**Ⅳ 炮口与发射台**（8 大武器系列 + 3 段实录 `arsenal_01~03`）、**Ⅴ 浸染至蓝**（颤振三步螺线 + 幅能星座网 + 2 段实录 `flutter_01` / `formation_01`） |
| `sections_lore.js` | **Ⅵ–Ⅷ**：Triglav 恒星系轨道图（顺序对齐 `posters/polaris/tools/generate.py`）、7×7 星座特质树、北天极学院与历史叙事 |
| `celestine.js` | **Ⅸ 天青素**（公开部分 + 超立方体交互 + 向受限区下潜过渡） |
| `breach.js` / `gl-horror.js` / `abyss-stage.js` / `terminal.js` | **天青石受限区**：封锁崩坏 WebGL 畸变、深渊舞台与受限终端交互 |
| `audio.js` | 站点环境音与交互合成音效（含 Mod 原版 `PLSP_starsystem_music.ogg`、`PLSC_celestite_interaction.ogg`） |
| `style.css` | 北极星站全量样式 |
| `reels.json` | 实录章节顺序与默认片段，播放器和后台预取共用 |
| `data/{fleet,arsenal,perks}.json` | 由 `web/scripts/prepare_polaris.py` 自动生成的结构化数据，勿手改 |

## 8 段 2K 实机录像映射

统一由 `web/src/core/reel.js` 驱动，素材位于 `web/public/polaris/video/<id>.webm` 与 `<id>.webp`，拍摄标准与 Mod 源码核对见 [../../docs/VIDEO_SPEC.md](../../docs/VIDEO_SPEC.md)：

| 视频 ID | 挂载模块 | 展示主题 | 主角舰 / 核心机制 |
|---|---|---|---|
| `fleet_01` | `fleet.js` | 天极之下 · 战线推进 | 谱斑支点 + 光谱/光行差/光斑纯战线 + `PLSP_shell_area` 护盾壳层 |
| `fleet_02` | `fleet.js` | 凌日 · 惯性投射闪现 | `PLSP_transit` + `PLSP_displacer` 跨带插后 |
| `fleet_03` | `fleet.js` | 新月 · 朔望传送门 | `PLSP_crescent` + `PLSP_transient_portal` 远端绕切 |
| `arsenal_01` | `sections_mid.js` | 追迹 · 阵列追迹 PD | 天轴 `PLSP_axis` + `PLSP_tracker_l` 清防空转反舰 |
| `arsenal_02` | `sections_mid.js` | 激发管 · 曲线弹道 | 光谱 `PLSP_spectrum` + `PLSP_expander_l` 6 发直击裸甲拓扑爆发 |
| `arsenal_03` | `sections_mid.js` | 碎晶 · 碎片风暴 | 光锥 `PLSP_lightcone` + `PLSP_crystal_l` 6 枚二次溅射 + 碎晶星云 |
| `flutter_01` | `sections_mid.js` | 晶格颤振 · 颤振崩解 | 子午线 `PLSP_meridian` + 冲击枪染蓝 + `PLSP_phonon_l` 崩解十字星爆 |
| `formation_01` | `sections_mid.js` | 幅能网络 · 星辉调频器 | 光谱主输出 + 光行差×2 + 象限×2 软幅能多级分流网络 |

## 维护注意事项

1. **严禁手改 `data/*.json`**：舰船、武器与特质树数据由 `web/scripts/prepare_polaris.py` 生成；学院的网页编排与文案来源是 `web/scripts/polaris-academy.json`。修改对应上游后重跑脚本。
2. **命名与设定细节**：
   - `fleet.js` 中 `SHIP_REEL_MAP` 若需调整点名舰直达录像按钮，注意 Mod 中新月-级的真实船体 ID 为 `PLSP_crescent`（页面旧代码里曾用别名 `PLSP_newmoon`，改动时以 `data/fleet.json` 里的 `id` 为准）；
   - `PLSP_phonon_s/m/l` 中文名已统一同步为「谐振冲击枪 / 多频冲击枪 / 崩解冲击枪」。
3. **动态拆包约束**：新增章节脚本时必须在 `main.js` 中走懒加载 `import()`，切勿在 `main.js` 顶层引入 `sections_mid.js`、`sections_lore.js`、`celestine.js` 或 `breach.js` 等重模块。
4. **已知待拆分项**：`breach.js`、`sections_mid.js`、`abyss-stage.js` 与 `style.css` 当前体量较大，后续若做功能迭代建议按章节独立拆子模块。
