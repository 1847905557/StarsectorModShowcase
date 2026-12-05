// 信息封锁惊悚崩坏主控引擎（真 WebGL 双 FBO + Three.js 3D 墙皮碎裂 + 3D 字符深渊 + 混乱暗红深渊
// + 暴烈 DOM 逐字涂黑与全站 Ⅰ～Ⅹ 全域污染 + 四角监控边框与光标 TRK 追踪）

import { trackReelForeground } from "../core/reel-prefetch.js";
import { canvasMono } from "../core/fonts.js";
import { clamp01 } from "../core/timeline.js";
import { GLHorrorEngine } from "./gl-horror.js";

// Three.js 深渊舞台（~709 KB）改为动态懒加载：首屏 0 KB 阻塞，仅在天青石终端首次触发禁词时静默预热
let _abyssStagePromise = null;
function loadAbyssStage() {
  if (!_abyssStagePromise) _abyssStagePromise = trackReelForeground(import("./abyss-stage.js")).then((m) => m.AbyssStage);
  return _abyssStagePromise;
}

const GLITCH_GLYPHS = ["▯", "█", "▓", "7", "F", "3", "A", "?", "×", "0"];

// ============================================================================
// 1. 全屏 WebGL 硬边残缺层 + 四角监控/光标 TRK 追踪 HUD + SVG 真实像素置换 + 全站 Ⅰ～Ⅹ 暴力 DOM 涂黑
// ============================================================================
export class ViewportCorruption {
  constructor({ reducedMotion = false } = {}) {
    this.reducedMotion = reducedMotion;
    this.level = 0; // 0=正常, 1=首击压暗+天青石暴烈抹杀, 2=二击全站污染+硬边黑洞+四角边框与TRK追踪, 3=三击临界
    this.hudOnly = false; // 阶段 A/B 时关闭搜索叠加 WebGL，但保持四角监控卡口与光标 TRACK 锁定框无缝延续！
    this.t = 0;
    this.mx = 0.5;
    this.my = 0.5;
    this.mxPx = -1;
    this.myPx = -1;
    this.trail = [];
    this.singleCut = 0;

    // SVG 像素置换冲量 & 阻尼屏震状态
    this.impT = 99;
    this.impPeak = 0;
    this.impResidual = 0;
    this.impAfter = 0;
    this.shakePx = 0;
    this.curScale = 0;

    // 全站真实 DOM 涂黑备份与懒感染观察器（劫后余生时 100% 完整复原）
    this.savedDOM = [];
    this.infectedEls = new Set();
    this.scrollObserver = null;
    this.leakTimer = null;
    this.redactedSpans = [];
    this.timers = [];

    // 左下角底层监控暗流日志（从第 1 次搜天青石起逐级失控，最多保留 6 行）
    this.feedLines = [];
    this.feedTimers = [];
    this.feedStage = 0; // 1/2/3 搜索态, 4=阶段A(轻微抖动), 5=阶段B(持续微抖+拉闸加剧)
    this.feedHoldBoost = 0;

    this.mountSvgFilter();
    this.mountOverlayGL();
    this.mountHudCanvas();
    this.bindPointer();
  }

  mountSvgFilter() {
    if (document.getElementById("polaris-tear-svg")) {
      this.dispEl = document.getElementById("polaris-tear-disp");
      this.turbEl = document.getElementById("polaris-tear-turb");
      return;
    }
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.id = "polaris-tear-svg";
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:fixed;width:0;height:0;pointer-events:none;";
    svg.innerHTML = `
      <defs>
        <filter id="polaris-tear" x="-6%" y="-4%" width="112%" height="108%">
          <feTurbulence id="polaris-tear-turb" type="fractalNoise" baseFrequency="0.002 0.17" numOctaves="2" seed="7" result="noise"/>
          <feDisplacementMap id="polaris-tear-disp" in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
      </defs>
    `;
    document.body.appendChild(svg);
    this.dispEl = svg.querySelector("#polaris-tear-disp");
    this.turbEl = svg.querySelector("#polaris-tear-turb");
  }

  mountOverlayGL() {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "fx-horror-layer";
    this.canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(this.canvas);
    this.glEngine = new GLHorrorEngine(this.canvas, { alpha: true });
  }

