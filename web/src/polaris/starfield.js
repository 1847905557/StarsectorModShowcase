// 常驻深空星海：三层视差星场（光学呼吸 + 滚轮纵深视差 + 微弱指针倾斜）+ 受限区暗场与物理异变联动
export class StarfieldBackdrop {
  constructor(canvas, { reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.reducedMotion = reducedMotion;
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.scrollY = 0;
    this.darkness = 0;
    this.targetMx = 0;
    this.targetMy = 0;
    this.mx = 0;
    this.my = 0;
    this.t = 0;

    // 黑域物理异变态：凝滞（停止闪烁）、沉降拉丝（星点向黑域方向下坠）、中心吞光盲区
    this.freeze = 0;
    this.tgtDrift = 0;
    this.curDrift = 0;
    this.driftAccum = 0;
    this.tgtVoid = 0;
    this.curVoid = 0;

    this.layers = this.generate();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    if (!reducedMotion) {
      window.addEventListener("pointermove", (e) => {
        this.targetMx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        this.targetMy = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      }, { passive: true });
    }
  }

  /** 确定性伪随机，保证画面每次打开都保持均衡疏密（星团 + 斜向星带 + 零散） */
  generate() {
    let seed = 104729;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const gauss = () => {
      const u = Math.max(1e-6, rand()), v = rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(Math.PI * 2 * v);
    };

    const defs = [
      { count: 230, parallax: 0.008, tilt: 1.0, rMin: 0.35, rMax: 0.75, aMin: 0.14, aMax: 0.45 },
      { count: 145, parallax: 0.022, tilt: 2.2, rMin: 0.55, rMax: 1.05, aMin: 0.24, aMax: 0.72 },
      { count: 48, parallax: 0.045, tilt: 4.0, rMin: 0.85, rMax: 1.45, aMin: 0.45, aMax: 0.92 },
    ];

    return defs.map((d, li) => {
      const stars = [];
      for (let i = 0; i < d.count; i++) {
        let x, y;
        if (i < d.count * 0.28) {
          const s = rand();
          const off = gauss() * 0.14;
          x = (s * 0.85 + 0.08 + off + 2) % 1;
          y = (s + off * 0.5 + 2) % 1;
        } else {
          x = rand();
          y = rand();
        }
        const roll = rand();
        const rgb = roll < 0.50 ? "240, 247, 252" : roll < 0.85 ? "164, 223, 240" : "245, 230, 204";
        const bright = li === 2 && i < 8;
        stars.push({
          x, y,
          r: bright ? 1.25 + rand() * 0.55 : d.rMin + rand() * (d.rMax - d.rMin),
          a: d.aMin + rand() * (d.aMax - d.aMin),
          phase: rand() * Math.PI * 2,
          speed: 0.35 + rand() * 0.75,
          rgb,
          bright,
          halo: bright ? 8 + rand() * 9 : 0,
        });
      }
      return { ...d, stars };
    });
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.lastFrame = null;
    if (this.layers) this.frame(0);
  }

  setScroll(y) { this.scrollY = y; }
  setDarkness(d) { this.darkness = Math.max(0, Math.min(1, d)); }

  /** 设置黑域星海物理异变态（instant=true 时无缓动立即归位，用于黑屏切入劫后余生瞬间） */
  setAnomaly({ freeze, driftDown, voidRadius, instant = false } = {}) {
    if (typeof freeze === "number") this.freeze = Math.max(0, Math.min(1, freeze));
    if (typeof driftDown === "number") {
      this.tgtDrift = Math.max(0, Math.min(1, driftDown));
      if (instant) {
        this.curDrift = this.tgtDrift;
        if (this.tgtDrift === 0) this.driftAccum = 0;
      }
    }
    if (typeof voidRadius === "number") {
      this.tgtVoid = Math.max(0, Math.min(1, voidRadius));
      if (instant) this.curVoid = this.tgtVoid;
    }
  }

  frame(dt) {
    if (this.freeze < 0.5) this.t += dt;
    const damp = dt <= 0 ? 1 : 1 - Math.exp(-dt * 2.0);
    this.mx += (this.targetMx - this.mx) * damp;
    this.my += (this.targetMy - this.my) * damp;
    this.curDrift += (this.tgtDrift - this.curDrift) * damp;
    this.curVoid += (this.tgtVoid - this.curVoid) * damp;
    if (!this.reducedMotion && this.curDrift > 0.01) {
      this.driftAccum += dt * this.curDrift * 42;
    }

    const twinkling = !this.reducedMotion && this.freeze <= 0.5;
    const state = [this.scrollY, this.darkness, this.mx, this.my, this.freeze, this.curVoid, this.driftAccum, this.curDrift, twinkling ? this.t : 0];
    if (this.lastFrame && state.every((value, index) => value === this.lastFrame[index])) return;
    this.lastFrame = state;

    const ctx = this.ctx, w = this.w, h = this.h;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const vis = 1 - this.darkness * 0.90;
    if (vis <= 0.01) return;

    const voidCx = w * 0.52, voidCy = h * 0.5;
    const voidR = this.curVoid * Math.min(w, h) * 0.52;
    const streakLen = this.reducedMotion ? 0 : this.curDrift * 15;

    for (let li = 0; li < this.layers.length; li++) {
      const layer = this.layers[li];
      const sy = this.scrollY * layer.parallax;
      const ox = -this.mx * layer.tilt * (1 - this.freeze * 0.85);
      const oy = -this.my * layer.tilt * (1 - this.freeze * 0.85);
      const layerDrift = this.driftAccum * (0.4 + li * 0.55);

      for (const s of layer.stars) {
        let px = (s.x * w + ox) % w;
        if (px < 0) px += w;
        let py = (s.y * h - sy + oy + layerDrift) % h;
        if (py < 0) py += h;

        // 中心吞光盲区：进入黑洞半径内的星光被彻底吸干
        let voidMask = 1;
        if (voidR > 2) {
          const dist = Math.hypot(px - voidCx, py - voidCy);
          if (dist < voidR * 0.55) continue;
          if (dist < voidR * 1.15) voidMask = (dist - voidR * 0.55) / (voidR * 0.6);
        }

        const twinkle = twinkling ? 0.76 + 0.24 * Math.sin(this.t * s.speed + s.phase) : 1;
        const alpha = s.a * twinkle * vis * voidMask;
        if (alpha <= 0.008) continue;

        if (streakLen > 1.2) {
          // 异变态：星点拉成极细冷峻的垂直下坠星痕
          const len = streakLen * (0.45 + li * 0.45);
          ctx.strokeStyle = `rgba(${s.rgb}, ${(alpha * 0.72).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.55, s.r * 0.8);
          ctx.beginPath();
          ctx.moveTo(px, py - len);
          ctx.lineTo(px, py);
          ctx.stroke();
        } else if (s.bright) {
          const g = ctx.createRadialGradient(px, py, 0, px, py, s.halo);
          g.addColorStop(0, `rgba(232, 248, 252, ${(alpha * 0.72).toFixed(3)})`);
          g.addColorStop(0.28, `rgba(143, 220, 239, ${(alpha * 0.22).toFixed(3)})`);
          g.addColorStop(1, "rgba(143, 220, 239, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, s.halo, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(207, 234, 243, ${(alpha * 0.28).toFixed(3)})`;
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(px - s.halo * 0.75, py);
          ctx.lineTo(px + s.halo * 0.75, py);
          ctx.moveTo(px, py - s.halo * 0.75);
          ctx.lineTo(px, py + s.halo * 0.75);
          ctx.stroke();
        }

        ctx.fillStyle = `rgba(${s.rgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
