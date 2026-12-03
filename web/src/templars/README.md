# web/src/templars/ · 圣殿骑士团展示站

圣殿骑士团 Continued（Templars）四节叙事与交互展示页源码。入口 HTML 为 `web/templars/index.html`，静态资源位于 `web/public/templars/`。

## 模块地图

```text
web/src/templars/
├── main.js                # 首屏核心：复用 posters/templars/src/av.css、KV 动画、纸面线束、编辑部显影与按章动态加载
├── kv.js                  # 封面分层开场（含内联 cross.json 裁切坐标）与视差推进
├── paper.js               # 信纸背景线束（沿用 posters/templars 纸面语言）
├── reveal.js              # 自然滚读档案入场与武器带交互
├── hulls.js               # 6 艘主力/护航舰纯元数据（id / name / title）
├── style.css              # 展示站专用布局与动效样式
├── sections/
│   ├── contact.js         # Ⅰ 接触 · 舰级识别：6 段 2K 实录舞台 + 音效卡点 CUES
│   ├── engage.js          # Ⅱ 交火 · 核心特质与军备：4 段帕拉丁大型武器 2K 实录 + 音效卡点 CUES
│   ├── lattice.js         # Ⅲ 包围 · 晶格护盾矩阵：WebGL 实时模拟控制与来袭火力切换
│   └── crusade.js         # Ⅳ 圣战 · 战略态势：视差展幅与牧师/教皇剪影
└── lattice/               # 晶格护盾与亚瑟之盾 Three.js / GLSL 实时模拟（仅 lattice 节按需加载）
    ├── sim.js             # 数值模拟，常数与公式对照 Mod 源码 TEM_LatticeShield / TEM_LatticeShieldCollector / TEM_PriwenBurstStats
    ├── shaders.js         # 晶格遮罩与命中照明，移植自 tem_lattice_shield_mask.frag / tem_lattice_shield.frag
    ├── priwen.js          # 亚瑟之盾充能与爆发特效，逐项对照 TEM_PriwenBurstStats.apply()
    ├── sprites.js         # 带贴图加法精灵（对应 TEM_BoxBasedUtils.addSingleParticle）
    └── scene.js / fx.js   # Three.js 场景渲染、弹丸、粒子与电弧
```

## 关键跨线依赖与架构约束

1. **直接复用静态长图样式表**：`main.js` 顶部 `import "../../../posters/templars/src/av.css"`，确保纸面档案排版与长图版完全一致；`web/vite.config.js` 依赖 `server.fs.allow: [".."]` 允许跨出 `web/` 目录读取该文件。
2. **`contact` 节零 Three.js 依赖**：`contact.js` 与 `engage.js` 一样纯走 `core/reel.js` 播放 2K60 实录（已彻底移除早期无实录时的手绘模拟回退），Three.js 仅在用户滚近 `lattice` 节时才通过 `lattice/scene.js` 动态加载。
3. **10 段实录音效卡点（`CUES`）校准规范**：
   - 交付视频均无音轨，音效由 `Reel.tick()` 在 `contact.js`（6 段舰船系统）与 `engage.js`（4 段大型武器）的 `CUES` 时间点触发；
   - **每次重录任意一段圣殿视频后，必须按 0.05–0.1 秒精度抽帧核对并更新对应 `CUES` 数组**，否则充能/开火/爆炸音效会明显错拍。
4. **封面分层坐标**：`kv.js` 内联了 `posters/templars/assets/cover/layers/cross.json` 的裁切框，避免首屏额外发起 JSON 请求；若重新跑 `posters/templars/tools/make_cover.py` 改变了十字位置，需同步更新 `kv.js`。

## 调试与截图 URL 参数

| 参数示例 | 作用 |
|---|---|
| `?s=lattice&at=0.4` | 跳过前序章节，直接挂载目标节并滚至 40% 进度 |
| `?s=lattice&at=0.62&capture&full&warm=1.15` | 截图定格模式：满载激发亚瑟之盾后 0.1 秒定格 |
| `?s=lattice&at=0.62&capture&flux=0.6&warm=0.9` | 截图定格模式：预设 60% 硬幅能，预跑 0.9 秒后定格 |
| `?s=contact&ship=tem_martyr&at=0.5&capture` | 固定视口展示指定舰船实录舞台 |
| `?s=kv&t=2.1` / `?s=kv&p=0.52` | 定格开场 KV 指定时间点或滚出进度 |
| `?s=overview&capture` / `?s=engage-dossier&y=600&capture` | 静态档案页定格截图 |

## `lattice/` 模拟已知边界

- 亚瑟之盾爆发不对外部敌舰计算伤害、电磁弧与推力（舞台中无敌舰实体）；
- Mod 中的 GraphicsLib `StandardLight` 用舰体剪影叠加近似，BoxUtil `FlareEntity` 镜头光斑用程序光带近似。
