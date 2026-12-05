// Ⅸ 天青素（实时 4D 超立方体 {4,3,3} + Farer 公开档案检索终端 + 100vw 原地重构三栏受限观测台 + 天青石受限区）
// + Ⅹ 致谢（长曝光星轨收尾）
import gsap from "gsap";
import { canvasMono } from "../core/fonts.js";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { clamp01 } from "../core/timeline.js";
import { CelestiteTerminal } from "./terminal.js";
import { RedzoneDeck, ViewportCorruption } from "./breach.js";

const TAU = Math.PI * 2;
const LINE = "#cfeaf3";
const LINE_RGB = "207, 234, 243";
const CYAN_RGB = "143, 220, 239";

const TESS_VERTS = [];
for (let m = 0; m < 16; m++) {
  TESS_VERTS.push([m & 1 ? 1 : -1, m & 2 ? 1 : -1, m & 4 ? 1 : -1, m & 8 ? 1 : -1]);
}
const TESS_EDGES = [];
for (let i = 0; i < 16; i++) {
  for (let b = 0; b < 4; b++) {
    const j = i ^ (1 << b);
    if (j > i) TESS_EDGES.push([i, j]);
  }
}

function roseSvg(R, n, d, op) {
  const pts = [];
  const steps = 420;
  for (let i = 0; i <= steps; i++) {
    const th = (TAU * d * i) / steps;
    const r = R * Math.cos((n * th) / d);
    const x = 60 + r * Math.cos(th), y = 60 + r * Math.sin(th);
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return `<path d="${pts.join(" ")}" stroke="${LINE}" stroke-opacity="${op}" stroke-width=".75" fill="none"/>`;
}

// ================================================================ Ⅸ 天青素 + 天青石受限区
export class CelestineSection {
  constructor(root, { sky, nebula, audio, lenis, immediate = false, reducedMotion = false } = {}) {
    this.root = root;
    this.sky = sky;
    this.nebula = nebula;
    this.audio = audio;
    this.lenis = lenis;
    this.immediate = immediate;
    this.reducedMotion = reducedMotion;

    this.canvas = root.querySelector("canvas.tesseract-canvas");
    this.ctx = this.canvas.getContext("2d");
    this.S = 600;
    this.t = 0;
    this.active = immediate;

    this.redzone = root.querySelector(".redzone");
    this.deckEl = root.querySelector(".rz-deck");
    this.archiveEl = root.querySelector(".rz-archive");
    this.probe = root.querySelector(".probe");
    this.flatCanvas = root.querySelector("canvas.flatline-canvas");
    this.flatCtx = this.flatCanvas?.getContext("2d") || null;
    this.flatActive = immediate;
    this.flatDecayT = -1;
    this.redzoneST = null;
    this.flatST = null;
    this.archiveSTs = [];
    this.quoteTimer = null;

    if (this.redzone) this.redzone.classList.add("locked");
    if (this.archiveEl) this.archiveEl.classList.add("sealed-below");

    this.fx = new ViewportCorruption({ reducedMotion });

    this.deck = new RedzoneDeck(this.deckEl, {
      sky, nebula, audio, lenis, fx: this.fx, reducedMotion,
      onUnseal: (opts) => this.unsealArchive(opts),
    });

    this.resize();
    this.buildRoses();
    this.setupArchiveInteractions();
    this.setupTerminal();
    this.setupReveals(immediate || reducedMotion);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.canvas.width = Math.round(this.S * dpr);
    this.canvas.height = Math.round(this.S * dpr);
    this.drawTesseract();

    if (this.flatCanvas) {
      this.flatCanvas.width = Math.round(888 * dpr);
      this.flatCanvas.height = Math.round(120 * dpr);
      this.drawFlatline(0);
    }
    this.deck?.resize();
  }

  buildRoses() {
    const g1 = this.root.querySelector(".rose-g1");
    const g2 = this.root.querySelector(".rose-g2");
    const makeRoseMarkup = (R1, R2, n, d) => `
      <g class="rose-outer">${roseSvg(R2, n, d, 0.22)}</g>
      <g class="rose-inner">
        ${roseSvg(R1, n, d, 0.62)}
        <circle class="rose-orb-glow" cx="60" cy="60" r="5.5" fill="rgba(143,220,239,0.28)"/>
        <circle class="rose-orb" cx="60" cy="60" r="1.8" fill="#ffffff"/>
      </g>
    `;
    if (g1) g1.innerHTML = makeRoseMarkup(44, 52, 3, 1);
    if (g2) g2.innerHTML = makeRoseMarkup(44, 52, 7, 3);
    this.roses = [
      g1 ? { el: g1, card: g1.closest(".material"), R: 44, n: 3, d: 1, spd: 0.55, orbT: 0, angIn: 0, angOut: 0, hover: false, spdCur: 1, innerG: g1.querySelector(".rose-inner"), outerG: g1.querySelector(".rose-outer"), orb: g1.querySelector(".rose-orb"), glow: g1.querySelector(".rose-orb-glow") } : null,
      g2 ? { el: g2, card: g2.closest(".material"), R: 44, n: 7, d: 3, spd: 0.36, orbT: 0, angIn: 0, angOut: 0, hover: false, spdCur: 1, innerG: g2.querySelector(".rose-inner"), outerG: g2.querySelector(".rose-outer"), orb: g2.querySelector(".rose-orb"), glow: g2.querySelector(".rose-orb-glow") } : null,
    ].filter(Boolean);
    for (const r of this.roses) {
      if (!r.card) continue;
      r.card.addEventListener("pointerenter", () => { r.hover = true; });
      r.card.addEventListener("pointerleave", () => { r.hover = false; });
    }
    this.updateRoses(0);
  }

  /** 连续积分驱动粗/精加工天青素玫瑰线旋转与相位光点（悬停丝滑加速，移开平滑回落，绝不瞬移或重置） */
  updateRoses(dt) {
    if (!this.roses?.length) return;
    const stepDt = Math.max(0, dt || 0);
    for (const r of this.roses) {
      const targetMult = r.hover ? 2.4 : 1.0;
      const damp = stepDt <= 0 ? 1 : 1 - Math.exp(-stepDt * 4.5);
      r.spdCur += (targetMult - r.spdCur) * damp;
      r.angIn = (r.angIn + stepDt * (360 / 54) * r.spdCur) % 360;
      r.angOut = (r.angOut - stepDt * (360 / 82) * r.spdCur) % 360;
      r.orbT += stepDt * r.spd * r.spdCur;

      if (r.innerG) r.innerG.setAttribute("transform", `rotate(${r.angIn.toFixed(2)} 60 60)`);
      if (r.outerG) r.outerG.setAttribute("transform", `rotate(${r.angOut.toFixed(2)} 60 60)`);

      const th = r.orbT;
      const rad = r.R * Math.cos((r.n * th) / r.d);
      const x = (60 + rad * Math.cos(th)).toFixed(2);
      const y = (60 + rad * Math.sin(th)).toFixed(2);
      if (r.orb) { r.orb.setAttribute("cx", x); r.orb.setAttribute("cy", y); }
      if (r.glow) { r.glow.setAttribute("cx", x); r.glow.setAttribute("cy", y); }
    }
  }

  /** 实时旋转的 4D 超立方体 {4, 3, 3} + 5° 精密刻度环 */
  drawTesseract() {
    const ctx = this.ctx, S = this.S, c = S / 2;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);

    ctx.strokeStyle = `rgba(${LINE_RGB}, 0.16)`;
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.arc(c, c, 262, 0, TAU); ctx.stroke();

    ctx.save();
    ctx.strokeStyle = `rgba(${LINE_RGB}, 0.08)`;
    ctx.setLineDash([1, 6]);
    ctx.beginPath(); ctx.arc(c, c, 280, 0, TAU); ctx.stroke();
    ctx.restore();

    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg * Math.PI) / 180;
      const major = deg % 45 === 0;
      const len = major ? 7 : 3;
      ctx.strokeStyle = `rgba(${LINE_RGB}, ${major ? 0.34 : 0.16})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(c + 262 * Math.cos(a), c + 262 * Math.sin(a));
      ctx.lineTo(c + (262 + len) * Math.cos(a), c + (262 + len) * Math.sin(a));
      ctx.stroke();
    }

    const spin = this.reducedMotion ? 0 : this.t * 0.24;
    const axw = 0.55 + spin;
    const ayz = 0.38 + spin * 0.62;
    const axz = 0.42 + spin * 0.35;
    const c1 = Math.cos(axw), s1 = Math.sin(axw);
    const c2 = Math.cos(ayz), s2 = Math.sin(ayz);
    const c3 = Math.cos(axz), s3 = Math.sin(axz);

    const projected = TESS_VERTS.map(([x, y, z, w]) => {
      const nx = x * c1 - w * s1, nw = x * s1 + w * c1;
      const ny = y * c2 - z * s2, nz = y * s2 + z * c2;
      const rx = nx * c3 - nz * s3, rz = nx * s3 + nz * c3;
      const p4 = 2.6 / (3.4 - nw);
      const scale = 96;
      return [c + rx * p4 * scale, c + ny * p4 * scale, nw, rz];
    });

    for (const [i, j] of TESS_EDGES) {
      const a = projected[i], b = projected[j];
      const depth = ((a[2] + b[2]) * 0.5 + 1.4) / 2.8;
      const op = 0.14 + 0.44 * clamp01(depth);
      ctx.strokeStyle = depth > 0.62 ? `rgba(${CYAN_RGB}, ${op.toFixed(3)})` : `rgba(${LINE_RGB}, ${op.toFixed(3)})`;
      ctx.lineWidth = 0.65 + 0.45 * clamp01(depth);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }

    for (const [x, y, nw] of projected) {
      const depth = clamp01((nw + 1.4) / 2.8);
      ctx.fillStyle = `rgba(242, 250, 252, ${(0.25 + 0.65 * depth).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, 1.3 + depth * 1.1, 0, TAU); ctx.fill();
    }

    const cg = ctx.createRadialGradient(c, c, 0, c, c, 58);
    cg.addColorStop(0, "rgba(2, 6, 12, 0.94)");
    cg.addColorStop(0.62, "rgba(2, 6, 12, 0.68)");
    cg.addColorStop(1, "rgba(2, 6, 12, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(c, c, 58, 0, TAU); ctx.fill();

    ctx.font = `10px ${canvasMono}`;
    ctx.fillStyle = "rgba(111, 140, 152, 0.85)";
    ctx.textAlign = "center";
    ctx.fillText("{4, 3, 3}", c, 590);
  }

  /** 收束波形：滚入视口后左侧微弱残振在数秒内缓慢衰减，最终归于死寂平直 */
  drawFlatline(t) {
    const ctx = this.flatCtx;
    if (!ctx) return;
    const W = 888, H = 120, mid = 66;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 滚入视口后按指数平滑衰减（保留极微弱余息，不再僵硬永恒等幅）
    const amp = this.flatDecayT >= 0
      ? 0.14 + 0.86 * Math.exp(-this.flatDecayT * 0.42)
      : (this.immediate ? 0.38 : 1.0);

    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, "rgba(63, 183, 220, 0)");
    grad.addColorStop(0.18, `rgba(63, 183, 220, ${(0.42 + 0.44 * amp).toFixed(3)})`);
    grad.addColorStop(0.82, "rgba(63, 183, 220, 0.22)");
    grad.addColorStop(1, "rgba(63, 183, 220, 0)");

    ctx.strokeStyle = grad;
    ctx.globalAlpha = 0.12;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(W, mid); ctx.stroke();

    const traces = [
      { lag: 0.25, alpha: 0.18, width: 1.0 },
      { lag: 0.0, alpha: 0.92, width: 1.15 },
    ];
    for (const tr of traces) {
      const tt = t - tr.lag;
      ctx.globalAlpha = tr.alpha;
      ctx.lineWidth = tr.width;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 2) {
        const decay = clamp01(1 - x / 500);
        const d2 = decay * decay;
        const p1 = Math.exp(-((x - 148) ** 2) / (2 * 9 * 9)) * Math.sin((x - 148) * 0.42 - tt * 7) * 9.5 * amp;
        const p2 = Math.exp(-((x - 296) ** 2) / (2 * 8 * 8)) * Math.sin((x - 296) * 0.36 - tt * 6) * 3.8 * amp;
        const noise = (Math.sin(x * 0.25 + tt * 4.5) * 0.85 + Math.cos(x * 0.61 - tt * 8.2) * 0.45) * d2 * (0.28 + 0.72 * amp);
        const y = mid + noise + p1 + p2;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** 受限档案全套微交互：6 阶剪影单行残语 + 不可观测失焦 + 涂黑条余烬微闪 + 典藏/太乙星弧共振 */
  setupArchiveInteractions() {
    if (!this.archiveEl) return;
    const readout = this.archiveEl.querySelector("[data-rz-readout]");
    const readoutLine = readout?.querySelector(".rz-readout-line");
    const defaultLine = readoutLine?.dataset.default || "";
    const threats = [...this.archiveEl.querySelectorAll(".threat")];
    const glitchChars = ["▯", "█", "▓", "?", "7"];

    const showQuote = (text, tier) => {
      if (!readout || !readoutLine) return;
      if (this.quoteTimer) { window.clearTimeout(this.quoteTimer); this.quoteTimer = null; }
      readout.classList.add("is-quoted");
      readout.classList.toggle("is-crit", tier >= 6);
      if (tier >= 5 && !this.reducedMotion && text.length > 8) {
        // 高危实体：先极短闪过 1 帧单字错码再落稳，强化观测抗拒感
        const idx = Math.floor(text.length * 0.45);
        const g = glitchChars[Math.floor(Math.random() * glitchChars.length)];
        readout.classList.add("is-flicker");
        readoutLine.textContent = text.slice(0, idx) + g + text.slice(idx + 1);
        this.quoteTimer = window.setTimeout(() => {
          this.quoteTimer = null;
          readout.classList.remove("is-flicker");
          readoutLine.textContent = text;
        }, 85);
      } else {
        readout.classList.remove("is-flicker");
        readoutLine.textContent = text;
      }
    };

    const resetQuote = () => {
      if (!readout || !readoutLine) return;
      if (this.quoteTimer) { window.clearTimeout(this.quoteTimer); this.quoteTimer = null; }
      readout.classList.remove("is-quoted", "is-crit", "is-flicker");
      readoutLine.textContent = defaultLine;
    };

    for (const fig of threats) {
      const tier = Number(fig.dataset.tier || 1);
      const quote = fig.dataset.quote || "";
      const isHigh = tier >= 4;
      const intensity = tier === 6 ? 1.55 : tier === 5 ? 1.12 : 0.72;

      fig.addEventListener("pointerenter", () => {
        fig.classList.add("is-focused");
        if (quote) showQuote(quote, tier);
        if (tier >= 5) this.audio?.playCue("tick");
        else this.audio?.playCue("star_tick");
      });

      if (isHigh && !this.reducedMotion) {
        fig.addEventListener("pointermove", (e) => {
          const r = fig.getBoundingClientRect();
          const nx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
          const ny = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
          const jitterX = (Math.random() - 0.5) * 3.2 * intensity;
          const jitterY = (Math.random() - 0.5) * 1.8 * intensity;
          fig.style.setProperty("--gx", `${(-nx * 9 * intensity + jitterX).toFixed(1)}px`);
          fig.style.setProperty("--gy", `${(-ny * 5 * intensity + jitterY).toFixed(1)}px`);
          fig.style.setProperty("--b-extra", `${(1.15 * intensity).toFixed(2)}px`);
        });
      }

      fig.addEventListener("pointerleave", () => {
        fig.classList.remove("is-focused");
        fig.style.setProperty("--gx", "0px");
        fig.style.setProperty("--gy", "0px");
        fig.style.setProperty("--b-extra", "0px");
        resetQuote();
      });
    }

    // 涂黑条掠过余烬微闪（绝不泄露真名，仅赋予压痕残影感）
    for (const rd of this.archiveEl.querySelectorAll(".redact")) {
      rd.addEventListener("pointerenter", () => {
        if (this.reducedMotion) return;
        rd.classList.add("glint");
        window.setTimeout(() => rd.classList.remove("glint"), 120);
      });
    }

    // 典藏款与太乙星界圆弧悬停共振
    const collector = this.archiveEl.querySelector(".collector");
    const colFig = this.archiveEl.querySelector('[data-sanctum="collector"]');
    if (collector && colFig) {
      colFig.addEventListener("pointerenter", () => { collector.classList.add("is-lit"); this.audio?.playCue("star_tick"); });
      colFig.addEventListener("pointerleave", () => collector.classList.remove("is-lit"));
    }

    const sovereign = this.archiveEl.querySelector(".sovereign");
    const sovL = this.archiveEl.querySelector('[data-sanctum="sov-l"]');
    const sovR = this.archiveEl.querySelector('[data-sanctum="sov-r"]');
    if (sovereign && sovL) {
      sovL.addEventListener("pointerenter", () => { sovereign.classList.add("lit-left"); this.audio?.playCue("star_tick"); });
      sovL.addEventListener("pointerleave", () => sovereign.classList.remove("lit-left"));
    }
    if (sovereign && sovR) {
      sovR.addEventListener("pointerenter", () => { sovereign.classList.add("lit-right"); this.audio?.playCue("star_tick"); });
      sovR.addEventListener("pointerleave", () => sovereign.classList.remove("lit-right"));
    }
  }

  setupTerminal() {
    if (!this.probe) return;
    const rumorEl = this.root.querySelector(".public .rumor");
    this.terminal = new CelestiteTerminal(this.probe, {
      rumorEl,
      sectionEl: this.root,
      sky: this.sky,
      nebula: this.nebula,
      audio: this.audio,
      fx: this.fx,
      reducedMotion: this.reducedMotion,
      onPreload: () => this.deck?.preloadAbyss(),
      onBreach: (opts) => this.unlockRedzone(opts),
      onReset: () => this.lockRedzone(),
    });
  }

  /** 启动全屏 WebGL 封锁崩坏舞台（原位锚定按钮，零像素跳动） */
  unlockRedzone({ animate = true, silentScroll = false, targetStage = 0, anchorRect = null } = {}) {
    if (!this.redzone) return;
    this.redzone.classList.remove("locked");

    if (!animate) {
      this.deck.enter({ animate: false, targetStage: targetStage || 4, silentScroll: true, anchorRect });
      return;
    }

    this.archiveEl?.classList.add("sealed-below");
    this.deck.enter({ animate: true, targetStage, silentScroll, anchorRect });
    ScrollTrigger.refresh();
  }

  /** 玩家在 Stage 3 主动点击终端命令行「> 调取本地截留数据 _」后释放下方完整黑域档案并解锁滚动 */
  unsealArchive({ instant = false } = {}) {
    if (!this.archiveEl) return;
    this.archiveEl.classList.remove("sealed-below");
    this.flatActive = true;
    this.flatDecayT = -1;
    this.bindRedzoneScroll();
    this.bindArchiveActs(instant || this.reducedMotion);
    ScrollTrigger.refresh();

    if (instant) return;

    const targetY = this.archiveEl.getBoundingClientRect().top + window.scrollY - 96;
    if (this.lenis) this.lenis.scrollTo(targetY, { duration: 1.15 });
    else window.scrollTo({ top: targetY, behavior: "smooth" });
  }

  /** 受限档案三幕随滚解冻（第一幕异常与残片 → 第二幕瑶光诗句暖金渗入 → 第三幕典藏/太乙与信号归零） */
  bindArchiveActs(instant = false) {
    for (const st of this.archiveSTs) st.kill();
    this.archiveSTs = [];
    if (!this.archiveEl) return;

    const metaHead = this.archiveEl.querySelector(".rz-meta-head");
    const threats = [...this.archiveEl.querySelectorAll(".threat")];
    const brokenArc = this.archiveEl.querySelector(".rz-broken-arc");
    const readout = this.archiveEl.querySelector("[data-rz-readout]");
    const frag = this.archiveEl.querySelector(".frag");
    const fragLines = frag ? [...frag.querySelectorAll(".fl:not(.gap)")] : [];
    const fragCut = frag?.querySelector(".cut");
    const fragRec = frag?.querySelector("[data-frag-rec]");
    const fragStatus = frag?.querySelector("[data-frag-status]");
    const fragHex = frag?.querySelector("[data-frag-hex]");
    const sanctum = this.archiveEl.querySelector(".rz-sanctum");
    const intro = this.archiveEl.querySelector(".hidden-intro");
    const collector = this.archiveEl.querySelector(".collector");
    const sovereign = this.archiveEl.querySelector(".sovereign");
    const closing = this.archiveEl.querySelector(".closing-signal");

    const allRevealEls = [metaHead, ...threats, brokenArc, readout, ...fragLines, intro, collector, sovereign, closing].filter(Boolean);
    if (instant) {
      gsap.set(allRevealEls, { opacity: 1, y: 0, clearProps: "opacity,transform" });
      if (fragRec) {
        fragRec.classList.remove("is-parsing");
        fragRec.classList.add("is-done");
      }
      if (fragStatus) fragStatus.textContent = "本地残片解析完成";
      if (fragHex) fragHex.textContent = "0x7F3A // OK";
      sanctum?.classList.add("is-warm");
      return;
    }

    // 重置残片解析器初始态
    if (fragRec) fragRec.classList.remove("is-parsing", "is-done");
    if (fragStatus) fragStatus.textContent = "正在解析本地残片...";
    if (fragHex) fragHex.textContent = "0x7F3A";

    // 第一幕开头：眉标、6 艘异常剪影、断弧基线与注脚立即随解锁轻缓升起
    gsap.fromTo([metaHead, ...threats, brokenArc, readout].filter(Boolean),
      { opacity: 0, y: 16 },
      { opacity: 1, y: 0, duration: 0.85, stagger: 0.08, ease: "power3.out", clearProps: "transform" });

    // 第一幕下半：宏观定性残档 + 本地残片动态校验解析
    if (frag && fragLines.length) {
      gsap.set(fragLines, { opacity: 0, y: 8 });
      this.archiveSTs.push(ScrollTrigger.create({
        trigger: frag,
        start: "top 82%",
        once: true,
        onEnter: () => {
          const headLines = fragLines.slice(0, 3);
          const tailLines = fragLines.slice(3);
          gsap.to(headLines, { opacity: 1, y: 0, duration: 0.5, stagger: 0.24, ease: "power2.out", clearProps: "transform" });
          if (fragCut) {
            window.setTimeout(() => {
              fragCut.classList.add("scar-flash");
              window.setTimeout(() => fragCut.classList.remove("scar-flash"), 480);
            }, 340);
          }
          // 停顿后启动本地残片解析（弧线进度 + 校验码跳变 → 解析完成）
          window.setTimeout(() => {
            gsap.to(tailLines, { opacity: 1, y: 0, duration: 0.55, stagger: 0.18, ease: "power2.out", clearProps: "transform" });
            if (fragRec) {
              requestAnimationFrame(() => fragRec.classList.add("is-parsing"));
            }
            const hexSteps = ["0x7F3A · 28%", "0x7F4C · 61%", "0x7F6E · 89%"];
            hexSteps.forEach((txt, idx) => {
              window.setTimeout(() => {
                if (fragHex && !fragRec?.classList.contains("is-done")) fragHex.textContent = txt;
              }, 220 + idx * 290);
            });
            window.setTimeout(() => {
              if (fragRec) {
                fragRec.classList.remove("is-parsing");
                fragRec.classList.add("is-done");
              }
              if (fragStatus) fragStatus.textContent = "本地残片解析完成";
              if (fragHex) fragHex.textContent = "0x7F3A // OK";
              this.audio?.playCue("star_tick");
            }, 1200);
          }, 960);
        },
      }));
    }

    // 第二幕：瑶光诗句浮现 + 冷蓝黑域缓缓渗入一丝暗金微光
    if (intro) {
      gsap.set(intro, { opacity: 0, y: 18 });
      this.archiveSTs.push(ScrollTrigger.create({
        trigger: intro,
        start: "top 82%",
        once: true,
        onEnter: () => {
          sanctum?.classList.add("is-warm");
          gsap.to(intro, { opacity: 1, y: 0, duration: 1.05, ease: "power3.out", clearProps: "transform" });
        },
      }));
    }

    // 第三幕：典藏款 & 太乙逐幕庄严显现
    for (const block of [collector, sovereign]) {
      if (!block) continue;
      gsap.set(block, { opacity: 0, y: 22 });
      this.archiveSTs.push(ScrollTrigger.create({
        trigger: block,
        start: "top 82%",
        once: true,
        onEnter: () => gsap.to(block, { opacity: 1, y: 0, duration: 1.0, ease: "power3.out", clearProps: "transform" }),
      }));
    }

    // 终幕信号归零：滚入视口时开始由余振平滑衰减为死寂平直
    if (closing) {
      gsap.set(closing, { opacity: 0, y: 12 });
      this.archiveSTs.push(ScrollTrigger.create({
        trigger: closing,
        start: "top 88%",
        once: true,
        onEnter: () => {
          this.flatDecayT = 0;
          gsap.to(closing, { opacity: 1, y: 0, duration: 0.9, ease: "power2.out", clearProps: "transform" });
        },
      }));
    }
  }

  lockRedzone() {
    this.deck?.reset();
    this.redzoneST?.kill();
    this.redzoneST = null;
    this.flatST?.kill();
    this.flatST = null;
    for (const st of this.archiveSTs) st.kill();
    this.archiveSTs = [];
    this.flatActive = false;
    this.flatDecayT = -1;
    this.archiveEl?.querySelector(".rz-sanctum")?.classList.remove("is-warm");
    this.archiveEl?.classList.add("sealed-below");
    this.redzone?.classList.add("locked");
    ScrollTrigger.refresh();
  }

  /** 仅在残片展开后绑定全黑域滚动暗场、顶栏黑域态维持与音轨切回（离开进入「Ⅹ 致谢」时全部复原） */
  bindRedzoneScroll() {
    this.redzoneST?.kill();
    this.flatST?.kill();
    if (this.immediate || !this.probe || !this.redzone) return;

    this.flatST = ScrollTrigger.create({
      trigger: this.archiveEl,
      start: "top bottom",
      end: "bottom top",
      onToggle: (st) => { this.flatActive = st.isActive; },
    });

    this.redzoneST = ScrollTrigger.create({
      trigger: this.probe,
      start: "top 75%",
      endTrigger: this.redzone,
      end: "bottom 55%",
      onUpdate: (self) => {
        const p = self.progress;
        const dIn = clamp01(p / 0.10);
        const dOut = clamp01((1 - p) / 0.10);
        const dark = Math.min(dIn, dOut);
        this.sky?.setDarkness(dark);
        if (this.nebula?.root) this.nebula.root.style.opacity = (1 - dark * 0.96).toFixed(3);
        const inRz = dark > 0.55;
        const restoreLoc = p > 0.5 ? { code: "CREDITS", name: "致谢" } : { code: "CELESTINE", name: "天青素" };
        this.deck.setPageHijack(inRz, { code: "● ACTIVE", name: "N.00██ · SEALED", restoreLoc });
      },
      onEnter: () => this.audio?.setMode("celestite"),
      onEnterBack: () => this.audio?.setMode("celestite"),
      onLeave: () => {
        this.sky?.setDarkness(0);
        this.sky?.setAnomaly({ freeze: 0, driftDown: 0, voidRadius: 0 });
        if (this.nebula?.root) this.nebula.root.style.opacity = "1";
        this.deck.setPageHijack(false, { restoreLoc: { code: "CREDITS", name: "致谢" } });
        this.fx?.setLevel(0);
        this.audio?.setMode("starsystem");
      },
      onLeaveBack: () => {
        this.sky?.setDarkness(0);
        this.sky?.setAnomaly({ freeze: 0, driftDown: 0, voidRadius: 0 });
        if (this.nebula?.root) this.nebula.root.style.opacity = "1";
        this.deck.setPageHijack(false, { restoreLoc: { code: "CELESTINE", name: "天青素" } });
        this.fx?.setLevel(0);
        this.audio?.setMode("starsystem");
      },
    });
  }

  /** 无头截图专用：展开至指定封锁阶段（0=墙皮碎裂, 1=暗红深渊+血红北极星徽记, 2=GPU过载泥化, 25=CRT坍缩线, 3=极简废墟, 4=完整受限区） */
  captureDeckStage(stage = 0) {
    this.terminal?.completeInstant();
    this.redzone.classList.remove("locked");
    this.archiveEl?.classList.toggle("sealed-below", stage < 4);
    if (stage === 2 || stage === 25) {
      this.deck.enter({ animate: false, targetStage: 1, silentScroll: true });
      this.deck.applyStage(2, { instant: true });
      this.deck.overloadT = stage === 25 ? 1.35 : 0.65;
      this.deck.collapseAmt = stage === 25 ? 0.66 : 0;
      this.deck.blackout = false;
      // 多跑几帧激活 Ping-Pong FBO 泥化残影，让截图能看到真实 GPU 泥化效果
      for (let i = 0; i < 6; i++) {
        this.deck.t += 0.04;
        this.deck.draw(0.04);
      }
    } else {
      this.deck.enter({ animate: false, targetStage: stage, silentScroll: true });
      for (let i = 0; i < 4; i++) {
        this.deck.t += 0.03;
        this.deck.draw(0.03);
      }
    }
    this.fx?.draw();
  }

  forceUnlockForCapture() {
    this.captureDeckStage(4);
  }

  setupReveals(instant) {
    if (instant) return;
    const head = this.root.querySelector(".chapter");
    const specimen = this.root.querySelector(".specimen");
    const mats = [...this.root.querySelectorAll(".material")];
    const pub = this.root.querySelector(".public");

    const h2 = head.querySelector("h2"), lat = head.querySelector(".latin"), sub = head.querySelector("p"), num = head.querySelector(".numeral");
    gsap.set([lat, sub], { opacity: 0, y: 10 });
    gsap.set(h2, { opacity: 0, y: 16 });
    if (num) gsap.set(num, { opacity: 0, y: -12 });

    ScrollTrigger.create({
      trigger: this.root.querySelector(".cel-public"), start: "top bottom", end: "bottom top",
      onToggle: (st) => { this.active = st.isActive; },
    });
    ScrollTrigger.create({
      trigger: head, start: "top 85%", once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        if (num) tl.to(num, { opacity: 1, y: 0, duration: 1.0, ease: "power3.out" }, 0);
        tl.to(lat, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, 0.04)
          .to(h2, { opacity: 1, y: 0, duration: 0.85, ease: "power4.out" }, 0.1)
          .to(sub, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 0.22);
      },
    });

    gsap.set(mats, { opacity: 0, y: 18 });
    ScrollTrigger.create({
      trigger: this.root.querySelector(".materials"), start: "top 84%", once: true,
      onEnter: () => gsap.to(mats, { opacity: 1, y: 0, duration: 0.8, stagger: 0.14, ease: "power3.out" }),
    });
    if (pub) {
      gsap.set(pub, { opacity: 0, y: 16 });
      ScrollTrigger.create({ trigger: pub, start: "top 86%", once: true, onEnter: () => gsap.to(pub, { opacity: 1, y: 0, duration: 0.9, ease: "power3.out" }) });
    }
    if (this.probe) {
      gsap.set(this.probe, { opacity: 0, y: 16 });
      ScrollTrigger.create({ trigger: this.probe, start: "top 86%", once: true, onEnter: () => gsap.to(this.probe, { opacity: 1, y: 0, duration: 0.85, ease: "power3.out" }) });
    }
  }

  frame(dt) {
    if (this.active || this.flatActive) this.t += dt;
    if (this.active) {
      this.drawTesseract();
      if (!this.reducedMotion) this.updateRoses(dt);
    }
    if (this.deck?.active) this.deck.frame(dt);
    this.fx?.frame(dt);
    if (this.flatActive && !this.reducedMotion) {
      if (this.flatDecayT >= 0) this.flatDecayT += dt;
      this.drawFlatline(this.t);
    }
  }
}

