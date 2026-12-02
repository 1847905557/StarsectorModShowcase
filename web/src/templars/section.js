// 一节的公共骨架：纸的开合、纸面逐条显出、演示说明栏、左侧脊线进度。
// 各节只提供时间轴与自己的演示（WebGL 场景、HUD），见 sections/*.js。
import { clamp01, sample, window01 } from "../core/timeline.js";
import { Paper } from "./paper.js";

// 纸面与说明栏一段的淡入淡出长度（屏）
const FADE = 0.2;

export class Section {
  /**
   * @param {HTMLElement} root  .scene 元素
   * @param {{paper: number[][], sheets: any[][], beats: any[][]}} timeline
   *   paper：[[进度, 张开 0–1], …]
   *   sheets：[[名称, 出现, 消失, 逐条显出起, 止], …]（对应 .sheet[data-sheet]）
   *   beats：[[名称, 开始, 结束], …]（对应 .beat[data-beat]）
   */
  constructor(root, timeline) {
    this.root = root;
    this.t = timeline;
    // 时间轴以"屏"为单位（1 = 滚过一屏）。这一节的高度 = 时间轴总长 + 舞台本身那一屏，由内容决定，不在 CSS 里写死
    this.length = timeline.paper[timeline.paper.length - 1][0];
    this.s = 0;
    root.style.height = `${(this.length + 1) * 100}vh`;
    this.paper = new Paper(root.querySelector(".paper"));
    this.sheets = [...root.querySelectorAll(".sheet")];
    this.beats = [...root.querySelectorAll(".beat")];
    this.spine = root.querySelector(".spine b");
    this.veil = root.querySelector(".beats");
    this.open = 0;
    window.addEventListener("resize", () => this.paper.resize());
  }

  /** 各条在纸内的中心高度（不受 transform 影响，用 offsetTop 逐级累加到纸面） */
  rowCenters(el) {
    if (el._centers && el._w === window.innerWidth && el._h === window.innerHeight) return el._centers;
    const rows = [...el.querySelectorAll("[data-r]")];
    el._centers = rows.map((row) => {
      let y = 0, n = row;
      while (n && n !== el) { y += n.offsetTop; n = n.offsetParent; }
      return { r: Number(row.dataset.r), c: y + row.offsetHeight / 2, row };
    }).sort((a, b) => a.r - b.r);
    el._w = window.innerWidth; el._h = window.innerHeight;
    return el._centers;
  }

  /** 当前阅读进度对应的重心高度：在相邻两条的中心之间线性插值，纸面随滚轮匀速走，没有停顿也没有突跳 */
  focusY(el, local) {
    const cs = this.rowCenters(el);
    if (!cs.length) return el.offsetHeight / 2;
    if (local <= cs[0].r) return cs[0].c;
    for (let i = 1; i < cs.length; i++) {
      const a = cs[i - 1], b = cs[i];
      if (local <= b.r) return a.c + (b.c - a.c) * ((local - a.r) / Math.max(1e-6, b.r - a.r));
    }
    return cs[cs.length - 1].c;
  }

  /** p：ScrollTrigger 给的 0–1 进度；换算成屏数 s 后再查时间轴 */
  apply(p) {
    const s = p * this.length;
    this.s = s;
    const open = sample(this.t.paper, s);
    this.open = open;
    this.paper.set(open);
    for (const el of this.sheets) {
      const [, a, b, r0, r1] = this.t.sheets.find(([n]) => n === el.dataset.sheet);
      const k = window01(s, a, b, FADE);
      const local = clamp01((s - r0) / (r1 - r0));
      // 视觉重心：纸面随滚动线性平移，阅读到的位置停在视口中线
      const focusY = this.focusY(el, local);
      // 逐条显出：按这一条此刻在屏幕上的位置算，从视口下沿往中线走的过程中渐渐显出，跟滚轮一一对应
      const H = window.innerHeight, shift = H * 0.5 - focusY;
      for (const { r, c, row } of this.rowCenters(el)) {
        const y = c + shift;
        const v = r <= 0 ? 1 : clamp01((H * 0.95 - y) / (H * 0.4));
        row.style.opacity = v;
        row.style.transform = `translateY(${(1 - v) * 10}px)`;
      }
      el.style.opacity = k;
      el.style.transform = `translateY(${(1 - k) * 14 + window.innerHeight * 0.5 - focusY}px)`;
    }
    for (const el of this.beats) {
      const [, a, b] = this.t.beats.find(([n]) => n === el.dataset.beat);
      const k = window01(s, a, b, FADE);
      el.style.opacity = k;
      el.style.transform = `translateY(${(1 - k) * 24}px)`;
      el.classList.toggle("on", k > 0.5);
    }
    if (this.spine) this.spine.style.transform = `scaleY(${p})`;
    if (this.veil) this.veil.style.setProperty("--veil", open);
    this.root.classList.toggle("armed", open > 0.9);
    return open;
  }
}
