// Ⅰ 来者（The Arrival）：离心率 e = 2.03 的活双曲线轨道 + 掠过焦点一次的孤星 + 底部大弧线三要素
import gsap from "gsap";
import { canvasMono } from "../core/fonts.js";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const LINE_RGB = "207, 234, 243";
const CYAN_RGB = "143, 220, 239";

export class ArrivalSection {
  constructor(root, { immediate = false, reducedMotion = false } = {}) {
    this.root = root;
    this.canvas = root.querySelector("canvas.hyperbola");
    this.ctx = this.canvas.getContext("2d");
    this.reducedMotion = reducedMotion;
    this.drawP = immediate || reducedMotion ? 1 : 0;
    this.t = 0;
    this.active = immediate;

    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.setupReveals(immediate || reducedMotion);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.w = this.canvas.clientWidth || 1080;
    this.h = this.canvas.clientHeight || 1100;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    if (this.drawP > 0.001) this.frame(0);
  }

  setupReveals(instant) {
    const head = this.root.querySelector(".chapter");
    const paras = [...this.root.querySelectorAll(".prose p")];
    const epi = this.root.querySelector(".epi");
    const facts = this.root.querySelector(".facts");
    const fxItems = [...this.root.querySelectorAll(".facts .fx")];

    if (instant) {
      this.drawP = 1;
      if (facts) facts.style.setProperty("--arc", "1");
      return;
    }

    // 双曲线随进入视口干脆描出
    ScrollTrigger.create({
      trigger: this.root,
      start: "top 82%",
      once: true,
      onEnter: () => {
        this.active = true;
        gsap.to(this, { drawP: 1, duration: 1.5, ease: "power3.out" });
      },
    });
    ScrollTrigger.create({
      trigger: this.root,
      start: "top bottom",
      end: "bottom top",
      onToggle: (s) => { this.active = s.isActive; },
    });

    // 章首与正文触发即完成
    const h2 = head.querySelector("h2"), lat = head.querySelector(".latin"), sub = head.querySelector("p"), num = head.querySelector(".numeral");
    gsap.set([lat, sub], { opacity: 0, y: 10 });
    gsap.set(h2, { opacity: 0, y: 16 });
    if (num) gsap.set(num, { opacity: 0, y: -12 });
    gsap.set(paras, { opacity: 0, y: 14 });
    gsap.set(epi, { opacity: 0, y: 16 });
    gsap.set(fxItems, { opacity: 0, y: 14 });
    if (facts) facts.style.setProperty("--arc", "0");

    ScrollTrigger.create({
      trigger: head,
      start: "top 85%",
      once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        if (num) tl.to(num, { opacity: 1, y: 0, duration: 1.0, ease: "power3.out" }, 0);
        tl.to(lat, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, 0.04)
          .to(h2, { opacity: 1, y: 0, duration: 0.85, ease: "power4.out" }, 0.1)
          .to(sub, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 0.22)
          .to(paras, { opacity: 1, y: 0, duration: 0.75, stagger: 0.12, ease: "power3.out" }, 0.28);
      },
    });

    ScrollTrigger.create({
      trigger: epi,
      start: "top 86%",
      once: true,
      onEnter: () => gsap.to(epi, { opacity: 1, y: 0, duration: 0.9, ease: "power3.out" }),
    });