  /** 轻量 2D HUD 层：仅绘制四角监控卡口边框、监控戳、鼠标幽灵方块拖影与 TRK 实时追踪读数（零空框、零霓虹杠） */
  mountHudCanvas() {
    this.hudCanvas = document.createElement("canvas");
    this.hudCanvas.className = "fx-hud-layer";
    this.hudCanvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(this.hudCanvas);
    this.hudCtx = this.hudCanvas.getContext("2d");
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  bindPointer() {
    window.addEventListener("pointermove", (e) => {
      this.mxPx = e.clientX;
      this.myPx = e.clientY;
      this.mx = clamp01(e.clientX / Math.max(1, window.innerWidth));
      this.my = clamp01(e.clientY / Math.max(1, window.innerHeight));
      if (this.level >= 2) {
        this.trail.push({ x: e.clientX, y: e.clientY, age: 0 });
        if (this.trail.length > 14) this.trail.shift();
      }
    }, { passive: true });
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.dpr = dpr;
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.glEngine?.resize(this.W, this.H, dpr);
    if (this.hudCanvas) {
      this.hudCanvas.width = Math.round(this.W * dpr);
      this.hudCanvas.height = Math.round(this.H * dpr);
    }
    if (this.level > 0) this.draw();
  }

  schedule(fn, ms) {
    const id = window.setTimeout(() => {
      this.timers = this.timers.filter((x) => x !== id);
      fn();
    }, ms);
    this.timers.push(id);
    return id;
  }

  clearTimers() {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
    if (this.leakTimer) {
      window.clearInterval(this.leakTimer);
      this.leakTimer = null;
    }
  }

  clearFeed() {
    for (const id of this.feedTimers) window.clearTimeout(id);
    this.feedTimers = [];
    this.feedLines = [];
    this.feedStage = 0;
    this.feedHoldBoost = 0;
  }

  setFeedHoldBoost(v) {
    this.feedHoldBoost = Math.max(0, Math.min(1, v || 0));
  }

  pushFeedLine(text, tone = "dim") {
    this.feedLines.push({ text, tone, age: 0 });
    while (this.feedLines.length > 6) this.feedLines.shift();
    if (this.level > 0) this.drawHud();
  }

  pushFeedSequence(entries, { instant = false, stage = null } = {}) {
    if (stage != null) this.feedStage = stage;
    for (const item of entries) {
      if (instant || this.reducedMotion || !item.delay) {
        this.pushFeedLine(item.text, item.tone || "dim");
      } else {
        const id = window.setTimeout(() => {
          this.feedTimers = this.feedTimers.filter((x) => x !== id);
          if (this.level > 0) this.pushFeedLine(item.text, item.tone || "dim");
        }, item.delay);
        this.feedTimers.push(id);
      }
    }
  }

  /** 触发沉重阻尼屏震 + SVG <feDisplacementMap> 真实像素水平错位冲量爆发与回弹 */
  triggerImpact({ peakScale = 64, residualScale = 0, shakePx = 11, aftershock = 16 } = {}) {
    if (this.reducedMotion) return;
    this.impT = 0;
    this.impPeak = peakScale;
    this.impResidual = residualScale;
    this.impAfter = aftershock;
    this.shakePx = shakePx;
    if (this.turbEl) this.turbEl.setAttribute("seed", String(3 + Math.floor(Math.random() * 60)));
    document.querySelector("main")?.classList.add("svg-tear-on");
  }

  /** 第 1 次搜「天青石」：180ms 暴烈高对比血红/冷白痉挛抖动 + 乱码跳变 → 狠狠砸死为不可再点的沉重漆黑块 */
  slamRumorRedaction(rumorEl, { instant = false } = {}) {
    if (!rumorEl || rumorEl.dataset.murdered) return;
    rumorEl.dataset.murdered = "1";
    rumorEl.setAttribute("tabindex", "-1");
    rumorEl.setAttribute("aria-disabled", "true");
    const origHtml = rumorEl.innerHTML;
    this.savedDOM.push({ el: rumorEl, html: origHtml, cls: ["redacted-slam", "rumor-spasm", "instant"], dataKey: "murdered", restoreTab: true });

    if (instant || this.reducedMotion) {
      rumorEl.classList.add("redacted-slam", "instant");
      return;
    }

    rumorEl.classList.add("rumor-spasm");
    const frames = ["0x7F3A", "▯▯▯", "█7F█", "天▯石", "███"];
    frames.forEach((txt, idx) => {
      this.schedule(() => {
        if (rumorEl.dataset.murdered) rumorEl.textContent = txt;
      }, idx * 34);
    });

    this.schedule(() => {
      if (!rumorEl.dataset.murdered) return;
      rumorEl.textContent = "天青石";
      rumorEl.classList.remove("rumor-spasm");
      rumorEl.classList.add("redacted-slam");
    }, 185);
  }

  /** 对单个 DOM 块执行强刺激的血红痉挛→带红疤漆黑块吞噬（标题确定性必涂，绝不随机漏掉两字标题如“致谢”） */
  infectElement(el, { ratio = 0.66, instant = false, baseDelay = 0, maxSpan = 960 } = {}) {
    if (!el || this.infectedEls.has(el)) return;
    if (el.closest(".probe, .redzone, .rumor")) return;
    this.infectedEls.add(el);
    this.savedDOM.push({ el, html: el.innerHTML, tag: "site-redact" });

    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let n;
    while ((n = walker.nextNode())) {
      if (n.parentElement?.closest(".rumor, .probe, .redzone, script, style, svg")) continue;
      if (n.nodeValue && n.nodeValue.trim().length > 0) textNodes.push(n);
    }
    if (!textNodes.length) return;

    const spans = [];
    let s = 3191 + this.infectedEls.size * 131;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const isHead = /^(H1|H2|H3|H4|DT)$/.test(el.tagName) || el.classList.contains("latin") || el.classList.contains("numeral") || el.classList.contains("name");

    for (const tn of textNodes) {
      const txt = tn.nodeValue;
      const frag = document.createDocumentFragment();
      // 标题/编号/短字段确定性起手必涂黑，绝不随机漏网！
      let inMask = isHead ? true : rand() < ratio;
      for (let i = 0; i < txt.length; i++) {
        const ch = txt[i];
        if (!isHead && i % 4 === 0) inMask = rand() < ratio;
        if (isHead && txt.length > 6 && i % 5 === 0) inMask = rand() < 0.82;
        if (inMask && !/\s|[，。、“”".,·—]/.test(ch)) {
          const sp = document.createElement("span");
          sp.className = "dom-ch";
          sp.dataset.orig = ch;
          sp.textContent = ch;
          frag.appendChild(sp);
          spans.push({ sp, order: i * 1.1 + rand() * 8 });
        } else {
          frag.appendChild(document.createTextNode(ch));
        }
      }
      tn.parentNode.replaceChild(frag, tn);
    }

    if (!spans.length) return;
    spans.sort((a, b) => a.order - b.order);
    if (instant || this.reducedMotion) {
      for (const { sp } of spans) {
        sp.classList.add("blk");
        this.redactedSpans.push(sp);
      }
      return;
    }

    const total = spans.length;
    for (let i = 0; i < total; i++) {
      const { sp } = spans[i];
      const fireAt = baseDelay + Math.round((i / total) * maxSpan) + Math.floor(rand() * 26);
      const g1 = GLITCH_GLYPHS[i % GLITCH_GLYPHS.length];
      const g2 = GLITCH_GLYPHS[(i + 3) % GLITCH_GLYPHS.length];
      this.schedule(() => {
        sp.classList.add("spasm");
        sp.textContent = g1;
        this.schedule(() => { sp.textContent = g2; }, 55);
        this.schedule(() => {
          sp.classList.remove("spasm");
          sp.classList.add("blk");
          sp.textContent = sp.dataset.orig;
          this.redactedSpans.push(sp);
        }, 135);
      }, fireAt);
    }
  }

  /** 真正覆盖「整个网页」所有可见文本元素的全域涂黑（TreeWalker 扫遍 <main> 内 00 封面 ～ Ⅹ 致谢全部节点，绝不漏任何一条！） */
  redactEntireSite(celestineRoot, { instant = false } = {}) {
    if (this.siteInfected) return;
    this.siteInfected = true;

    const main = document.querySelector("main");
    if (!main) return;

    // 扫描整个 <main> 中每一个含真实文本的叶子块容器（仅跳过 .probe 终端本体与 .redzone 尚未解锁区）
    const leafSet = new Set();
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      const p = node.parentElement;
      if (!p || p.closest(".probe, .redzone, .rumor, script, style, svg, canvas")) continue;
      // 向上找最近的排版块元素（避免拆碎行内 <em>/<span> 的父级结构）
      const block = p.closest("h1, h2, h3, h4, p, blockquote, dt, dd, figcaption, cite, .numeral, .latin, .name, .role, .public, .tree-cap, .stage-meta span, .cr h4") || p;
      if (!block.closest(".probe, .redzone")) leafSet.add(block);
    }

    const immediateEls = [];
    const preEls = [];
    const lazyEls = [];

    let idx = 0;
    for (const el of leafSet) {
      const sec = el.closest("section");
      const secId = sec?.id || "";
      if (secId === "celestine" || secId === "credits") {
        // 第九章与正下方第十章「致谢」（包括致谢标题、X、Contributors、Lead、致谢人名、版权小字、于是星就此复归）全部立即爆发吞噬！
        immediateEls.push(el);
      } else {
        // 其余 00 封面 ～ Ⅷ 学员：一半以上立即预涂黑（保证一往上滚立即可见满目疮痍），另一半挂观察器当面活体继续吞噬！
        const isHead = /^(H1|H2|H3|H4|DT)$/.test(el.tagName) || el.classList.contains("latin") || el.classList.contains("numeral");
        if (isHead || idx % 2 === 0) preEls.push(el);
        else lazyEls.push(el);
      }
      idx++;
    }

    immediateEls.forEach((el, i) => {
      this.infectElement(el, { ratio: 0.72, instant, baseDelay: Math.min(i * 42, 460), maxSpan: 840 });
    });
    for (const el of preEls) {
      this.infectElement(el, { ratio: 0.62, instant: true });
    }

    if (!instant && typeof IntersectionObserver !== "undefined" && lazyEls.length) {
      this.scrollObserver = new IntersectionObserver((entries) => {
        for (const ent of entries) {
          if (ent.isIntersecting && this.level >= 2) {
            this.infectElement(ent.target, { ratio: 0.72, instant: false, baseDelay: 30, maxSpan: 640 });
            this.scrollObserver?.unobserve(ent.target);
          }
        }
      }, { threshold: 0.12 });
      for (const el of lazyEls) this.scrollObserver.observe(el);
    } else {
      for (const el of lazyEls) this.infectElement(el, { ratio: 0.62, instant: true });
    }

    if (!instant && !this.reducedMotion && !this.leakTimer) {
      this.leakTimer = window.setInterval(() => {
        if (this.level < 2 || !this.redactedSpans.length) return;
        for (let k = 0; k < 5; k++) {
          const sp = this.redactedSpans[Math.floor(Math.random() * this.redactedSpans.length)];
          if (!sp || !sp.isConnected) continue;
          sp.classList.add("leak");
          sp.textContent = GLITCH_GLYPHS[Math.floor(Math.random() * GLITCH_GLYPHS.length)];
          window.setTimeout(() => {
            if (!sp.isConnected) return;
            sp.classList.remove("leak");
            sp.textContent = sp.dataset.orig || "";
          }, 95);
        }
      }, 160);
    }
  }

  /** 仅清除 <main> 上的 SVG 撕裂滤镜与位移动画（进全屏 WebGL 舞台时调用，不影响 DOM 涂黑） */
  clearSvgTear() {
    const main = document.querySelector("main");
    if (main) {
      main.classList.remove("svg-tear-on");
      main.style.transform = "";
    }
    this.impT = 99;
    this.impResidual = 0;
    this.curScale = 0;
    if (this.dispEl) this.dispEl.setAttribute("scale", "0");
  }

  /** 100% 完整还原全站所有章节的原始 DOM 与 SVG 滤镜 */
  restoreDOM({ settleRumor = false } = {}) {
    this.clearTimers();
    this.scrollObserver?.disconnect();
    this.scrollObserver = null;
    for (let i = this.savedDOM.length - 1; i >= 0; i--) {
      const rec = this.savedDOM[i];
      if (rec.cls) rec.el.classList.remove(...(Array.isArray(rec.cls) ? rec.cls : [rec.cls]));
      if (rec.dataKey) delete rec.el.dataset[rec.dataKey];
      if (rec.restoreTab) {
        rec.el.setAttribute("tabindex", "0");
        rec.el.removeAttribute("aria-disabled");
      }
      rec.el.innerHTML = rec.html;
    }
    this.savedDOM = [];
    this.infectedEls.clear();
    this.redactedSpans = [];
    this.siteInfected = false;

    // 兜底复原正文「天青石」：因为第 2 击备份 .public.innerHTML 时已带入 redacted-slam，需同步抹净还原本字
    for (const r of document.querySelectorAll(".public .rumor")) {
      r.classList.remove("redacted-slam", "rumor-spasm", "instant");
      delete r.dataset.murdered;
      r.textContent = "天青石";
      if (settleRumor) {
        r.classList.add("is-settled");
        r.removeAttribute("role");
        r.removeAttribute("tabindex");
        r.removeAttribute("aria-disabled");
      } else {
        r.classList.remove("is-settled");
        r.setAttribute("role", "button");
        r.setAttribute("tabindex", "0");
        r.removeAttribute("aria-disabled");
      }
    }

    const main = document.querySelector("main");
    if (main) {
      main.classList.remove("svg-tear-on");
      main.style.transform = "";
    }
    this.impT = 99;
    this.impResidual = 0;
    this.curScale = 0;
    if (this.dispEl) this.dispEl.setAttribute("scale", "0");
  }

  setLevel(lvl) {
    this.level = lvl;
    this.hudOnly = false;
    const b = document.body.classList;
    b.toggle("anom-1", lvl === 1);
    b.toggle("anom-2", lvl === 2);
    b.toggle("anom-3", lvl === 3);
    if (lvl === 0) {
      this.singleCut = 0;
      this.trail = [];
      this.clearFeed();
      this.canvas.style.opacity = "0";
      if (this.hudCanvas) {
        this.hudCanvas.style.opacity = "0";
        this.hudCtx?.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height);
      }
      this.restoreDOM();
    } else {
      this.canvas.style.opacity = "1";
      if (this.hudCanvas) this.hudCanvas.style.opacity = "1";
      this.draw();
    }
  }

