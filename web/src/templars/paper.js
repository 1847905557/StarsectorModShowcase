// 信纸：沿用静态详情页的纸面语言（TemplarsShowcase/src/style.css、tools/make_bg.py）
//   · 深青黑底 + 纸纹颗粒，两侧纸边压暗
//   · 背景线束：只走竖线与 45° 斜线；左侧三线一束、右侧主线 + 细伴线；颜色按 make_bg.py 压暗
//   · 开合：纸沿一道旗帜式折线（静态页 .lip 的形状）上下分开，露出战场；合上时再拼回
// 线束按视口实际像素生成，45° 不会被拉伸。

const BG = [3, 10, 11];
const DIM = 0.55; // make_bg.py：与底色的亮度差只留 55%
const opaque = (c, op) => c.map((v, i) => Math.round(BG[i] + (v * op + BG[i] * (1 - op) - BG[i]) * DIM));
const rgb = (c) => `rgb(${c.join(",")})`;
// make_bg.py 的配色：RED_* 实为暗青（名称沿用），CYN_* 偏青
const A_STROKES = [[-30, 16, opaque([20, 70, 72], 0.6)], [0, 9, opaque([30, 92, 92], 0.5)], [26, 5, opaque([58, 128, 126], 0.4)]];
const R_STROKES = [[0, 13, opaque([18, 58, 64], 0.52)], [24, 5, opaque([40, 104, 108], 0.42)]];

/** 折线的真垂直偏移（转角取斜接点）：make_bg.py offset() 的移植 */
function offset(pts, d) {
  const ns = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0);
    ns.push([(y1 - y0) / L, -(x1 - x0) / L]);
  }
  const out = [[pts[0][0] + d * ns[0][0], pts[0][1] + d * ns[0][1]]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = ns[i - 1], b = ns[i], k = 1 + a[0] * b[0] + a[1] * b[1];
    out.push([pts[i][0] + (d * (a[0] + b[0])) / k, pts[i][1] + (d * (a[1] + b[1])) / k]);
  }
  const n = ns[ns.length - 1], last = pts[pts.length - 1];
  out.push([last[0] + d * n[0], last[1] + d * n[1]]);
  return out;
}

const path = (pts) => "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L");

/**
 * 一屏高的线束。静态页的线在 1080 版心里走 x≈150 与 x≈930；视口比版心宽时，线移到版心两侧的留白里，
 * 不压住条目的十字与竖轴。每条线在一屏内折出去再折回来，上下两端 x 相同：
 * 开场、舞台、收尾上下相接（以及一屏以上的纵向平铺）时线是连续的。
 * jogA / jogR 为 [折出, 折回] 所在高度（0–1）。
 */
export function linesSVG(w, h, { jogA = [0.36, 0.7], jogR = [0.2, 0.52] } = {}) {
  const colW = Math.min(1080, w), col0 = (w - colW) / 2, k = colW / 1080;
  const margin = col0 * 0.55 + 60 * k;
  const jog = (x0, x1, [t1, t2]) => {
    const d = Math.abs(x1 - x0), y1 = h * t1, y2 = h * t2;
    return [[x0, -40], [x0, y1], [x1, y1 + d], [x1, y2], [x0, y2 + d], [x0, h + 40]];
  };
  const A = jog(margin, margin + 50 * k, jogA), R = jog(w - margin, w - margin - 30 * k, jogR);
  let s = "";
  for (const [d, width, c] of A_STROKES) s += `<path d="${path(offset(A, d * k))}" stroke="${rgb(c)}" stroke-width="${width * k}"/>`;
  for (const [d, width, c] of R_STROKES) s += `<path d="${path(offset(R, d * k))}" stroke="${rgb(c)}" stroke-width="${width * k}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<g fill="none" stroke-linejoin="miter">${s}</g></svg>`;
}

export const linesURL = (w, h) => `url("data:image/svg+xml;utf8,${encodeURIComponent(linesSVG(w, h))}")`;

/** 开场、收尾等整屏纸面：线束按视口生成，挂在根元素上 */
export function paintPageLines() {
  document.documentElement.style.setProperty("--paper-lines", linesURL(window.innerWidth, window.innerHeight));
}

/** 开合用的折缝：静态页 .lip 的旗帜折线（1080 宽：150 / 170 / 410 / 430 / 650 / 670 / 910 / 930）按视口横向铺开 */
export function seamPoints(w, y, depth = 12) {
  const xs = [150, 170, 410, 430, 650, 670, 910, 930].map((v) => (v / 1080) * w);
  const up = y - depth / 2, dn = y + depth / 2;
  return [[0, up], [xs[0], up], [xs[1], dn], [xs[2], dn], [xs[3], up], [xs[4], up], [xs[5], dn], [xs[6], dn], [xs[7], up], [w, up]];
}

export class Paper {
  /** @param {HTMLElement} root .paper 容器，内含 .half.top / .half.bot / svg.seam */
  constructor(root) {
    this.root = root;
    this.top = root.querySelector(".half.top");
    this.bot = root.querySelector(".half.bot");
    this.seamTop = root.querySelector(".seam.top");
    this.seamBot = root.querySelector(".seam.bot");
    this.open = 0;
    this.resize();
  }

  resize() {
    const w = this.root.clientWidth, h = this.root.clientHeight;
    if (!w || !h) return; // 未显示（截图检查时隐藏的节）
    this.w = w; this.h = h;
    this.root.style.setProperty("--paper-lines", linesURL(w, h));
    const seam = seamPoints(w, h / 2);
    const poly = (pts) => `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(",")})`;
    this.top.style.clipPath = poly([[0, -2], [w, -2], ...seam.slice().reverse()]);
    this.bot.style.clipPath = poly([...seam, [w, h + 2], [0, h + 2]]);
    const d = path(seam);
    for (const s of [this.seamTop, this.seamBot]) {
      s.setAttribute("viewBox", `0 0 ${w} ${h}`);
      s.querySelector("path").setAttribute("d", d);
    }
    this.set(this.open);
  }

  /** open：0 = 合拢（纸面完整），1 = 完全分开 */
  set(open) {
    this.open = open;
    const e = open * open * (3 - 2 * open);
    const dy = e * (this.h / 2 + 30);
    this.top.style.transform = this.seamTop.style.transform = `translateY(${-dy}px)`;
    this.bot.style.transform = this.seamBot.style.transform = `translateY(${dy}px)`;
    // 折缝：合拢时是纸上的一道细线，分开过程中亮起，分开后随纸边离场
    const glow = Math.sin(Math.min(1, open * 1.4) * Math.PI);
    this.root.style.setProperty("--seam-glow", glow.toFixed(3));
    // 合拢时纸面完整，看不到折缝；开始分开才显出来
    this.root.style.setProperty("--seam-on", Math.min(1, open * 12).toFixed(3));
    this.root.style.visibility = open >= 0.999 ? "hidden" : "visible";
  }
}
