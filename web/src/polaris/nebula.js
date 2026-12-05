// 无穷远深空星云景深舞台（position: fixed）
// 星云不再绑在章节文档流里 1:1 随文字滚走，而是在最底层固定视口中以极微视差（~5% 位移 + 1.00→1.06 缓推缩放）
// 随滚动在各章之间平滑交叉溶解，并在留白区/实录区自动淡隐，还原真实深空舷窗的纵深感。
import { clamp01 } from "../core/timeline.js";

function smoothstep(x) {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}

/** 梯形包络曲线：p 在 [in0, in1] 淡入、[in1, out0] 保持峰值、[out0, out1] 淡出 */
function envelope(p, in0, in1, out0, out1) {
  if (p <= in0 || p >= out1) return 0;
  if (p < in1) return smoothstep((p - in0) / Math.max(1e-4, in1 - in0));
  if (p > out0) return 1 - smoothstep((p - out0) / Math.max(1e-4, out1 - out0));
  return 1;
}

export class NebulaStage {
  constructor(root, { reducedMotion = false } = {}) {
    this.root = root;
    this.reducedMotion = reducedMotion;
    this.layers = new Map();
    for (const el of root.querySelectorAll("[data-neb]")) {
      const id = el.dataset.neb;
      const bg = el.dataset.bg || "";
      const layer = {
        id,
        el,
        bg,
        bgLoaded: false,
        curOp: 0,
        tgtOp: 0,
        curY: 0,
        tgtY: 0,
        curScale: 1,
        tgtScale: 1,
        paintedOpacity: "0",
        paintedTransform: "",
      };
      this.layers.set(id, layer);
      if (id === "cover") this.ensureBg(layer);
    }
    this.zones = [];
    this.layoutDirty = true;
    this.targetsDirty = true;
    this.lastScroll = -1;
    this.viewportHeight = 0;
    this.coverIntroOp = 0; // 由封面开场时间轴驱动（0 → 0.42）
    this.coverIntroScale = 1.06;
    this.manual = false;
  }

  /** 按需挂载该星云层的背景图，避免首屏并发下载全部深空星云（用 document.baseURI 解析绝对地址，避免被打包 CSS 路径偏移） */
  ensureBg(L) {
    if (!L || L.bgLoaded || !L.bg) return;
    L.bgLoaded = true;
    const abs = new URL(L.bg, document.baseURI).href;
    L.el.style.setProperty("--nb-img", `url("${abs}")`);
  }

  /** 章节尺寸变化也会推移后文，在下一帧统一重测各区间。 */
  setZones(zones, main) {
    this.zones = zones;
    const resize = new ResizeObserver(() => this.invalidateLayout());
    const observed = new Set([main, ...main.children, ...zones.map(({ el }) => el)]);
    for (const el of observed) resize.observe(el, { box: "border-box" });
    window.addEventListener("resize", () => this.invalidateLayout());
    this.invalidateLayout();
  }

  invalidateLayout() {
    this.layoutDirty = true;
  }

  measureZones(sy, vh) {
    for (const zone of this.zones) {
      const rect = zone.el.getBoundingClientRect();
      zone.top = rect.top + sy;
      zone.height = Math.max(1, rect.height);
    }
    this.viewportHeight = vh;
    this.layoutDirty = false;
    this.targetsDirty = true;
  }

  /** 封面开场动画期由 ArmillaryCover 同步封面星云的入场淡入与微缩 */
  setCoverIntro(op, scale = 1) {
    this.coverIntroOp = op;
    this.coverIntroScale = scale;
    this.targetsDirty = true;
  }

  /** 按当前滚动高度计算每层星云的目标透明度、极微纵向漂移与微距推进缩放 */
  updateFromScroll(sy) {
    if (this.manual) return;
    const vh = window.innerHeight || 900;
    if (this.layoutDirty || vh !== this.viewportHeight) this.measureZones(sy, vh);
    if (!this.targetsDirty && sy === this.lastScroll) return;
    this.targetsDirty = false;
    this.lastScroll = sy;

    // 默认全部归零，再由命中的章节区间写入目标
    for (const L of this.layers.values()) {
      L.tgtOp = 0;
      L.tgtY = 0;
      L.tgtScale = 1;
    }

    for (const z of this.zones) {
      const L = this.layers.get(z.id);
      const { top, height: h } = z;

      if (z.mode === "cover") {
        // 封面星云：开场淡入 → 滚动离开封面时从容推进并与下一章平滑交叉溶解
        const exitP = clamp01(sy / Math.max(1, h));
        const k = smoothstep(clamp01((exitP - 0.14) / 0.86));
        L.tgtOp = this.coverIntroOp * (1 - k);
        L.tgtY = -exitP * 26;
        L.tgtScale = this.coverIntroScale + k * 0.06;
        continue;
      }

      // 常规章节进度：p=0 表示章节顶部刚到达视口底部，p=1 表示章节底部离开视口顶部
      const p = (sy + vh - top) / (h + vh);
      if (p > -0.4 && p < 1.35) this.ensureBg(L);
      const env = envelope(p, z.in0, z.in1, z.out0, z.out1);
      if (env > L.tgtOp / Math.max(1e-4, z.maxOp)) {
        L.tgtOp = env * z.maxOp;
        const driftP = clamp01((p - z.in0) / Math.max(1e-4, z.out1 - z.in0));
        L.tgtY = this.reducedMotion ? 0 : (0.5 - driftP) * (z.drift ?? 34);
        L.tgtScale = this.reducedMotion ? 1.02 : 1.00 + driftP * (z.zoom ?? 0.055);
      }
    }
  }

  /** 无头截图模式：立刻将指定星云层定格在目标状态 */
  setStatic(id, { opacity = 0, y = 0, scale = 1.02 } = {}) {
    this.manual = true;
    for (const L of this.layers.values()) {
      const hit = L.id === id;
      if (hit) this.ensureBg(L);
      L.curOp = L.tgtOp = hit ? opacity : 0;
      L.curY = L.tgtY = hit ? y : 0;
      L.curScale = L.tgtScale = hit ? scale : 1;
      this.paintLayer(L);
    }
  }

  paintLayer(L) {
    const opacity = L.curOp <= 0.002 ? "0" : L.curOp.toFixed(4);
    if (opacity !== L.paintedOpacity) {
      const visible = opacity !== "0";
      if (visible !== (L.paintedOpacity !== "0")) L.el.classList.toggle("is-visible", visible);
      L.el.style.opacity = opacity;
      L.paintedOpacity = opacity;
    }
    if (opacity === "0") return;
    const transform = `translate3d(0, ${L.curY.toFixed(2)}px, 0) scale(${L.curScale.toFixed(4)})`;
    if (transform !== L.paintedTransform) {
      L.el.style.transform = transform;
      L.paintedTransform = transform;
    }
  }

  frame(dt) {
    if (this.manual) return;
    const damp = dt <= 0 ? 1 : 1 - Math.exp(-dt * 2.4);
    for (const L of this.layers.values()) {
      L.curOp += (L.tgtOp - L.curOp) * damp;
      L.curY += (L.tgtY - L.curY) * damp;
      L.curScale += (L.tgtScale - L.curScale) * damp;
      this.paintLayer(L);
    }
  }
}
