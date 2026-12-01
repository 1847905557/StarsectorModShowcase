// 一节的公共骨架：纸的开合、纸面逐条显出、演示说明栏、左侧脊线进度。
// 各节只提供时间轴与自己的演示（WebGL 场景、HUD），见 sections/*.js。
import { clamp01, sample, smooth, window01 } from "../core/timeline.js";
import { Paper } from "./paper.js";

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
    this.paper = new Paper(root.querySelector(".paper"));
    this.sheets = [...root.querySelectorAll(".sheet")];
    this.beats = [...root.querySelectorAll(".beat")];
    this.spine = root.querySelector(".spine b");
    this.veil = root.querySelector(".beats");
    this.open = 0;
    window.addEventListener("resize", () => this.paper.resize());
  }

  apply(p) {
    const open = sample(this.t.paper, p);
    this.open = open;
    this.paper.set(open);
    for (const el of this.sheets) {
      const [, a, b, r0, r1] = this.t.sheets.find(([n]) => n === el.dataset.sheet);
      const k = window01(p, a, b);
      const local = clamp01((p - r0) / (r1 - r0));
      // 逐条显出：data-r 为这一条在本张纸阅读进度里出现的位置
      for (const row of el.querySelectorAll("[data-r]")) {
        const r = Number(row.dataset.r);
        const v = r <= 0 ? 1 : smooth(clamp01((local - r) / 0.08));
        row.style.opacity = v;
        row.style.transform = `translateY(${(1 - v) * 10}px)`;
      }
      // 纸面比视口高时，随阅读进度缓缓上移，最后一条停在视口下部
      const over = Math.max(0, el.offsetHeight - window.innerHeight * 0.96);
      el.style.opacity = k;
      el.style.transform = `translateY(${(1 - k) * 14 - over * local}px)`;
    }
    for (const el of this.beats) {
      const [, a, b] = this.t.beats.find(([n]) => n === el.dataset.beat);
      const k = window01(p, a, b);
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