// ================================================================ Ⅹ 致谢（流转星轨 + 差速同心弧 + 轻微视差，首尾呼应封面浑天仪）
export class CreditsSection {
  constructor(root, { immediate = false, reducedMotion = false } = {}) {
    this.root = root;
    this.reducedMotion = reducedMotion;
    this.canvas = root.querySelector("canvas.closing-trails");
    this.ctx = this.canvas.getContext("2d");
    this.W = 1080;
    this.H = 720;
    this.t = 0;
    this.mx = 0;
    this.my = 0;
    this.targetMx = 0;
    this.targetMy = 0;
    this.active = immediate;

    this.trails = this.makeTrails();
    if (!reducedMotion) {
      window.addEventListener("pointermove", (e) => {
        this.targetMx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        this.targetMy = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      }, { passive: true });
    }
    this.resize();
    this.setupReveals(immediate || reducedMotion);
  }

  makeTrails() {
    let s = 12079;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const widths = [0.5, 0.65, 0.85, 1.05];
    return Array.from({ length: 165 }, (_, i) => ({
      r: 92 + 760 * Math.pow(rand(), 1.24),
      a0: rand() * TAU,
      da: ((8 + rand() * 28) * Math.PI) / 180,
      op: 0.06 + rand() * 0.19,
      w: widths[Math.floor(rand() * widths.length)],
      spd: 0.65 + rand() * 0.75,
      phase: rand() * TAU,
      starTip: i < 26,
    }));
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.canvas.width = Math.round(this.W * dpr);
    this.canvas.height = Math.round(this.H * dpr);
    this.draw();
  }

