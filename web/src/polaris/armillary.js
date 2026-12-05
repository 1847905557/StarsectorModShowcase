// 00 封面 · 孤星启明：实时 3D 投影浑天仪 + 9 重拱点进动椭圆 + 倾斜运行轨道 + 长曝光星轨
// 几何参数与静态版 posters/polaris/tools/render/geometry.py 保持一致，全部实时投影绘制，支持缓慢自转、鼠标 3D 倾角视差与开场逐层描线。
import gsap from "gsap";
import { canvasMono } from "../core/fonts.js";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { clamp01 } from "../core/timeline.js";

const TAU = Math.PI * 2;
const LINE_RGB = "207, 234, 243";
const CYAN_RGB = "143, 220, 239";

const rotX = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const rotY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const rotZ = ([x, y, z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];

function makeTrails(seed = 3, n = 155) {
  let s = seed * 9973;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const widths = [0.5, 0.6, 0.8, 1.0];
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = 48 + 1180 * Math.pow(rand(), 1.32);
    const a0 = rand() * TAU;
    const da = (6 + rand() * 28) * Math.PI / 180;
    const op = (0.04 + rand() * 0.18) * (r < 420 ? 1.25 : 1);
    const w = widths[Math.floor(rand() * widths.length)];
    out.push({ r, a0, da, op, w });
  }
  return out;
}

const RINGS = [
  { tx: 0, sz: 0, lat: 0, op: 0.58 },                                       // 天赤道
  { tx: 23.44 * Math.PI / 180, sz: 20 * Math.PI / 180, lat: 0, op: 0.44 },  // 黄道
  { tx: Math.PI / 2, sz: 0, lat: 0, op: 0.36 },                             // 子午圈
  { tx: Math.PI / 2, sz: 62 * Math.PI / 180, lat: 0, op: 0.24 },            // 副子午圈
  { tx: 0, sz: 0, lat: 66.56 * Math.PI / 180, op: 0.28 },                   // 北极圈
  { tx: 0, sz: 0, lat: -40 * Math.PI / 180, op: 0.15 },                     // 南纬圈
];

export class ArmillaryCover {
  constructor(root, { nebula, reducedMotion = false, capture = false } = {}) {
    this.root = root;
    this.q = (s) => root.querySelector(s);
    this.canvas = this.q("canvas.armillary");
    this.ctx = this.canvas.getContext("2d");
    this.nebula = nebula;
    this.reducedMotion = reducedMotion;

    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.trails = makeTrails(3, 155);

    // 动画状态（由开场时间轴与滚动共同驱动）
    this.anim = {
      axis: 0,        // 极轴描出 0..1
      rings: 0,       // 浑天仪大圆描出 0..1
      dial: 0,        // 外环与刻度 0..1
      precess: 0,     // 拱点进动椭圆 0..1
      trails: 0,      // 星轨与椭圆轨道 0..1
    };
    this.scrollP = 0;
    this.t = 0;
    this.targetMx = 0;
    this.targetMy = 0;
    this.mx = 0;
    this.my = 0;

    this.resize();
    window.addEventListener("resize", () => this.resize());
    if (!reducedMotion) {
      window.addEventListener("pointermove", (e) => {
        this.targetMx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        this.targetMy = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      }, { passive: true });
    }

    this.tl = this.buildTimeline(capture ? document.querySelector(".topbar") : null);
    this.setupScroll();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = this.root.clientWidth || window.innerWidth;
    this.h = this.q(".cover-stage").clientHeight;
    this.centerY = parseFloat(getComputedStyle(this.q(".cover-crest")).top);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.cleared = true;
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    if (this.trails) this.frame(0);
  }