    ScrollTrigger.create({
      trigger: facts,
      start: "top 86%",
      once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        const proxy = { v: 0 };
        tl.to(proxy, { v: 1, duration: 0.95, ease: "power4.out", onUpdate: () => facts.style.setProperty("--arc", proxy.v.toFixed(3)) }, 0)
          .to(fxItems, { opacity: 1, y: 0, duration: 0.7, stagger: 0.1, ease: "power3.out" }, 0.16);
      },
    });
  }

  frame(dt) {
    if (!this.active && this.drawP <= 0.001) return;
    this.t += dt;
    const ctx = this.ctx, w = this.w, h = this.h;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const k = w / 1080;
    const vx = 232 * k, vy = 490 * k, a = 170 * k, b = 300 * k;
    const rot = -14 * Math.PI / 180, cr = Math.cos(rot), sr = Math.sin(rot);
    const hx = vx - a, c = Math.hypot(a, b);

    const P = (u) => {
      const x = hx + a * Math.cosh(u) - vx;
      const y = b * Math.sinh(u);
      return [vx + x * cr - y * sr, vy + x * sr + y * cr];
    };
    const R = (x, y) => {
      const dx = x - vx, dy = y - vy;
      return [vx + dx * cr - dy * sr, vy + dx * sr + dy * cr];
    };

    const dp = this.drawP;
    if (dp <= 0.001) return;

    // 渐近线
    ctx.save();
    ctx.strokeStyle = `rgba(${LINE_RGB}, ${(0.10 * dp).toFixed(3)})`;
    ctx.lineWidth = 0.7;
    ctx.setLineDash([2, 7]);
    for (const sgn of [-1, 1]) {
      const [x0, y0] = R(hx - 900 * k, vy - sgn * 900 * k * (b / a));
      const [x1, y1] = R(hx + 900 * k, vy + sgn * 900 * k * (b / a));
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.restore();

    // 双曲线主体（随 drawP 从屏外上沿描入）
    const steps = 260, endIdx = Math.floor(steps * dp);
    ctx.strokeStyle = `rgba(${LINE_RGB}, 0.42)`;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    for (let i = 0; i <= endIdx; i++) {
      const u = -2.35 + (4.7 * i) / steps;
      const [px, py] = P(u);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // 等时间间隔采样星点（越近焦点间距越大，呈现引力加速）
    for (let i = -10; i <= 10; i++) {
      const u = i * 0.2;
      const frac = (u + 2.35) / 4.7;
      if (frac > dp) continue;
      const [px, py] = P(u);
      ctx.fillStyle = `rgba(255, 255, 255, ${i === 0 ? 0.78 : 0.4})`;
      ctx.beginPath();
      ctx.arc(px, py, i === 0 ? 2.4 : 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 焦点天体 + 虚线环
    const [fx, fy] = R(hx + c, vy);
    const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, 24 * k);
    fg.addColorStop(0, `rgba(232, 248, 252, ${(0.82 * dp).toFixed(3)})`);
    fg.addColorStop(0.35, `rgba(${CYAN_RGB}, ${(0.26 * dp).toFixed(3)})`);
    fg.addColorStop(1, `rgba(${CYAN_RGB}, 0)`);
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(fx, fy, 24 * k, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = `rgba(255, 255, 255, ${dp.toFixed(3)})`;
    ctx.beginPath(); ctx.arc(fx, fy, 3, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.strokeStyle = `rgba(${LINE_RGB}, ${(0.18 * dp).toFixed(3)})`;
    ctx.lineWidth = 0.75;
    ctx.setLineDash([1.5, 4.5]);
    ctx.beginPath(); ctx.arc(fx, fy, 46 * k, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // e = 2.03 坐标注记
    const [lx, ly] = P(-1.2);
    ctx.font = `10px ${canvasMono}`;
    ctx.fillStyle = `rgba(111, 140, 152, ${(0.85 * dp).toFixed(3)})`;
    ctx.fillText(`e = ${(c / a).toFixed(2)}`, lx + 16, ly);

    // 沿双曲线掠过焦点的活孤星（近焦点加速，9 秒一周期静静掠过）
    if (dp > 0.92 && !this.reducedMotion) {
      const cyc = (this.t % 9.5) / 9.5; // 0..1
      // 非线性映射让经过 u=0 焦点附近速度自然加快
      const s = (cyc - 0.5) * 2; // -1..1
      const u = Math.sign(s) * Math.pow(Math.abs(s), 0.76) * 2.25;
      const edgeFade = Math.sin(Math.min(1, cyc * 6) * Math.PI / 2) * Math.sin(Math.min(1, (1 - cyc) * 6) * Math.PI / 2);
      const [bx, by] = P(u);

      // 细微尾迹
      ctx.strokeStyle = `rgba(${CYAN_RGB}, ${(0.55 * edgeFade).toFixed(3)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let j = 0; j <= 16; j++) {
        const uu = u - j * 0.018;
        const [tx, ty] = P(uu);
        if (j === 0) ctx.moveTo(tx, ty); else ctx.lineTo(tx, ty);
      }
      ctx.stroke();

      const bg = ctx.createRadialGradient(bx, by, 0, bx, by, 14);
      bg.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * edgeFade).toFixed(3)})`);
      bg.addColorStop(0.35, `rgba(${CYAN_RGB}, ${(0.45 * edgeFade).toFixed(3)})`);
      bg.addColorStop(1, `rgba(${CYAN_RGB}, 0)`);
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(bx, by, 14, 0, Math.PI * 2); ctx.fill();
    }
  }
}
