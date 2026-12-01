# 演示站（沉浸式预览）

部署到 GitHub Pages 的网页版。和静态长图共用素材与数据，叙事和版式单独设计。Vite + three.js + GSAP ScrollTrigger + Lenis。

## 开发

```
cd web
npm install
npm run dev        # http://localhost:5173/
npm run build      # 输出到 web/dist/，可直接部署
```

Mod 素材有更新时重新复制（素材要进仓库，因为线上构建拿不到本机的 Mod 目录）：

```
python -I web/tools/prepare_templars.py "D:/MyItems/Starsector/mods/Templars" "D:/MyItems/Starsector/starsector-core"
```

粒子和爆炸贴图（`public/templars/fx/`）取自原版 `starsector-core/graphics/fx`。

## 目录

- `index.html`：站点首页，列出各个 Mod。
- `templars/index.html`：圣殿骑士团页面。素材在 `public/templars/`，构建后与页面同目录，代码里用相对路径引用。
- `src/core/`：各页面共用的滚动、音效、设备判断。
- `src/templars/lattice/`：「晶格护盾矩阵」一节。
  - `sim.js`：数值模拟。常数和公式取自 Mod 源码 `TEM_LatticeShield`、`TEM_LatticeShieldCollector`、`TEM_PriwenBurstStats`，舰船为十字军。
  - `shaders.js`：晶格遮罩与命中照明，移植自 Mod 的 `tem_lattice_shield_mask.frag`、`tem_lattice_shield.frag`。
  - `priwen.js`：亚瑟之盾的画面，逐项对照 `TEM_PriwenBurstStats.apply()`：充能时的透明度、残影、粒子、电弧，爆发时的爆炸、大光晕、镜头光斑、高速粒子、弹丸反弹、强光、画面扭曲。
  - `sprites.js`：带贴图的加法精灵（对应 `TEM_BoxBasedUtils.addSingleParticle`）。
  - `scene.js`、`fx.js`：渲染、弹丸、粒子、电弧。

## 检查用参数

- `?at=0.4`：打开后直接滚到本节 40% 处。
- `?capture&at=0.62&full&warm=1.15`：满载激发后 0.1 秒定格。
- `?capture&at=0.62&flux=0.6&warm=0.9`：不滚动，舞台固定在视口；预设幅能 60%，先模拟 0.9 秒再定格。用 Edge 无头截图检查画面时用（`common/edge.py`）。

## 已知限制

- 音效是 Mod 原版的 ogg，Safari 可能无法播放。
- 手机（触屏且屏幕窄）和不支持 WebGL2 的浏览器显示简化版：三张静态示意图加说明。
- 亚瑟之盾对敌舰的伤害、电磁弧和推力没有模拟（画面里没有敌舰）。光照（GraphicsLib StandardLight）用舰体剪影叠加近似，镜头光斑（BoxUtil FlareEntity）用程序生成的光带近似。