  buildTimeline(topbar) {
    const crest = this.q(".cover-crest");
    const h1 = this.q(".cover-title h1");
    const latin = this.q(".cover-title .latin");
    const kv = this.q(".cover-kv");
    const notes = this.q(".cover-notes");
    const cue = this.q(".cover-cue");
    const bgProxy = { op: 0, scale: 1.06 };
    this.nebula?.setCoverIntro(0, 1.06);

    gsap.set(crest, { opacity: 0, scale: 0.88, filter: "brightness(0.4) drop-shadow(0 0 10px rgba(143,220,239,0))" });
    gsap.set(h1, { opacity: 0, y: 18, clipPath: "inset(100% -25% 0% -25%)" });
    gsap.set(latin, { opacity: 0, y: 8 });
    gsap.set(kv, { opacity: 0, y: 12 });
    gsap.set(notes, { opacity: 0, y: 8 });
    if (cue) gsap.set(cue, { opacity: 0 });

    if (topbar) gsap.set(topbar, { opacity: 0, y: -6 });

    const tl = gsap.timeline({ paused: true });
    tl
      .to(bgProxy, {
        op: 0.44, scale: 1.0, duration: 1.9, ease: "power3.out",
        onUpdate: () => this.nebula?.setCoverIntro(bgProxy.op, bgProxy.scale),
      }, 0)
      .to(this.anim, { axis: 1, duration: 0.65, ease: "power3.out" }, 0.04)
      .to(this.anim, { rings: 1, duration: 1.25, ease: "power3.out" }, 0.14)
      .to(this.anim, { dial: 1, duration: 1.0, ease: "power2.out" }, 0.35)
      .to(this.anim, { precess: 1, duration: 1.15, ease: "power2.out" }, 0.45)
      .to(this.anim, { trails: 1, duration: 1.35, ease: "power2.out" }, 0.5)
      .to(crest, {
        opacity: 1, scale: 1,
        filter: "brightness(1) drop-shadow(0 0 12px rgba(143,220,239,.9)) drop-shadow(0 0 48px rgba(143,220,239,.38))",
        duration: 1.05, ease: "power3.out",
      }, 0.28)
      .to(h1, { opacity: 1, y: 0, clipPath: "inset(-80% -25% -80% -25%)", duration: 0.95, ease: "power4.out" }, 0.72)
      .to(latin, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 0.95)
      .to(kv, { opacity: 1, y: 0, duration: 0.85, ease: "power3.out" }, 1.12)
      .to(notes, { opacity: 1, y: 0, duration: 0.75, ease: "power2.out" }, 1.32);
    if (topbar) tl.to(topbar, { opacity: 1, y: 0, duration: 0.65, ease: "power2.out" }, 1.38);
    if (cue) tl.to(cue, { opacity: 1, duration: 0.7, ease: "power2.out" }, 1.55);
    return tl;
  }

  setupScroll() {
    this._scrolled = false;
    ScrollTrigger.create({
      trigger: this.root,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (s) => this.paintScroll(s.progress),
    });
  }

  paintScroll(p) {
    this.scrollP = clamp01(p);
    // 开场动画尚未开始滚动前，不覆盖 gsap.set 的入场初态
    if (p <= 0.002 && !this._scrolled) return;
    if (p > 0.002) {
      this._scrolled = true;
      if (this.tl.isActive() || this.tl.progress() < 1) this.tl.progress(1);
    }

    const t = clamp01(p / 0.52);
    const te = t * t * (3 - 2 * t);
    const title = this.q(".cover-title");
    const kv = this.q(".cover-kv");
    const notes = this.q(".cover-notes");
    const crest = this.q(".cover-crest");
    const cue = this.q(".cover-cue");

    title.style.opacity = (1 - te).toFixed(3);
    title.style.transform = `translateY(${(-te * 24).toFixed(2)}px)`;
    kv.style.opacity = (1 - clamp01(p / 0.42)).toFixed(3);
    kv.style.transform = `translateY(${(-te * 16).toFixed(2)}px)`;
    notes.style.opacity = (1 - clamp01(p / 0.34)).toFixed(3);
    if (cue) cue.style.opacity = (1 - clamp01(p / 0.14)).toFixed(3);

    const k = clamp01((p - 0.12) / 0.88);
    const ke = k * k * (3 - 2 * k);
    crest.style.opacity = (1 - ke).toFixed(3);
    crest.style.transform = `translate(-50%, -50%) scale(${(1 + ke * 0.22).toFixed(4)})`;
  }

