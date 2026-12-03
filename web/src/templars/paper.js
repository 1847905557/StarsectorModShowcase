// 信纸背景线束：沿用静态详情页的纸面语言（posters/templars/src/style.css、tools/make_bg.py）
//   · 深青黑底 + 纸纹颗粒，两侧纸边压暗
//   · 背景线束：只走竖线与 45° 斜线；左侧三线一束、右侧主线 + 细伴线；按视口实际像素生成，45° 不会被拉伸

const BG = [3, 10, 11];
const DIM = 0.55;
const opaque = (c, op) => c.map((v, i) => Math.round(BG[i] + (v * op + BG[i] * (1 - op) - BG[i]) * DIM));
const rgb = (c) => `rgb(${c.join(",")})`;
const A_STROKES = [[-30, 16, opaque([20, 70, 72], 0.6)], [0, 9, opaque([30, 92, 92], 0.5)], [26, 5, opaque([58, 128, 126], 0.4)]];
const R_STROKES = [[0, 13, opaque([18, 58, 64], 0.52)], [24, 5, opaque([40, 104, 108], 0.42)]];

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

/** 一屏高的线束，上下两端 x 相同，纵向平铺连续 */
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

/** 整站纸面线束按视口生成并挂在根元素上 */
export function paintPageLines() {
  document.documentElement.style.setProperty("--paper-lines", linesURL(window.innerWidth, window.innerHeight));
}