  /** 阶段 A/B 专用：隐藏搜索态 WebGL 叠加层，但保留四角监控卡口、左下角监控暗流与光标 TRACK 追踪框无缝延续！ */
  setHudOnly(on, lvl = 2) {
    this.hudOnly = on;
    if (on) {
      this.level = lvl;
      this.canvas.style.opacity = "0";
      if (this.hudCanvas) this.hudCanvas.style.opacity = "1";
      this.drawHud();
    } else {
      this.level = 0;
      this.trail = [];
      this.clearFeed();
      this.canvas.style.opacity = "0";
      if (this.hudCanvas) {
        this.hudCanvas.style.opacity = "0";
        this.hudCtx?.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height);
      }
    }
  }

  triggerSingleCut(strength = 0.28) {
    if (this.reducedMotion) return;
    this.singleCut = Math.min(0.36, strength);
  }

  /** 绘制四角监控边框 + 角落监控戳 + 光标幽灵方块拖影与 TRK 实时追踪坐标（仅在搜索受限态） */
  drawHud() {
    const ctx = this.hudCtx;
    if (!ctx || !this.W || !this.H) return;
    const W = this.W, H = this.H, lvl = this.level;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (lvl <= 0) return;

    // 四角监控卡口与边线（Level 2 起锁定全屏边界）
    if (lvl >= 2) {
      const op = lvl === 3 ? 0.56 : 0.36;
      ctx.strokeStyle = `rgba(196, 44, 52, ${op})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(10.5, 62.5, W - 21, H - 73);

      const arm = 26;
      ctx.strokeStyle = `rgba(232, 68, 76, ${(op + 0.24).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      const corners = [
        [10, 62, 1, 1], [W - 10, 62, -1, 1],
        [10, H - 10, 1, -1], [W - 10, H - 10, -1, -1],
      ];
      for (const [cx, cy, sx, sy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + sy * arm);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + sx * arm, cy);
        ctx.stroke();
      }
    }

    // 左下角无边框暗流监控日志（最多 6 行，贴边自下而上生长，不挡正文）
    ctx.save();
    ctx.font = `11px ${canvasMono}`;
    ctx.textAlign = "left";
    ctx.shadowColor = "rgba(0, 0, 0, 0.92)";
    ctx.shadowBlur = 7;

    const lines = this.feedLines.length
      ? this.feedLines
      : [{
          text: lvl === 1 ? "[FARER-MON] QUERY INTERCEPTED // KEYWORD: #0x7F3A"
            : lvl === 2 ? "[TRACE] UNAUTHORIZED REPEAT QUERY — SESSION FLAGGED"
            : "[ALERT] COUNTER-TRACE LOCKING LOCAL ENDPOINT...",
          tone: lvl === 1 ? "dim" : lvl === 2 ? "alert" : "hot",
          age: 1,
        }];

    const TONE_RGB = {
      dim: "136, 174, 188",
      cold: "174, 224, 238",
      warn: "224, 134, 138",
      alert: "240, 82, 90",
      hot: "255, 74, 84",
      crit: "255, 226, 228",
    };

    const lineH = 16.5;
    const baseY = H - 20;
    const count = lines.length;

    // 阶段 A (feedStage === 4) 与阶段 B (feedStage === 5)：给左下角监控暗流施加克制的离散微震（不糊字，增强失稳压迫感）
    let blockJx = 0;
    let blockJy = 0;
    const tremorOn = !this.reducedMotion && this.feedStage >= 4;
    if (tremorOn) {
      const hz = this.feedStage === 4 ? 14 : (18 + this.feedHoldBoost * 10);
      const tStep = Math.floor(this.t * hz);
      const h1 = Math.abs(Math.sin(tStep * 12.9898) * 43758.5453) % 1;
      const h2 = Math.abs(Math.sin(tStep * 78.233 + 1.7) * 43758.5453) % 1;
      const amp = this.feedStage === 4 ? 0.95 : (1.45 + this.feedHoldBoost * 1.05);
      blockJx = (h1 - 0.5) * 2 * amp;
      blockJy = (h2 - 0.5) * 2 * amp * 0.72;
    }

    for (let i = 0; i < count; i++) {
      const item = lines[i];
      const fromBottom = count - 1 - i;
      const y = baseY - fromBottom * lineH + blockJy;
      const fade = Math.max(0.46, 1 - fromBottom * 0.105);
      const isFresh = item.age < 0.095;
      let jitterX = blockJx;
      if (isFresh && !this.reducedMotion) {
        jitterX += (Math.floor(this.t * 60) % 2 ? 1 : -1) * 3;
      } else if (tremorOn) {
        // 偶发单行瞬间横向微错 2~3.5px（类似坏死终端扫描行偏移）
        const rowTick = Math.floor(this.t * 10) + i * 7;
        const rh = Math.abs(Math.sin(rowTick * 41.31) * 19283.1) % 1;
        if (rh > (this.feedStage === 4 ? 0.90 : 0.84)) {
          jitterX += (rh > 0.95 ? 1 : -1) * (this.feedStage === 4 ? 2.4 : 3.4);
        }
      }
      const rgb = TONE_RGB[item.tone] || TONE_RGB.dim;
      if (item.tone === "crit") {
        ctx.shadowColor = "rgba(255, 28, 42, 0.92)";
        ctx.shadowBlur = 10;
      } else {
        ctx.shadowColor = "rgba(0, 0, 0, 0.92)";
        ctx.shadowBlur = 6;
      }
      ctx.fillStyle = `rgba(${rgb}, ${(isFresh ? 1 : fade).toFixed(3)})`;
      const cursor = (fromBottom === 0 && (Math.floor(this.t * 3.2) % 2 === 0)) ? " _" : "";
      ctx.fillText(item.text + cursor, 22 + jitterX, y);
    }

    // 右下角时钟同步（第 1 击开启记录，第 2 击失步，第 3 击/深渊开始倒流漂移）
    ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
    ctx.shadowBlur = 6;
    ctx.textAlign = "right";
    ctx.fillStyle = lvl >= 2 ? "rgba(228, 78, 86, 0.88)" : "rgba(148, 192, 206, 0.72)";
    const ms = String(Math.abs(Math.floor(this.t * 1000)) % 1000).padStart(3, "0");
    const rewMs = String(994 - (Math.abs(Math.floor(this.t * 24)) % 39)).padStart(3, "0");
    const clk = lvl === 1 ? "04:17:22.016 [LOG]"
      : lvl === 2 ? `04:17:22.${ms} [DESYNC]`
      : `04:17:21.${rewMs} [DRIFT]`;
    ctx.fillText(clk, W - 20, H - 20);
    ctx.restore();

    // Level 2/3 光标追踪框 + 幽灵方块拖影 + TRK XXXX,XXXX（不再画意义不明的满屏裸红十字）
    if (lvl >= 2 && this.mxPx >= 0 && this.myPx >= 0) {
      const mx = this.mxPx, my = this.myPx;
      // 延迟幽灵方块拖影
      for (const p of this.trail) {
        const a = (1 - p.age / 0.65) * 0.44;
        ctx.strokeStyle = `rgba(228, 62, 70, ${a.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x - 6, p.y - 6, 12, 12);
      }

      // 鼠标周围紧凑的 4 角锁定瞄准框（28×28）
      const r = 16, a = 6;
      ctx.strokeStyle = "rgba(242, 72, 80, 0.84)";
      ctx.lineWidth = 1.2;
      const boxCorners = [
        [mx - r, my - r, 1, 1], [mx + r, my - r, -1, 1],
        [mx - r, my + r, 1, -1], [mx + r, my + r, -1, -1],
      ];
      for (const [bx, by, sx, sy] of boxCorners) {
        ctx.beginPath();
        ctx.moveTo(bx, by + sy * a);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + sx * a, by);
        ctx.stroke();
      }

      // 紧贴锁定框的 TRACK 实时坐标读数
      ctx.font = `10.5px ${canvasMono}`;
      ctx.fillStyle = "rgba(244, 88, 96, 0.92)";
      ctx.textAlign = "left";
      const coord = `TRACK ${String(Math.round(mx)).padStart(4, "0")},${String(Math.round(my)).padStart(4, "0")}`;
      ctx.fillText(coord, Math.min(W - 140, mx + 22), Math.max(80, my - 10));
    }
  }

  frame(dt) {
    this.t += dt;
    if (this.singleCut > 0) this.singleCut = Math.max(0, this.singleCut - dt * 4.5);
    for (const p of this.trail) p.age += dt;
    this.trail = this.trail.filter((p) => p.age < 0.65);
    for (const f of this.feedLines) f.age += dt;

    // 驱动 SVG <feDisplacementMap> 真实像素冲量爆发/回收与阻尼屏震
    if (this.impT < 0.45 || this.impResidual > 0.1) {
      this.impT += dt;
      let sc = this.impResidual;
      if (this.impT < 0.035) {
        sc = this.impPeak * (this.impT / 0.035);
      } else if (this.impT < 0.36) {
        const decay = Math.exp(-(this.impT - 0.035) * 11.5);
        const after = Math.exp(-Math.pow((this.impT - 0.165) / 0.028, 2)) * this.impAfter;
        sc = Math.max(this.impResidual, this.impPeak * decay + after);
      }
      this.curScale = sc;
      if (this.dispEl) this.dispEl.setAttribute("scale", sc.toFixed(1));

      const main = document.querySelector("main");
      if (main) {
        if (this.impT < 0.27 && this.shakePx > 0.2) {
          const env = Math.exp(-this.impT * 12.0);
          const sx = Math.sin(this.impT * 78) * this.shakePx * env;
          const sy = Math.cos(this.impT * 62) * (this.shakePx * 0.56) * env;
          main.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        } else {
          main.style.transform = "";
          if (this.impResidual <= 0.1 && this.impT >= 0.36) main.classList.remove("svg-tear-on");
        }
      }
    }

    if (this.level > 0) this.draw();
  }

  draw() {
    if (this.level === 0) return;
    const lvl = this.level;
    if (!this.hudOnly && this.glEngine?.ok) {
      const cyc = this.t % 0.86;
      const periodicBurst = lvl >= 2 && (cyc < 0.12) ? (lvl === 3 ? 0.96 : 0.78) : 0.0;
      const impBurst = this.impT < 0.36 ? 1.0 : 0.0;
      const lashAmt = Math.max(impBurst, periodicBurst);
      this.glEngine.render({
        time: this.t,
        overlay: true,
        shear: lvl === 1 ? 0.26 : lvl === 2 ? 0.58 : 0.82,
        voidAmt: lvl === 1 ? 0.0 : lvl === 2 ? 0.68 : 0.88,
        vignette: lvl === 1 ? 0.58 : lvl === 2 ? 0.82 : 0.92,
        lash: lashAmt,
        singleCut: this.singleCut,
        mouseX: this.mx,
        mouseY: this.my,
        mousePow: lvl >= 2 ? 0.85 : 0.0,
      });
    }
    this.drawHud();
  }
}

// ============================================================================
// 2. 点击「强制读取」后的全屏真 WebGL + Three.js 四阶段封锁坍塌舞台
// ============================================================================
export class RedzoneDeck {
  constructor(deckEl, { sky, nebula, audio, lenis, fx, onUnseal, reducedMotion = false } = {}) {
    this.root = deckEl;
    this.sky = sky;
    this.nebula = nebula;
    this.audio = audio;
    this.lenis = lenis;
    this.fx = fx;
    this.onUnseal = onUnseal;
    this.reducedMotion = reducedMotion;

    this.stage = -1;
    this.active = false;
    this.lockedScroll = false;
    this.ruinReady = false;
    this.t = 0;
    this.overloadT = 0;
    this.collapseAmt = 0;
    this.singleCut = 0;
    this.blackout = false;
    this.mx = 0.5;
    this.my = 0.5;
    this.timers = [];

    this.topbarBrandLatin = document.querySelector(".topbar .brand .latin");
    this.topbarBrandZh = document.querySelector(".topbar .brand span:last-child");
    this.topbarLocCode = document.querySelector("#topbar-loc .loc-code");
    this.topbarLocName = document.querySelector("#topbar-loc .loc-name");
    this.origBrand = {
      latin: this.topbarBrandLatin?.textContent || "Polaris Prime",
      zh: this.topbarBrandZh?.textContent || "北极星之首",
    };

    this.mountDOM();
    // alpha: true 使阶段 A 未碎裂区域 100% 透明，直接原样透出底下真实网页！
    this.glEngine = new GLHorrorEngine(this.glCanvas, { alpha: true });
    this.abyss = null;
    this._pendingAbyssMode = null;
    this.countdown = 4.80;
    this.stageATrace = 64.0;
    this.holding = false;
    this.holdT = 0;
    this.holdEased = 0;
    this.holdDuration = 1.65;
    this.holdPromptTimer = null;
    this.stageBFeedTimer = null;
    this.stageBGlitchTimer = null;
    this.stageBFeedCount = 0;
    this.bindEvents();
  }

  preloadAbyss() {
    if (this.abyss) return Promise.resolve(this.abyss);
    return loadAbyssStage().then((AbyssStage) => {
      if (!this.abyss) {
        this.abyss = new AbyssStage();
        if (this._pendingAbyssMode) {
          const { mode, opts } = this._pendingAbyssMode;
          this._pendingAbyssMode = null;
          this.abyss.setMode(mode, opts);
        }
      }
      return this.abyss;
    });
  }

  setAbyssMode(mode, opts) {
    if (this.abyss) this.abyss.setMode(mode, opts);
    else {
      this._pendingAbyssMode = { mode, opts };
      this.preloadAbyss();
    }
  }

  schedule(fn, ms) {
    const id = window.setTimeout(() => {
      this.timers = this.timers.filter((x) => x !== id);
      fn();
    }, ms);
    this.timers.push(id);
    return id;
  }

  clearTimers() {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
    if (this.holdPromptTimer) { window.clearTimeout(this.holdPromptTimer); this.holdPromptTimer = null; }
    if (this.stageBFeedTimer) { window.clearInterval(this.stageBFeedTimer); this.stageBFeedTimer = null; }
    if (this.stageBGlitchTimer) { window.clearInterval(this.stageBGlitchTimer); this.stageBGlitchTimer = null; }
  }

  mountDOM() {
    // 关键：将全屏 fixed 舞台直接挂载到 document.body，彻底脱离 <main> 的 CSS filter 影响，保证 brTop 永远精确为 0！
    const existing = document.body.querySelector(":scope > .br-stage");
    if (existing) existing.remove();
    const wrap = document.createElement("div");
    wrap.className = "br-stage";
    wrap.dataset.br = "stage";
    wrap.innerHTML = `
        <canvas class="br-gl-canvas" aria-label="信息封锁 WebGL 视口"></canvas>

        <!-- 阶段 B 独立清晰血红反追踪与实时倒计时 HUD（脱离 FBO 泥化糊字，清晰刺目） -->
        <div class="br-trace-hud" data-br="trace-hud" aria-live="polite">
          <div class="tr-head">ORIGIN TRACE ACTIVE  //  正在反向锁定接入源</div>
          <div class="tr-count" data-br="trace-cd">T-00:04.80</div>
          <div class="tr-meta" data-br="trace-meta">04:17:21.994  ·  LOCK 78.4%  ·  DIST 0.042  ·  NODE 0x7F3A</div>
        </div>

        <div class="br-island" data-br="island">
          <div class="br-island-plate">
            <button type="button" class="br-cmd-btn" data-br="advance">
              <span class="br-hold-fill" data-br="hold-fill" aria-hidden="true"></span>
              <span class="br-cmd-inner">
                <span class="br-cmd-prefix">›</span>
                <span class="br-cmd-label" data-br="cmd-label">强制继续读取</span>
              </span>
            </button>
            <div class="br-cmd-warn" data-br="cmd-warn">[ DO NOT PROCEED // 追踪进度 64% ]</div>
          </div>
        </div>

        <div class="br-blackout" data-br="blackout" aria-hidden="true"></div>

        <div class="br-ruin" data-br="ruin">
          <div class="br-ruin-corrupt" data-br="r-corrupt">
            <div class="bl rot"><span class="ts">04:17:2<span class="rd"></span>.<span class="rd w3"></span></span>CELE<span class="x">&#xFFFD;</span>TITE DET<span class="x">▯</span>C<span class="gslice" aria-hidden="true"><span class="ts">04:17:2<span class="rd"></span>.<span class="rd w3"></span></span>CELE<span class="x">&#xFFFD;</span>TITE DET<span class="x">▯</span>C</span></div>
            <div class="bl rot last"><span class="ts"><span class="rd w2"></span>:<span class="rd w2"></span>:<span class="rd w2"></span>.<span class="rd w3"></span></span>C</div>
          </div>

          <div class="br-ruin-foot">
            <div class="br-rec" data-br="r-rec">
              <span><em>条目</em>N.00<i class="redact" style="width:2.4em"></i></span>
              <span><em>密级</em><i class="redact" style="width:2.8em"></i></span>
              <span><em>处置</em>封存</span>
              <span class="live"><em>状态</em>活跃</span>
            </div>
            <div class="br-epitaph">
              <div class="br-epi-1" data-br="r-e1">该条目已被 [数据删除] 封锁</div>
              <div class="br-epi-2 ret" data-br="r-e2">封锁前收集到的数据已就绪</div>
            </div>
            <button type="button" class="br-enter-cmd" data-br="enter-archive">
              <span class="cmd-prompt" aria-hidden="true">&gt;</span>
              <span class="cmd-text">调取本地截留数据</span>
              <span class="cmd-caret" aria-hidden="true">_</span>
            </button>
          </div>
        </div>
    `;
    document.body.appendChild(wrap);

    this.stageEl = wrap;
    this.glCanvas = wrap.querySelector("canvas.br-gl-canvas");
    this.traceHud = wrap.querySelector("[data-br=trace-hud]");
    this.traceCdEl = wrap.querySelector("[data-br=trace-cd]");
    this.traceMetaEl = wrap.querySelector("[data-br=trace-meta]");
    this.islandEl = wrap.querySelector("[data-br=island]");
    this.advBtn = wrap.querySelector("[data-br=advance]");
    this.holdFillEl = wrap.querySelector("[data-br=hold-fill]");
    this.cmdLabelEl = wrap.querySelector("[data-br=cmd-label]");
    this.cmdWarnEl = wrap.querySelector("[data-br=cmd-warn]");
    this.blackoutEl = wrap.querySelector("[data-br=blackout]");
    this.ruinEl = wrap.querySelector("[data-br=ruin]");
    this.rCorrupt = wrap.querySelector("[data-br=r-corrupt]");
    this.rRec = wrap.querySelector("[data-br=r-rec]");
    this.rE1 = wrap.querySelector("[data-br=r-e1]");
    this.rE2 = wrap.querySelector("[data-br=r-e2]");
    this.enterBtn = wrap.querySelector("[data-br=enter-archive]");
  }

  bindEvents() {
    this.advBtn.addEventListener("pointerenter", () => {
      if (this.active && (this.stage === 0 || this.stage === 1)) {
        this.audio?.playCue("btn_hiss");
      }
    });

    this.advBtn.addEventListener("click", (e) => {
      if (!this.active) return;
      if (this.stage === 0) {
        this.advance();
      } else if (this.stage === 1 && this.reducedMotion) {
        this.advance();
      } else if (this.stage === 1) {
        // 阶段 B 由 pointerdown/keydown 长按拉闸处理，单击不直接跳阶段
        e.preventDefault();
      }
    });

    this.advBtn.addEventListener("pointerdown", (e) => {
      if (!this.active || this.stage !== 1 || this.reducedMotion) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      try { this.advBtn.setPointerCapture(e.pointerId); } catch {}
      this.startHold();
    });

    const releasePointerHold = (e) => {
      if (!this.holding) return;
      try { if (e?.pointerId != null) this.advBtn.releasePointerCapture(e.pointerId); } catch {}
      this.cancelHold(true);
    };
    this.advBtn.addEventListener("pointerup", releasePointerHold);
    this.advBtn.addEventListener("pointercancel", releasePointerHold);

    this.enterBtn.addEventListener("click", () => {
      if (this.stage === 3 && this.ruinReady) this.advance();
    });
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("pointermove", (e) => {
      this.mx = clamp01(e.clientX / Math.max(1, window.innerWidth));
      this.my = clamp01(e.clientY / Math.max(1, window.innerHeight));
    }, { passive: true });
    const SCROLL_KEYS = new Set([" ", "Spacebar", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"]);
    window.addEventListener("keydown", (e) => {
      if (!this.lockedScroll) return;
      if (SCROLL_KEYS.has(e.key)) {
        e.preventDefault();
      }
      if ((e.key === "Enter" || e.key === " ") && this.stage === 1 && !this.reducedMotion && document.activeElement === this.advBtn) {
        e.preventDefault();
        if (!e.repeat && !this.holding) this.startHold();
      }
    });
    window.addEventListener("keyup", (e) => {
      if (!this.holding) return;
      if (e.key === "Enter" || e.key === " ") {
        this.cancelHold(true);
      }
    });
    // 封锁演出期间严格拦断滚轮与触控滚动，严禁滚轮跳过（必须主动点击对应元素方可推进）
    const blockScroll = (e) => {
      if (this.lockedScroll) e.preventDefault();
    };
    window.addEventListener("wheel", blockScroll, { passive: false });
    window.addEventListener("touchmove", blockScroll, { passive: false });
  }

  startHold() {
    if (!this.active || this.stage !== 1 || this.holding) return;
    this.holding = true;
    this.holdT = 0;
    this.holdEased = 0;
    this.holdStartMs = performance.now();
    if (this.holdPromptTimer) {
      window.clearTimeout(this.holdPromptTimer);
      this.holdPromptTimer = null;
    }
    this.advBtn.classList.add("is-holding");
    this.stageEl.classList.remove("shake-heavy");
    this.cmdWarnEl?.classList.remove("flash");
    if (this.cmdWarnEl) this.cmdWarnEl.textContent = "[ 高压电容充能中 // 切勿松手 ]";
    this.audio?.startHoldCharge();
  }

  cancelHold(showPrompt = false) {
    if (!this.holding) return;
    this.holding = false;
    this.holdT = 0;
    this.holdEased = 0;
    this.advBtn.classList.remove("is-holding");
    this.stageEl.style.transform = "";
    if (this.holdFillEl) this.holdFillEl.style.transform = "scaleX(0)";
    if (this.cmdLabelEl) this.cmdLabelEl.textContent = "强行提取封存数据";
    this.audio?.stopHoldCharge(false);
    if (showPrompt && this.stage === 1 && this.cmdWarnEl) {
      this.audio?.playCue("btn_arm");
      this.cmdWarnEl.textContent = "[ 蓄力中断 · 请持续按住强行拉闸 ]";
      this.cmdWarnEl.classList.add("flash");
      this.holdPromptTimer = window.setTimeout(() => {
        this.holdPromptTimer = null;
        if (this.stage === 1 && !this.holding && this.cmdWarnEl) {
          this.cmdWarnEl.classList.remove("flash");
          this.cmdWarnEl.textContent = "[ 警告：按住强行拉闸 · 连接将立即熔断 ]";
        }
      }, 1600);
    }
  }

  commitHold() {
    this.holding = false;
    this.holdT = this.holdDuration;
    this.holdEased = 1;
    this.advBtn.classList.remove("is-holding");
    if (this.holdFillEl) this.holdFillEl.style.transform = "scaleX(1)";
    this.audio?.stopHoldCharge(true);
    this.applyStage(2, { instant: this.reducedMotion });
  }

  resize() {
    if (!this.glCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.glEngine?.resize(window.innerWidth, window.innerHeight, dpr);
    if (this.active) this.draw();
  }

  setPageHijack(on, { code = "RESTRICTED", name = "N.00██ · ACTIVE", restoreLoc = null } = {}) {
    const wasOn = document.body.classList.contains("in-redzone");
    document.body.classList.toggle("in-redzone", on);
    if (on) {
      if (this.topbarBrandLatin) this.topbarBrandLatin.textContent = "FARER // RESTRICTED";
      if (this.topbarBrandZh) this.topbarBrandZh.textContent = "受限封锁区";
      if (this.topbarLocCode) this.topbarLocCode.textContent = code;
      if (this.topbarLocName) this.topbarLocName.textContent = name;
    } else {
      if (this.topbarBrandLatin) this.topbarBrandLatin.textContent = this.origBrand.latin;
      if (this.topbarBrandZh) this.topbarBrandZh.textContent = this.origBrand.zh;
      if (wasOn && restoreLoc) {
        if (this.topbarLocCode) this.topbarLocCode.textContent = restoreLoc.code;
        if (this.topbarLocName) this.topbarLocName.textContent = restoreLoc.name;
      }
    }
  }

  setScrollLock(lock) {
    this.lockedScroll = lock;
    document.documentElement.classList.toggle("deck-locked", lock);
    document.body.classList.toggle("deck-locked", lock);
    if (this.lenis) {
      if (lock) this.lenis.stop();
      else this.lenis.start();
    }
  }

  enter({ animate = true, targetStage = 0, silentScroll = false, anchorRect = null } = {}) {
    this.clearTimers();
    this.active = true;
    this.ruinReady = false;
    this.overloadT = 0;
    this.collapseAmt = 0;
    this.singleCut = 0;
    this.blackout = false;

    // 精确钉死在玩家刚才点击「强制读取」的原位屏幕坐标，按钮一像素都不生硬跳走！
    const W = Math.max(1, window.innerWidth);
    const H = Math.max(1, window.innerHeight);
    if (anchorRect && anchorRect.width > 40) {
      const cx = anchorRect.left + anchorRect.width * 0.5;
      const cy = anchorRect.top + anchorRect.height * 0.5;
      this.anchorPx = { x: cx, y: cy, w: anchorRect.width };
      this.anchorNx = cx / W - 0.5;
      this.anchorNy = 0.5 - cy / H;
    } else {
      this.anchorPx = { x: W * 0.5, y: H * 0.62, w: 320 };
      this.anchorNx = 0;
      this.anchorNy = -0.12;
    }

    // 清除 <main> 上的 SVG 撕裂滤镜，保留四角监控卡口、左下角监控暗流与光标 TRACK 追踪框无缝延续到阶段 A/B
    this.fx?.clearSvgTear();
    this.fx?.setHudOnly(true, 3);
    this.glEngine?.clearHistory();
    this.stageEl.classList.add("live", "is-transparent");
    this.blackoutEl.classList.remove("on", "fade-out");
    this.traceHud.classList.remove("on");
    this.ruinEl.classList.remove("on");
    for (const el of [this.rCorrupt, this.rRec, this.rE1, this.rE2, this.enterBtn]) el?.classList.remove("show");
    this.root.classList.remove("is-s0", "is-s1", "is-s2", "is-s3", "is-unsealed");

    this.resize();
    this.applyStage(0, { instant: !animate });

    if (targetStage > 0) {
      for (let s = 1; s <= targetStage; s++) {
        this.applyStage(s, { instant: true });
      }
    }

    if (animate && targetStage === 0) {
      this.setScrollLock(true);
    }
  }

  advance() {
    if (!this.active) return;
    if (this.stage === 2) return;
    if (this.stage === 3 && !this.ruinReady) return;
    if (this.stage >= 4) return;
    this.applyStage(this.stage + 1, { instant: this.reducedMotion });
  }

  applyStage(next, { instant = false } = {}) {
    this.stage = next;

    if (next === 0) {
      this.cancelHold(false);
      this.root.classList.add("is-s0");
      this.stageEl.classList.add("is-transparent");
      this.stageEl.classList.remove("shake-heavy");
      this.traceHud.classList.remove("on");
      this.islandEl.hidden = false;
      this.islandEl.classList.remove("tiny", "tremble");
      if (this.anchorPx) {
        this.islandEl.style.left = `${Math.round(this.anchorPx.x)}px`;
        this.islandEl.style.top = `${Math.round(this.anchorPx.y)}px`;
        this.advBtn.style.minWidth = `${Math.round(Math.min(460, Math.max(250, this.anchorPx.w)))}px`;
      }
      this.stageATrace = 64.0;
      if (this.holdFillEl) this.holdFillEl.style.transform = "scaleX(0)";
      if (this.cmdLabelEl) this.cmdLabelEl.textContent = "强制继续读取";
      if (this.cmdWarnEl) {
        this.cmdWarnEl.classList.remove("flash");
        this.cmdWarnEl.textContent = "[ DO NOT PROCEED // 追踪进度 64% ]";
      }
      this.advBtn.classList.remove("abyss-btn", "is-holding");
      this.ruinEl.classList.remove("on");
      this.blackoutEl.classList.remove("on", "fade-out");

      this.setAbyssMode("shatter", { instant, anchorNx: this.anchorNx, anchorNy: this.anchorNy });
      this.fx?.setHudOnly(true, 3);
      this.fx?.pushFeedSequence([
        { delay: 40, text: "[BREACH] OVERRIDE EXECUTED :: 0x7F3A", tone: "hot" },
        { delay: 240, text: "[TRACE] ACTIVE ROUTE HOP 3/4 — LOCK 86%", tone: "alert" },
        { delay: 520, text: "> LOCAL VIEWPORT INTEGRITY FAILING", tone: "crit" },
      ], { instant, stage: 4 });
      this.setPageHijack(true, { code: "04:17:22.016", name: "N.00██ · BREACH" });
      this.sky?.setDarkness(0.95);

      if (!instant) {
        this.triggerStageShake();
        this.audio?.playCue("shatter");
        this.audio?.startDissonanceDrone();
        this.audio?.updateDissonanceDrone(0.55);
      }
      return;
    }

    if (next === 1) {
      this.cancelHold(false);
      this.root.classList.remove("is-s0");
      this.root.classList.add("is-s1");
      // 阶段 B 切换为全屏不透明暗红深渊（剩下 72% 真实网页快照碎片轰然剥落坠入深渊）
      this.stageEl.classList.remove("is-transparent");
      this.islandEl.hidden = false;
      this.islandEl.classList.add("tiny", "tremble");
      this.islandEl.style.left = "50%";
      this.islandEl.style.top = "66%";
      this.advBtn.style.minWidth = "";
      if (this.holdFillEl) this.holdFillEl.style.transform = "scaleX(0)";
      if (this.cmdLabelEl) this.cmdLabelEl.textContent = "强行提取封存数据";
      if (this.cmdWarnEl) {
        this.cmdWarnEl.classList.remove("flash");
        this.cmdWarnEl.textContent = this.reducedMotion
          ? "[ 警告：强制提取将导致连接熔断 ]"
          : "[ 警告：按住强行拉闸 · 连接将立即熔断 ]";
      }
      this.advBtn.classList.add("abyss-btn");
      this.countdown = instant ? 1.84 : 4.80;
      this.stageBFeedCount = 0;

      this.setAbyssMode("abyss", { instant });
      this.fx?.setHudOnly(true, 3);
      this.fx?.pushFeedSequence([
        { delay: 50, text: "[TRACE] HOP 4/4 :: ROUTE RESOLVED", tone: "crit" },
        { delay: 320, text: "[PURGE] COUNTER-MEASURE SIGNAL INBOUND", tone: "crit" },
        { delay: 620, text: "04:17:21.994  CELESTITE DETECTED (x128)  [LOCKING]", tone: "hot" },
      ], { instant, stage: 5 });
      this.setPageHijack(true, { code: "04:17:21.994", name: "ORIGIN TRACE ACTIVE" });

      if (instant) {
        this.traceHud.classList.add("on");
        this.updateTraceHud(0);
      } else {
        this.triggerStageShake();
        this.audio?.playCue("shatter");
        this.audio?.playCue("relay_trip");
        this.audio?.updateDissonanceDrone(1.15);
        // 随 0.48s 暗红深渊展开后清晰浮出反追踪与倒计时 HUD，绝不生硬硬切
        this.schedule(() => {
          if (this.stage === 1) this.traceHud.classList.add("on");
        }, 480);

        // 阶段 B 持续吐出实时反追踪回执（左下角暗流与倒计时联动）
        const liveLogs = [
          () => `[TRACE] PACKET ORIGIN PINNED :: DIST ${Math.max(0.001, 0.042 * (this.countdown / 4.80)).toFixed(3)}`,
          () => `04:17:21.${String(989 - (this.stageBFeedCount * 3) % 30).padStart(3, "0")}  CELESTITE DETECTED (x${144 + this.stageBFeedCount * 19})`,
          () => `[WARN]  EXTRACTION WILL SEVER LINK`,
          () => `[PURGE] ENDPOINT LOCK APPROACHING 99%`,
        ];
        this.stageBFeedTimer = window.setInterval(() => {
          if (this.stage !== 1) return;
          const fn = liveLogs[this.stageBFeedCount % liveLogs.length];
          this.stageBFeedCount++;
          this.fx?.pushFeedLine(fn(), this.stageBFeedCount % 2 === 0 ? "crit" : "hot");
        }, 950);

        // 阶段 B 按钮闲置时偶发单字错码（强化破损违禁感）
        const corruptForms = ["强行提▯封存数据", "强行提取▯存数据", "强▯提取封存数据", "强行提取封存▯据"];
        this.stageBGlitchTimer = window.setInterval(() => {
          if (this.stage !== 1 || this.holding || !this.cmdLabelEl) return;
          const bad = corruptForms[Math.floor(Math.random() * corruptForms.length)];
          this.cmdLabelEl.textContent = bad;
          window.setTimeout(() => {
            if (this.stage === 1 && !this.holding && this.cmdLabelEl) {
              this.cmdLabelEl.textContent = "强行提取封存数据";
            }
          }, 95);
        }, 1450);
      }
      return;
    }

    if (next === 2) {
      this.cancelHold(false);
      if (this.stageBFeedTimer) { window.clearInterval(this.stageBFeedTimer); this.stageBFeedTimer = null; }
      if (this.stageBGlitchTimer) { window.clearInterval(this.stageBGlitchTimer); this.stageBGlitchTimer = null; }
      this.root.classList.remove("is-s1");
      this.root.classList.add("is-s2");
      this.islandEl.hidden = true;
      this.traceHud.classList.remove("on");
      this.overloadT = 0;
      this.collapseAmt = 0;
      this.singleCut = 0;
      this.blackout = false;

      this.setAbyssMode("overload", { instant });
      this.fx?.pushFeedLine("[KILL] BREAKER TRIPPING // LINK SEVERED", "crit");
      this.setPageHijack(true, { code: "0x7F3A // ERR", name: "CONNECTION SEVERED" });

      if (instant) {
        this.fx?.setHudOnly(false);
        return;
      }

      this.stageEl.classList.remove("shake-heavy");
      this.audio?.updateDissonanceDrone(1.4);
      this.audio?.playCue("relay_trip");

      // 拉闸完毕后的过载混乱维持 1.15s（比原 0.65s 延长 0.5s），再触发干脆的 CRT 坍缩关机
      this.schedule(() => {
        this.stageEl.style.transform = "";
        this.singleCut = 0.36;
        this.fx?.setHudOnly(false);
        this.audio?.hardSilence(true);
        this.audio?.playCue("breaker_kill");
      }, 1150);

      this.schedule(() => {
        this.blackout = true;
        this.blackoutEl.classList.remove("fade-out");
        this.blackoutEl.classList.add("on");
      }, 1470);

      // 整整 1.8 秒纯黑 + 0 分贝绝对真空死寂后，才开启分拍缓慢苏醒的劫后余生
      this.schedule(() => {
        this.applyStage(3, { instant: false });
      }, 3270);
      return;
    }

    if (next === 3) {
      this.cancelHold(false);
      if (this.stageBFeedTimer) { window.clearInterval(this.stageBFeedTimer); this.stageBFeedTimer = null; }
      if (this.stageBGlitchTimer) { window.clearInterval(this.stageBGlitchTimer); this.stageBGlitchTimer = null; }
      this.root.classList.remove("is-s0", "is-s1", "is-s2");
      this.root.classList.add("is-s3");
      this.stageEl.classList.remove("is-transparent");
      this.stageEl.style.transform = "";
      this.islandEl.hidden = true;
      this.traceHud.classList.remove("on");
      this.fx?.setHudOnly(false);

      // ★ 劫后余生幕后无声复原：在全黑遮罩切入阶段 D 的瞬间，立刻还原全站涂黑文字（正文「天青石」转静态）与坠落星海！
      this.fx?.restoreDOM({ settleRumor: true });
      this.sky?.setAnomaly({ freeze: 0, driftDown: 0, voidRadius: 0, instant: true });
      for (const b of document.querySelectorAll("#chapter-rail button")) b.classList.remove("dim-anom");
      const termStatus = document.querySelector(".probe [data-term-status]");
      if (termStatus) termStatus.textContent = "时间戳已锁死 04:17:21.994 // 连接已被远端熔断 · 残片已截留";

      this.blackout = false;
      this.collapseAmt = 0;
      this.singleCut = 0;
      this.ruinReady = false;

      this.glEngine?.clearHistory();
      this.setAbyssMode("ruin", { instant });
      this.setPageHijack(true, { code: "● ACTIVE", name: "N.00██ · SEALED" });
      this.sky?.setDarkness(0.98);
      for (const el of [this.rCorrupt, this.rRec, this.rE1, this.rE2, this.enterBtn]) el?.classList.remove("show");

      if (instant) {
        this.blackoutEl.classList.remove("on", "fade-out");
        this.ruinEl.classList.add("on");
        for (const el of [this.rCorrupt, this.rRec, this.rE1, this.rE2, this.enterBtn]) el?.classList.add("show");
        this.ruinReady = true;
      } else {
        // 阶段 D 劫后余生分拍缓慢苏醒（总长 ~4s 呼吸递进，彻底告别突然弹出！）
        // 0.0s：天青石原生低频音轨从极低音量渗出，纯黑幕布用 1.8s 极慢消散，示波线如心脏复跳般起搏
        this.audio?.setMode("celestite");
        this.audio?.hardSilence(false);
        this.ruinEl.classList.add("on");
        this.blackoutEl.classList.add("fade-out");
        requestAnimationFrame(() => this.blackoutEl.classList.remove("on"));

        // +1.25s：左上角断死残骸 CELETITE DET▯C / C 如余烬般缓缓浮出
        this.schedule(() => this.rCorrupt?.classList.add("show"), 1250);
        // +2.15s：档案头落款（条目/密级/处置/状态）浮现
        this.schedule(() => this.rRec?.classList.add("show"), 2150);
        // +2.75s：该条目已被 [数据删除] 封锁
        this.schedule(() => this.rE1?.classList.add("show"), 2750);
        // +3.40s：封锁前收集到的数据已就绪
        this.schedule(() => this.rE2?.classList.add("show"), 3400);
        // +3.95s：最后静静浮出终端指令行「> 调取本地截留数据 _」并等待玩家主动点击
        this.schedule(() => {
          this.ruinReady = true;
          this.enterBtn?.classList.add("show");
        }, 3950);
      }
      return;
    }

    if (next === 4) {
      this.root.classList.add("is-unsealed");
      this.stageEl.classList.remove("live", "is-transparent");
      this.traceHud.classList.remove("on");
      this.setScrollLock(false);
      // 平滑淡出惨白高对比滤镜（2.2s 缓缓褪回纯净天青石深蓝与金色，不再死挂惨白滤镜！）
      document.body.classList.add("pale-dissolve");
      document.body.classList.remove("anom-1", "anom-2", "anom-3");
      this.schedule(() => document.body.classList.remove("pale-dissolve"), 2400);
      this.audio?.playCue("tick");
      this.onUnseal?.({ instant });
    }
  }

  triggerStageShake() {
    if (this.reducedMotion) return;
    this.stageEl.classList.remove("shake-heavy");
    void this.stageEl.offsetWidth;
    this.stageEl.classList.add("shake-heavy");
    this.schedule(() => this.stageEl.classList.remove("shake-heavy"), 300);
  }

  /** 更新阶段 B 独立清晰血红反追踪与实时倒计时 HUD */
  updateTraceHud(dt) {
    if (!this.traceCdEl || !this.traceMetaEl) return;
    this.countdown = Math.max(0, this.countdown - dt);
    if (this.countdown <= 0.005) {
      this.traceCdEl.textContent = "T-00:00.00  //  LOCKED";
      this.traceCdEl.classList.add("zero");
    } else {
      this.traceCdEl.textContent = `T-00:${this.countdown.toFixed(2).padStart(5, "0")}`;
      this.traceCdEl.classList.remove("zero");
    }
    const step = Math.floor(this.t * 20);
    const pct = Math.min(99.9, 78.4 + (4.80 - this.countdown) * 4.45).toFixed(1);
    const dist = Math.max(0.001, 0.042 * (this.countdown / 4.80)).toFixed(3);
    const rewMs = String(994 - (step % 37)).padStart(3, "0");
    const nodeHex = ((0x7F3A + step * 17) & 0xFFFF).toString(16).toUpperCase().padStart(4, "0");
    this.traceMetaEl.textContent = `04:17:21.${rewMs}  ·  LOCK ${pct}%  ·  DIST ${dist}  ·  NODE 0x${nodeHex}`;
  }

  reset() {
    this.clearTimers();
    this.cancelHold(false);
    this.active = false;
    this.stage = -1;
    this.ruinReady = false;
    this.overloadT = 0;
    this.collapseAmt = 0;
    this.singleCut = 0;
    this.blackout = false;
    this.stageEl.classList.remove("live", "is-transparent", "shake-heavy");
    this.stageEl.style.transform = "";
    this.traceHud.classList.remove("on");
    this.blackoutEl.classList.remove("on", "fade-out");
    this.ruinEl.classList.remove("on");
    for (const el of [this.rCorrupt, this.rRec, this.rE1, this.rE2, this.enterBtn]) el?.classList.remove("show");
    document.body.classList.remove("pale-dissolve");
    this.setScrollLock(false);
    this.setPageHijack(false);
    this.sky?.setDarkness(0);
    this.sky?.setAnomaly({ freeze: 0, driftDown: 0, voidRadius: 0, instant: true });
    this.audio?.hardSilence(false);
    this.audio?.stopDissonanceDrone(0.25);
    this.fx?.setLevel(0);
    this.root.classList.remove("is-s0", "is-s1", "is-s2", "is-s3", "is-unsealed");
  }

  draw(dt = 0) {
    if (!this.active || this.stage < 0 || this.stage >= 4) return;
    if (this.blackout) return;

    const st = this.stage;
    const holdBoost = this.holding && st === 1 ? this.holdEased : 0;
    this.fx?.setFeedHoldBoost(holdBoost);

    if (!this.abyss) {
      this.preloadAbyss();
      return;
    }
    const srcCanvas = this.abyss.update(dt, this.mx * 2 - 1, this.my * 2 - 1, holdBoost);
    this.glEngine.uploadSource(srcCanvas);
    // 封锁阶段间歇性 1~3 道尖细高亮鞭裂（每 ~0.72s 突然猛抽 120ms，按压拉闸时随蓄力持续拉高）
    const bBurst = ((this.t % 0.72) < 0.13 || holdBoost > 0.35) ? 1.0 : 0.0;
    let params;
    if (st === 0) {
      params = {
        time: this.t,
        feedback: 0.0,
        melt: 0.0,
        shear: 0.24,
        chroma: 0.34,
        voidAmt: 0.0,
        vignette: 0.0,
        crimson: 0.0,
        lash: bBurst * 0.72,
        keepAlpha: true,
        collapse: 0,
        singleCut: 0,
        mouseX: this.mx,
        mouseY: this.my,
        mousePow: 0.45,
      };
    } else if (st === 1) {
      params = {
        time: this.t,
        feedback: 0.48 + holdBoost * 0.26,
        melt: 0.28 + holdBoost * 0.38,
        shear: 0.50 + holdBoost * 0.62,
        chroma: 0.54 + holdBoost * 0.48,
        voidAmt: 0.34 + holdBoost * 0.16,
        vignette: 0.48 + holdBoost * 0.18,
        crimson: 0.44 + holdBoost * 0.28,
        lash: Math.max(bBurst * 0.95, holdBoost),
        collapse: 0,
        singleCut: 0,
        mouseX: this.mx,
        mouseY: this.my,
        mousePow: 0.92,
      };
    } else if (st === 2) {
      params = {
        time: this.t,
        feedback: 0.86,
        melt: 0.86,
        shear: 1.38,
        chroma: 1.18,
        voidAmt: 0.56,
        vignette: 0.80,
        crimson: 0.84,
        lash: 1.0,
        collapse: this.collapseAmt,
        singleCut: this.singleCut,
        mouseX: this.mx,
        mouseY: this.my,
        mousePow: 0.5,
      };
    } else {
      params = {
        time: this.t,
        feedback: 0.12,
        melt: 0.0,
        shear: 0.02,
        chroma: 0.06,
        voidAmt: 0.0,
        vignette: 0.58,
        crimson: 0.0,
        lash: 0.0,
        collapse: 0,
        singleCut: 0,
        mouseX: this.mx,
        mouseY: this.my,
        mousePow: 0.0,
      };
    }

    this.glEngine.render(params);
  }

  frame(dt) {
    if (!this.active || this.stage >= 4) return;
    this.t += dt;
    if (this.singleCut > 0) this.singleCut = Math.max(0, this.singleCut - dt * 4.2);

    // 阶段 A 警告戳上的追踪进度缓慢逼近
    if (this.stage === 0 && this.cmdWarnEl) {
      this.stageATrace = Math.min(77.8, this.stageATrace + dt * 1.15);
      this.cmdWarnEl.textContent = `[ DO NOT PROCEED // 追踪进度 ${Math.floor(this.stageATrace)}% ]`;
    }

    // 阶段 B 反追踪倒计时 + 1.65s 先快后慢拉闸充能（进度越高阻力越沉、屏幕抖动同步攀升）
    if (this.stage === 1) {
      const accel = this.holding ? 2.4 : 1.0;
      this.updateTraceHud(dt * accel);
      if (this.holding) {
        this.holdT = (performance.now() - (this.holdStartMs || performance.now())) / 1000;
        const rawP = clamp01(this.holdT / this.holdDuration);
        const p = 1 - Math.pow(1 - rawP, 2.05);
        this.holdEased = p;
        if (this.holdFillEl) this.holdFillEl.style.transform = `scaleX(${p.toFixed(4)})`;
        if (this.cmdLabelEl) this.cmdLabelEl.textContent = `正在强行拉闸 [ ${String(Math.round(p * 100)).padStart(2, "0")}% ]`;
        this.audio?.updateHoldCharge(p);
        if (!this.reducedMotion) {
          const amp = 0.9 + Math.pow(p, 1.35) * 9.6;
          const sc = 1 + amp * 0.0024;
          const jx = (Math.random() - 0.5) * 2 * amp;
          const jy = (Math.random() - 0.5) * 2 * amp * 0.65;
          this.stageEl.style.transform = `translate3d(${jx.toFixed(1)}px, ${jy.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
        }
        if (rawP >= 1) {
          this.commitHold();
          return;
        }
      }
    }

    if (this.stage === 2) {
      this.overloadT += dt;
      if (this.overloadT < 1.15 && !this.reducedMotion) {
        const amp = 10.5 * (1 - (this.overloadT / 1.15) * 0.25);
        const sc = 1 + amp * 0.0024;
        const jx = (Math.random() - 0.5) * 2 * amp;
        const jy = (Math.random() - 0.5) * 2 * amp * 0.65;
        this.stageEl.style.transform = `translate3d(${jx.toFixed(1)}px, ${jy.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
      } else if (this.stageEl.style.transform) {
        this.stageEl.style.transform = "";
      }
      if (this.overloadT >= 1.15 && this.overloadT <= 1.47) {
        this.collapseAmt = clamp01((this.overloadT - 1.15) / 0.31);
      }
    }
    this.draw(dt);
  }
}