  frame(dt) {
    this.t += dt;
    const damp = 1 - Math.exp(-dt * 3.2);
    this.mx += (this.targetMx - this.mx) * damp;
    this.my += (this.targetMy - this.my) * damp;

    const ctx = this.ctx, w = this.w, h = this.h;
    const p = this.scrollP;
    const exit = clamp01((p - 0.12) / 0.88);
    const masterAlpha = 1 - exit * exit * (3 - 2 * exit);
    if (masterAlpha <= 0.005 && this.cleared) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    this.cleared = masterAlpha <= 0.005;
    if (this.cleared) return;

    const scaleBoost = 1 + exit * 0.18;
    const cx = w * 0.5;
    const cy = this.centerY;
    const R = Math.min(w * 0.19, h * 0.225) * scaleBoost;

    ctx.save();
    ctx.globalAlpha = masterAlpha;

    // 1. 长曝光星轨（极缓旋转）
    if (this.anim.trails > 0.01) {
      const trRot = this.reducedMotion ? 0 : this.t * 0.008;
      const scaleR = R / 220;
      ctx.lineCap = "round";
      for (const tr of this.trails) {
        const rr = tr.r * scaleR;
        const a0 = tr.a0 + trRot;
        const da = tr.da * this.anim.trails;
        ctx.strokeStyle = `rgba(${LINE_RGB}, ${(tr.op * this.anim.trails).toFixed(3)})`;
        ctx.lineWidth = tr.w;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, a0, a0 + da);
        ctx.stroke();
      }

      // 两条倾斜椭圆轨道 + 运行中的天体
      this.drawOrbit(ctx, cx + R * 0.14, cy + R * 0.1, R * 2.52, R * 0.83, -17, 0.22 * this.anim.trails, null, 208 + (this.reducedMotion ? 0 : this.t * 4.2));
      this.drawOrbit(ctx, cx, cy, R * 2.0, R * 0.56, 11, 0.12 * this.anim.trails, [1.5, 7], null);
    }