  draw() {
    const ctx = this.ctx, W = this.W, H = this.H;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const cx = W / 2 - this.mx * 9;
    const cy = 360 - this.my * 6;
    const baseRot = this.reducedMotion ? 0 : this.t * 0.055;
    ctx.lineCap = "round";
    for (const tr of this.trails) {
      const aStart = tr.a0 + baseRot * tr.spd;
      const aEnd = aStart + tr.da;
      const breath = this.reducedMotion ? 1 : (0.82 + 0.18 * Math.sin(this.t * 1.1 + tr.phase));
      ctx.strokeStyle = `rgba(${LINE_RGB}, ${(tr.op * breath).toFixed(3)})`;
      ctx.lineWidth = tr.w;
      ctx.beginPath();
      ctx.arc(cx, cy, tr.r, aStart, aEnd);
      ctx.stroke();

      if (tr.starTip) {
        const tx = cx + tr.r * Math.cos(aEnd);
        const ty = cy + tr.r * Math.sin(aEnd);
        ctx.fillStyle = `rgba(232, 248, 252, ${(0.42 + 0.38 * breath).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(tx, ty, 1.35, 0, TAU);
        ctx.fill();
      }
    }

    // 内侧精密同心差速双弧 + 极淡虚线分度环
    const cw = this.reducedMotion ? 0 : this.t * 0.11;
    const ccw = this.reducedMotion ? 0 : -this.t * 0.08;
    for (const [r, a0, a1, op, spin] of [
      [118, -200, 24, 0.36, cw],
      [148, -145, -18, 0.22, ccw],
      [182, 25, 130, 0.15, cw * 0.7],
    ]) {
      ctx.strokeStyle = `rgba(${CYAN_RGB}, ${op})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(cx, cy, r, (a0 * Math.PI) / 180 + spin, (a1 * Math.PI) / 180 + spin);
      ctx.stroke();
    }

    ctx.save();
    ctx.strokeStyle = `rgba(${LINE_RGB}, 0.14)`;
    ctx.lineWidth = 0.7;
    ctx.setLineDash([1.5, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, 134, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  setupReveals(instant) {
    if (instant) return;
    const head = this.root.querySelector(".chapter");
    const cr = this.root.querySelector(".cr");
    const closing = this.root.querySelector(".closing");

    const h2 = head.querySelector("h2"), lat = head.querySelector(".latin"), num = head.querySelector(".numeral");
    gsap.set(lat, { opacity: 0, y: 10 });
    gsap.set(h2, { opacity: 0, y: 16 });
    if (num) gsap.set(num, { opacity: 0, y: -12 });
    if (cr) gsap.set(cr, { opacity: 0, y: 18 });

    ScrollTrigger.create({
      trigger: closing, start: "top bottom", end: "bottom top",
      onToggle: (st) => { this.active = st.isActive; },
    });
    ScrollTrigger.create({
      trigger: head, start: "top 85%", once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        if (num) tl.to(num, { opacity: 1, y: 0, duration: 1.0, ease: "power3.out" }, 0);
        tl.to(lat, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, 0.04)
          .to(h2, { opacity: 1, y: 0, duration: 0.85, ease: "power4.out" }, 0.1);
      },
    });
    if (cr) ScrollTrigger.create({ trigger: cr, start: "top 85%", once: true, onEnter: () => gsap.to(cr, { opacity: 1, y: 0, duration: 0.85, ease: "power3.out" }) });
  }

  frame(dt) {
    if (!this.active) return;
    this.t += dt;
    const damp = dt <= 0 ? 1 : 1 - Math.exp(-dt * 3.0);
    this.mx += (this.targetMx - this.mx) * damp;
    this.my += (this.targetMy - this.my) * damp;
    this.draw();
  }
}