    // 2. 9 重同焦点拱点进动椭圆
    if (this.anim.precess > 0.01) {
      const a = R * 0.50, e = 0.62, b = a * Math.sqrt(1 - e * e), c = a * e, n = 9;
      const spin = this.reducedMotion ? 0 : this.t * 0.015;
      ctx.lineWidth = 0.65;
      for (let k = 0; k < n; k++) {
        const rot = ((-100 + (200 * k) / n) * Math.PI) / 180 + spin;
        const op = 0.14 * (0.55 + 0.45 * Math.sin(Math.PI * (k + 0.5) / n)) * this.anim.precess;
        ctx.strokeStyle = `rgba(${LINE_RGB}, ${op.toFixed(3)})`;
        ctx.beginPath();
        const cr = Math.cos(rot), sr = Math.sin(rot);
        for (let i = 0; i <= 140; i++) {
          const ang = (TAU * i) / 140;
          const x = a * Math.cos(ang) - c, y = b * Math.sin(ang);
          const px = cx + x * cr - y * sr, py = cy + x * sr + y * cr;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }

    // 3. 实时 3D 浑天仪（6 道倾斜大圆，真 Z 深度前后区分）
    const viewX = (-68 + this.my * 3.2) * Math.PI / 180;
    const viewY = (this.mx * 3.8) * Math.PI / 180;
    const autoSpin = this.reducedMotion ? 0 : this.t * 0.045;

    if (this.anim.rings > 0.01) {
      const steps = 180;
      const maxStep = Math.floor(steps * this.anim.rings);
      for (const ring of RINGS) {
        const rr = R * Math.cos(ring.lat);
        const zz = R * Math.sin(ring.lat);
        let prevPt = null, prevFront = null;
        for (let i = 0; i <= maxStep; i++) {
          const ang = (TAU * i) / steps;
          let p3 = [rr * Math.cos(ang), rr * Math.sin(ang), zz];
          p3 = rotZ(rotX(p3, ring.tx), ring.sz + autoSpin);
          p3 = rotY(rotX(p3, viewX), viewY);
          const isFront = p3[2] >= 0;
          const pt = [cx + p3[0], cy - p3[1]];
          if (prevPt) {
            const op = (isFront ? ring.op : ring.op * 0.27);
            ctx.strokeStyle = `rgba(${LINE_RGB}, ${op.toFixed(3)})`;
            ctx.lineWidth = isFront ? 0.95 : 0.65;
            ctx.beginPath();
            ctx.moveTo(prevPt[0], prevPt[1]);
            ctx.lineTo(pt[0], pt[1]);
            ctx.stroke();
          }
          prevPt = pt;
          prevFront = isFront;
        }
      }
    }

    // 4. 极轴 + 北天极亮点 + 天文坐标注记
    if (this.anim.axis > 0.01) {
      let top3 = rotY(rotX([0, 0, R + 54], viewX), viewY);
      let bot3 = rotY(rotX([0, 0, -(R + 34)], viewX), viewY);
      const ax = this.anim.axis;
      const x0 = cx + top3[0] * ax, y0 = cy - top3[1] * ax;
      const x1 = cx + bot3[0] * ax, y1 = cy - bot3[1] * ax;
      ctx.strokeStyle = `rgba(${LINE_RGB}, ${(0.32 * ax).toFixed(3)})`;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 255, 255, ${ax.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x0, y0, 2.2, 0, TAU);
      ctx.fill();

      // 天文刻度注记（δ +90°、ε 23.44°、Ω）
      if (this.anim.dial > 0.1) {
        ctx.font = `10px ${canvasMono}`;
        ctx.fillStyle = `rgba(111, 140, 152, ${(0.88 * this.anim.dial).toFixed(3)})`;
        ctx.fillText("δ +90°", x0 + 10, y0 + 3);
        ctx.fillText("ε 23.44°", cx + R * 1.14, cy - R * 0.76);
        ctx.fillText("Ω", cx - R * 1.32, cy + R * 0.74);
      }
    }

    // 5. 外框双圆与 2° 精密分度刻度
    if (this.anim.dial > 0.01) {
      const d = this.anim.dial;
      ctx.strokeStyle = `rgba(${LINE_RGB}, ${(0.34 * d).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * d);
      ctx.stroke();

      ctx.strokeStyle = `rgba(${LINE_RGB}, ${(0.14 * d).toFixed(3)})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 14, -Math.PI / 2, -Math.PI / 2 + TAU * d);
      ctx.stroke();

      const maxDeg = Math.floor(360 * d);
      for (let deg = 0; deg < maxDeg; deg += 2) {
        const a = (deg - 90) * Math.PI / 180;
        const major = deg % 30 === 0, mid = deg % 10 === 0;
        const len = major ? 8.5 : mid ? 4.5 : 2.2;
        const r0 = R + 14 - len, r1 = R + 14;
        ctx.strokeStyle = `rgba(${LINE_RGB}, ${(major ? 0.42 : 0.19) * d})`;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(cx + r0 * Math.cos(a), cy + r0 * Math.sin(a));
        ctx.lineTo(cx + r1 * Math.cos(a), cy + r1 * Math.sin(a));
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  drawOrbit(ctx, cx, cy, a, b, rotDeg, op, dash, bodyDeg) {
    const rot = rotDeg * Math.PI / 180, cr = Math.cos(rot), sr = Math.sin(rot);
    ctx.save();
    ctx.strokeStyle = `rgba(${LINE_RGB}, ${op.toFixed(3)})`;
    ctx.lineWidth = 0.8;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const ang = (TAU * i) / 180;
      const x = a * Math.cos(ang), y = b * Math.sin(ang);
      const px = cx + x * cr - y * sr, py = cy + x * sr + y * cr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    if (bodyDeg !== null) {
      const ang = (bodyDeg * Math.PI) / 180;
      const x = a * Math.cos(ang), y = b * Math.sin(ang);
      const bx = cx + x * cr - y * sr, by = cy + x * sr + y * cr;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, 10);
      g.addColorStop(0, "rgba(232, 248, 252, 0.85)");
      g.addColorStop(0.35, `rgba(${CYAN_RGB}, 0.28)`);
      g.addColorStop(1, `rgba(${CYAN_RGB}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(bx, by, 2.3, 0, TAU);
      ctx.fill();
    }
  }
}
