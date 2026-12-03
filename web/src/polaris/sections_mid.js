// Ⅲ 后-决战教条（锁定对比雷达 + 轴向读数 + 天青素龙骨演示）
// + Ⅳ 炮口与发射台（悬停活弹道线艺 + 实录直达）
// + Ⅴ 浸染至蓝（螺线三步联动 + 协同星网点亮 + 实录直达）
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { clamp01, window01 } from "../core/timeline.js";
import { Reel } from "../core/reel.js";
import ARSENAL from "./data/arsenal.json";

const LINE = "#cfeaf3";
const LINE_RGB = "207, 234, 243";
const CYAN_RGB = "143, 220, 239";
const ACCENT = "#26a3cc";
const GRAY = "#606d75";
const NUM = ["I", "II", "III"];
const REPLAY_SVG = `<svg class="re-ico" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2.2 6a3.8 3.8 0 1 1 1.1 2.7M2.2 3.1V6h2.9" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="square"/></svg>`;

// 精确取自 posters/polaris/tools/data/doctrine.py 的每部署点折算指数（中线技术 = 100）
const RADAR_DATA = {
  "低端技术": { cap: 82, dis: 70, ratio: 91, armor: 144, spd: 98 },
  "中线技术": { cap: 100, dis: 100, ratio: 100, armor: 100, spd: 100 },
  "高新技术": { cap: 93, dis: 99, ratio: 110, armor: 62, spd: 121 },
  "天青工艺": { cap: 65, dis: 107, ratio: 175, armor: 112, spd: 83 },
};
const METRICS = [
  { key: "cap", label: "幅能容量", note: "每部署点" },
  { key: "dis", label: "幅能耗散", note: "每部署点" },
  { key: "ratio", label: "耗散 ÷ 容量", note: "" },
  { key: "armor", label: "装甲", note: "每部署点" },
  { key: "spd", label: "最大航速", note: "" },
];
const VANILLA = [
  { key: "低端技术", shape: "square" },
  { key: "中线技术", shape: "circle" },
  { key: "高新技术", shape: "diamond" },
];

function markerSvg(shape, x, y, r, fill, title = "") {
  const t = title ? `<title>${title}</title>` : "";
  if (shape === "square") return `<rect x="${(x - r).toFixed(1)}" y="${(y - r).toFixed(1)}" width="${2 * r}" height="${2 * r}" fill="${fill}">${t}</rect>`;
  if (shape === "diamond") {
    const k = r * 1.3;
    return `<path d="M${x.toFixed(1)} ${(y - k).toFixed(1)} L${(x + k).toFixed(1)} ${y.toFixed(1)} L${x.toFixed(1)} ${(y + k).toFixed(1)} L${(x - k).toFixed(1)} ${y.toFixed(1)}Z" fill="${fill}">${t}</path>`;
  }
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}">${t}</circle>`;
}

/** 通用视口扩张式实录舞台（供 Ⅳ 武器与 Ⅴ 特性复用，与 Ⅱ 舰船实录完全同构） */
export class PolarisReelStage {
  constructor(wrap, reels, { nextLabel = "", modeLabel = "战例实录", audio = null, lenis = null, immediate = false, reducedMotion = false } = {}) {
    this.scrollTarget = wrap;
    this.stage = wrap.querySelector(".aperture-stage");
    this.videoEl = wrap.querySelector("video.reel");
    this.reelBar = wrap.querySelector("[data-ui=reel-bar]");
    this.modeTag = wrap.querySelector("[data-ui=reel-mode]");
    this.nextTag = wrap.querySelector("[data-ui=reel-next]");
    this.idxBox = wrap.querySelector(".fleet-index");
    this.beatsBox = wrap.querySelector(".beats");

    this.reels = reels;
    this.modeLabel = modeLabel;
    this.audio = audio;
    this.lenis = lenis;
    this.reducedMotion = reducedMotion;
    this.instant = immediate;
    this.reel = new Reel(this.videoEl, {
      dir: "video/", cues: {}, order: reels.map((r) => r.id), onCue: () => {},
    });
    this.focusId = null;
    this.shownId = null;
    this.t = 0;

    if (this.nextTag && nextLabel) this.nextTag.textContent = nextLabel;
    this.buildUI();
    this.select(reels[0].id, { immediate: true });
  }

  buildUI() {
    this.reels.forEach((r, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.id = r.id;
      b.innerHTML = `<i class="idx-badge"><span class="num">${NUM[i]}</span>${REPLAY_SVG}</i><b>${r.tab}</b>`;
      b.addEventListener("click", () => {
        this.audio?.playCue("star_tick");
        if (r.id === this.focusId) { this.reel.replay(); }
        else this.select(r.id);
      });
      this.idxBox.appendChild(b);

      const el = document.createElement("article");
      el.className = "beat";
      el.dataset.beat = r.id;
      el.innerHTML = `<div class="code b-line">${r.code}</div>
        <div class="b-line b-head"><h3>${r.title}</h3><span class="la">${r.en}</span></div>
        <p class="b-line">${r.line}</p>`;
      this.beatsBox.appendChild(el);
    });
    this.beatEls = [...this.beatsBox.querySelectorAll(".beat")];
  }

  select(id, { immediate = false } = {}) {
    if (id === this.focusId) return;
    const prevEl = this.beatEls.find((el) => el.dataset.beat === this.focusId);
    const nextEl = this.beatEls.find((el) => el.dataset.beat === id);
    this.focusId = id;
    this.shownId = id;

    for (const b of this.idxBox.children) {
      const on = b.dataset.id === id;
      b.setAttribute("aria-pressed", String(on));
      b.title = on ? "重播" : "";
    }

    this.reel.show(id).then((good) => {
      if (this.shownId === id) {
        this.stage.classList.toggle("reel-on", good);
        if (this.modeTag) this.modeTag.textContent = good ? this.modeLabel : "星界信号 · 实录加载中";
      }
    });

    const instant = immediate || this.instant || this.reducedMotion;
    for (const el of this.beatEls) {
      gsap.killTweensOf(el);
      gsap.killTweensOf(el.querySelectorAll(".b-line"));
      if (el !== prevEl && el !== nextEl) { el.classList.remove("on"); gsap.set(el, { opacity: 0, y: 0 }); }
    }
    if (instant) {
      if (prevEl) { prevEl.classList.remove("on"); gsap.set(prevEl, { opacity: 0, y: 0 }); }
      if (nextEl) {
        nextEl.classList.add("on");
        gsap.set(nextEl, { opacity: 1, y: 0 });
        gsap.set(nextEl.querySelectorAll(".b-line"), { opacity: 1, y: 0 });
      }
      return;
    }
    if (prevEl) {
      prevEl.classList.remove("on");
      gsap.to(prevEl, { opacity: 0, y: -8, duration: 0.16, ease: "power2.in" });
    }
    if (nextEl) {
      nextEl.classList.add("on");
      gsap.set(nextEl, { opacity: 1, y: 0 });
      gsap.fromTo(nextEl.querySelectorAll(".b-line"),
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.44, stagger: 0.045, delay: prevEl ? 0.1 : 0, ease: "power3.out" },
      );
    }
  }

  /** 从上方静态图鉴平滑滑入实录视窗并精准切换到对应战例 */
  jumpToClip(id) {
    if (!this.scrollTarget) return;
    this.audio?.playCue("star_tick");
    this.reel.arm();
    this.select(id);
    const rect = this.scrollTarget.getBoundingClientRect();
    const targetY = rect.top + window.scrollY + Math.round(rect.height * 0.28);
    if (this.lenis) this.lenis.scrollTo(targetY, { duration: 1.05 });
    else window.scrollTo({ top: targetY, behavior: "smooth" });
  }

  apply(p) {
    const pIn = clamp01(p / 0.22);
    const eIn = 1 - Math.pow(1 - pIn, 3);
    const pOut = clamp01((p - 0.84) / 0.16);
    const eOut = pOut * pOut * (3 - 2 * pOut);
    const exp = eIn * (1 - eOut * 0.55);
    const ui = window01(p, 0.13, 0.88, 0.09);

    this.stage.style.setProperty("--exp", exp.toFixed(4));
    this.stage.style.setProperty("--ui", ui.toFixed(4));
    this.stage.style.setProperty("--inset-top", `${((1 - exp) * 11.0).toFixed(3)}vh`);
    this.stage.style.setProperty("--inset-bot", `${((1 - exp) * 7.5).toFixed(3)}vh`);
    this.stage.style.setProperty("--inset-x", `${((1 - exp) * 6.5).toFixed(3)}vw`);
    this.stage.style.setProperty("--exit", eOut.toFixed(4));
    this.stage.classList.toggle("armed", ui > 0.55);
    this.reel.setActive(p >= 0 && p <= 1);
  }

  capture(params) {
    this.instant = true;
    const clip = params?.get("clip");
    if (clip && this.reels.some((r) => r.id === clip)) this.select(clip, { immediate: true });
    this.reel.setActive(true);
  }

  frame(dt) {
    this.t += dt;
    this.reel.tick();
    if (this.reelBar) {
      const d = this.reel.el.duration || 0;
      this.reelBar.style.transform = `scaleX(${(d > 0 ? clamp01(this.reel.el.currentTime / d) : 0).toFixed(4)})`;
    }
  }
}

// ================================================================ Ⅲ 后-决战教条
export class DoctrineSection {
  constructor(root, { audio = null, immediate = false, reducedMotion = false } = {}) {
    this.root = root;
    this.audio = audio;
    this.immediate = immediate;
    this.reducedMotion = reducedMotion;
    this.pinnedTech = null;
    this.hoverTech = null;
    this.hoverAxis = null;

    this.buildRadar();
    this.setupKeelSim();
    this.setupReveals(immediate || reducedMotion);
  }

  buildRadar() {
    const host = this.root.querySelector(".chart-radar");
    const legHost = this.root.querySelector(".legend");
    this.readoutEl = this.root.querySelector(".radar-readout");
    if (!host) return;

    const Wc = 888, Hc = 668, cx = 444, cy = 348, R100 = 138;
    const ang = METRICS.map((_, i) => ((-90 + 72 * i) * Math.PI) / 180);
    const rr = (v) => (R100 * v) / 100;
    const P = (i, v) => [cx + rr(v) * Math.cos(ang[i]), cy + rr(v) * Math.sin(ang[i])];
    const polyD = (pts) => pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ") + "Z";

    const defs = `<defs><radialGradient id="docGlow"><stop offset="0" stop-color="#e8f8fc" stop-opacity=".85"/>
      <stop offset=".35" stop-color="#8fdcef" stop-opacity=".28"/><stop offset="1" stop-color="#8fdcef" stop-opacity="0"/></radialGradient></defs>`;
    const parts = [defs];

    for (const [v, op, da] of [[50, 0.08, "1 6"], [150, 0.08, "1 6"], [200, 0.05, "1 8"]]) {
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${rr(v).toFixed(1)}" stroke="${LINE}" stroke-opacity="${op}" stroke-width=".7" fill="none" stroke-dasharray="${da}"/>`);
    }
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${R100}" stroke="${LINE}" stroke-opacity=".38" stroke-width=".8" fill="none"/>`);
    parts.push(`<text x="${cx + 8}" y="${cy - R100 - 8}" class="mono">中线技术 = 100</text>`);

    METRICS.forEach((m, i) => {
      const [x1, y1] = P(i, 205);
      const [lx, ly] = P(i, 222);
      const anchor = Math.abs(Math.cos(ang[i])) < 0.3 ? "middle" : (Math.cos(ang[i]) > 0 ? "start" : "end");
      const dy = i === 0 ? -10 : (Math.sin(ang[i]) > 0.5 ? 16 : 4);
      parts.push(`<g class="radar-spoke" data-axis="${m.key}" tabindex="0" role="button" aria-label="查阅 ${m.label} 四系指数">
        <path class="spoke-line" d="M${cx} ${cy} L${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${LINE}" stroke-opacity=".14" stroke-width=".7"/>
        <path class="spoke-hit" d="M${cx} ${cy} L${lx.toFixed(1)} ${ly.toFixed(1)}" stroke="transparent" stroke-width="22"/>
        <text class="mlabel" x="${lx.toFixed(1)}" y="${(ly + dy).toFixed(1)}" text-anchor="${anchor}">${m.label}</text>
        ${m.note ? `<text class="mnote" x="${lx.toFixed(1)}" y="${(ly + dy + 19).toFixed(1)}" text-anchor="${anchor}">${m.note}</text>` : ""}
      </g>`);
    });

    // 原版三系对比轮廓（悬停或点击图例时淡入连线对比）
    for (const v of VANILLA) {
      const pts = METRICS.map((m, i) => P(i, RADAR_DATA[v.key][m.key]));
      parts.push(`<g class="radar-cmp" data-tech="${v.key}">
        <path class="cmp-poly" d="${polyD(pts)}" stroke="#8ea6b1" stroke-width="1" stroke-dasharray="3 4" fill="#8ea6b1" fill-opacity=".04"/>
        ${pts.map(([x, y], i) => `<g class="cmp-dot" data-axis="${METRICS[i].key}">${markerSvg(v.shape, x, y, 3.6, GRAY, `${v.key} · ${METRICS[i].label}：${RADAR_DATA[v.key][METRICS[i].key]}`)}</g>`).join("")}
      </g>`);
    }

    // 天青工艺星座多边形
    const cPts = METRICS.map((m, i) => P(i, RADAR_DATA["天青工艺"][m.key]));
    parts.push(`<g class="radar-polaris">
      <path class="polaris-poly" d="${polyD(cPts)}" stroke="${ACCENT}" stroke-width="1.35" fill="${ACCENT}" fill-opacity=".08"/>
      ${cPts.map(([x, y], i) => {
        const val = RADAR_DATA["天青工艺"][METRICS[i].key];
        const ox = Math.cos(ang[i]) >= -0.1 ? 12 : -12;
        return `<g class="polaris-dot" data-axis="${METRICS[i].key}">
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="url(#docGlow)"/>
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.6" fill="${ACCENT}"><title>天青工艺 · ${METRICS[i].label}：${val}</title></circle>
          <text class="val" x="${(x + ox).toFixed(1)}" y="${(y - 10).toFixed(1)}" text-anchor="${ox > 0 ? "start" : "end"}">${val}</text>
        </g>`;
      }).join("")}
    </g>`);
    parts.push(`<circle cx="${cx}" cy="${cy}" r="2" fill="#ffffff" fill-opacity=".6"/>`);

    host.innerHTML = `<svg class="radar" width="${Wc}" height="${Hc}" viewBox="0 0 ${Wc} ${Hc}" role="img" aria-label="天青工艺与原版三系以中线技术为100的指数对比">${parts.join("")}</svg>`;

    const items = [{ key: "天青工艺", shape: "circle", fill: ACCENT }, ...VANILLA.map((v) => ({ ...v, fill: GRAY }))];
    legHost.innerHTML = items.map((it) =>
      `<button type="button" class="leg-btn" data-tech="${it.key}" aria-pressed="false"><svg width="12" height="12" aria-hidden="true">${markerSvg(it.shape, 6, 6, it.shape === "circle" ? 4.5 : 4, it.fill)}</svg><span>${it.key}</span></button>`
    ).join("");

    this.svgNode = host.querySelector("svg.radar");
    this.legBtns = [...legHost.querySelectorAll(".leg-btn")];
    this.spokes = [...this.svgNode.querySelectorAll(".radar-spoke")];

    for (const btn of this.legBtns) {
      const k = btn.dataset.tech;
      btn.addEventListener("mouseenter", () => { this.hoverTech = k; this.syncRadarState(); });
      btn.addEventListener("focus", () => { this.hoverTech = k; this.syncRadarState(); });
      btn.addEventListener("mouseleave", () => { if (this.hoverTech === k) this.hoverTech = null; this.syncRadarState(); });
      btn.addEventListener("blur", () => { if (this.hoverTech === k) this.hoverTech = null; this.syncRadarState(); });
      btn.addEventListener("click", () => {
        this.audio?.playCue("star_tick");
        if (k === "天青工艺" || this.pinnedTech === k) this.pinnedTech = null;
        else this.pinnedTech = k;
        this.syncRadarState();
      });
    }

    for (const sp of this.spokes) {
      const ax = sp.dataset.axis;
      sp.addEventListener("mouseenter", () => { this.hoverAxis = ax; this.syncRadarState(); });
      sp.addEventListener("focus", () => { this.hoverAxis = ax; this.syncRadarState(); });
      sp.addEventListener("mouseleave", () => { if (this.hoverAxis === ax) this.hoverAxis = null; this.syncRadarState(); });
      sp.addEventListener("blur", () => { if (this.hoverAxis === ax) this.hoverAxis = null; this.syncRadarState(); });
    }

    this.syncRadarState();
  }

  syncRadarState() {
    const activeTech = this.hoverTech || this.pinnedTech;
    for (const g of this.svgNode.querySelectorAll(".radar-cmp")) {
      g.classList.toggle("hi", Boolean(activeTech) && g.dataset.tech === activeTech);
    }
    this.svgNode.classList.toggle("dim-polaris", Boolean(activeTech) && activeTech !== "天青工艺");
    for (const b of this.legBtns) {
      const pinned = b.dataset.tech === this.pinnedTech;
      b.classList.toggle("pinned", pinned);
      b.setAttribute("aria-pressed", String(pinned));
    }
    for (const sp of this.spokes) {
      sp.classList.toggle("hi", sp.dataset.axis === this.hoverAxis);
    }
    for (const d of this.svgNode.querySelectorAll(".cmp-dot, .polaris-dot")) {
      d.classList.toggle("axis-hi", Boolean(this.hoverAxis) && d.dataset.axis === this.hoverAxis);
    }

    if (!this.readoutEl) return;
    if (this.hoverAxis) {
      const m = METRICS.find((x) => x.key === this.hoverAxis);
      const entries = ["天青工艺", "高新技术", "中线技术", "低端技术"].map((tk) => {
        const val = RADAR_DATA[tk][m.key];
        return `<span class="rr-chip${tk === "天青工艺" ? " hi" : ""}"><em>${tk}</em><b>${val}</b></span>`;
      }).join("");
      this.readoutEl.innerHTML = `<span class="rr-tag">${m.label}</span>${entries}`;
      return;
    }

    if (activeTech && activeTech !== "天青工艺") {
      const p = RADAR_DATA["天青工艺"], c = RADAR_DATA[activeTech];
      const fmtDelta = (key, label) => {
        const pct = Math.round(((p[key] - c[key]) / c[key]) * 100);
        const sgn = pct > 0 ? `+${pct}%` : `${pct}%`;
        return `<span class="rr-chip"><em>${label}</em><b>${p[key]}</b><small>vs ${c[key]} (${sgn})</small></span>`;
      };
      this.readoutEl.innerHTML = `<span class="rr-tag">天青工艺 vs ${activeTech}</span>`
        + fmtDelta("ratio", "耗散÷容量")
        + fmtDelta("cap", "容量")
        + fmtDelta("armor", "装甲")
        + fmtDelta("spd", "航速");
      return;
    }

    this.readoutEl.innerHTML = `<span class="rr-tag">天青工艺特征</span>
      <span class="rr-chip hi"><em>耗散 ÷ 容量</em><b>175</b></span>
      <span class="rr-chip"><em>幅能耗散</em><b>107</b></span>
      <span class="rr-chip"><em>幅能容量</em><b>65</b></span>
      <span class="rr-chip"><em>最大航速</em><b>83</b></span>`;
  }

  /** 天青素龙骨两档交互演示（均衡改装 vs 偏重耗散改装） */
  setupKeelSim() {
    const sim = this.root.querySelector(".keel-sim");
    const ring = this.root.querySelector(".keel-range-ring");
    if (!sim) return;
    const tabs = [...sim.querySelectorAll(".keel-tab")];
    const bars = {
      cap: sim.querySelector("[data-km=cap]"),
      dis: sim.querySelector("[data-km=dis]"),
      rng: sim.querySelector("[data-km=rng]"),
    };
    const vals = {
      cap: sim.querySelector("[data-km-val=cap]"),
      dis: sim.querySelector("[data-km-val=dis]"),
      rng: sim.querySelector("[data-km-val=rng]"),
    };
    const STATES = {
      balanced: {
        capW: "52%", capT: "−50% 转入耗散",
        disW: "72%", disT: "高阶常规耗散",
        rngW: "52%", rngT: "标准射程",
        boost: false,
      },
      vent: {
        capW: "32%", capT: "低电容 · 极速回落",
        disW: "94%", disT: "耗散改装压过电容",
        rngW: "88%", rngT: "实弹 / 能量射程延伸 ↑",
        boost: true,
      },
    };

    const setMode = (mode, playSound = false) => {
      const st = STATES[mode] || STATES.balanced;
      if (playSound) this.audio?.playCue("star_tick");
      for (const b of tabs) {
        const on = b.dataset.kmode === mode;
        b.classList.toggle("active", on);
        b.setAttribute("aria-selected", String(on));
      }
      if (bars.cap) bars.cap.style.width = st.capW;
      if (bars.dis) bars.dis.style.width = st.disW;
      if (bars.rng) bars.rng.style.width = st.rngW;
      if (vals.cap) vals.cap.textContent = st.capT;
      if (vals.dis) vals.dis.textContent = st.disT;
      if (vals.rng) vals.rng.textContent = st.rngT;
      sim.classList.toggle("boost", st.boost);
      if (ring) {
        ring.setAttribute("r", st.boost ? "53" : "44");
        ring.setAttribute("stroke-opacity", st.boost ? "0.78" : "0");
      }
    };

    for (const b of tabs) {
      b.addEventListener("click", () => setMode(b.dataset.kmode, true));
    }
    setMode("balanced", false);
  }

  setupReveals(instant) {
    if (instant) return;
    const head = this.root.querySelector(".chapter");
    const paras = [...this.root.querySelectorAll(".prose p")];
    const poly = this.root.querySelector(".radar-polaris");
    const keel = this.root.querySelector(".keel");

    const h2 = head.querySelector("h2"), lat = head.querySelector(".latin"), sub = head.querySelector("p"), num = head.querySelector(".numeral");
    gsap.set([lat, sub], { opacity: 0, y: 10 });
    gsap.set(h2, { opacity: 0, y: 16 });
    if (num) gsap.set(num, { opacity: 0, y: -12 });
    gsap.set(paras, { opacity: 0, y: 14 });
    if (poly) gsap.set(poly, { opacity: 0, scale: 0.72, transformOrigin: "444px 348px" });
    if (keel) gsap.set(keel, { opacity: 0, y: 18 });

    ScrollTrigger.create({
      trigger: head, start: "top 85%", once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        if (num) tl.to(num, { opacity: 1, y: 0, duration: 1.0, ease: "power3.out" }, 0);
        tl.to(lat, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, 0.04)
          .to(h2, { opacity: 1, y: 0, duration: 0.85, ease: "power4.out" }, 0.1)
          .to(sub, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 0.22)
          .to(paras, { opacity: 1, y: 0, duration: 0.75, stagger: 0.12, ease: "power3.out" }, 0.26);
      },
    });
    if (poly) {
      ScrollTrigger.create({
        trigger: this.root.querySelector(".chart"), start: "top 80%", once: true,
        onEnter: () => gsap.to(poly, { opacity: 1, scale: 1, duration: 1.05, ease: "power3.out" }),
      });
    }
    if (keel) {
      ScrollTrigger.create({
        trigger: keel, start: "top 86%", once: true,
        onEnter: () => gsap.to(keel, { opacity: 1, y: 0, duration: 0.85, ease: "power3.out" }),
      });
    }
  }
}

// ================================================================ Ⅳ 炮口与发射台（活弹道脉冲 + 实录直达）
const ARSENAL_CLIP_MAP = {
  Tracker: "arsenal_01",
  Expander: "arsenal_02",
  Crystal: "arsenal_03",
};

function trajectorySvg(kind) {
  const w = 150, h = 44, y = 22;
  const st = `stroke="${LINE}" fill="none" stroke-linecap="round"`;
  let body = "";
  if (kind === "Phonon") {
    const pts = [];
    for (let x = 0; x <= 130; x++) pts.push(`${x === 0 ? "M" : "L"}${x} ${(y + 9 * Math.sin(x / 6) * Math.pow(x / w, 1.6)).toFixed(1)}`);
    const d = pts.join(" ");
    body = `<path d="${d}" ${st} stroke-opacity=".46" stroke-width=".8"/>
      <path class="traj-pulse" pathLength="100" d="${d}" stroke="#8fdcef" fill="none" stroke-width="1.35" stroke-linecap="round"/>
      <circle class="traj-node-end" cx="138" cy="${y}" r="5" ${st} stroke-opacity=".55"/>`;
  } else if (kind === "Magnetar") {
    const forks = [-15, 0, 15].map((d) => `M70 ${y} Q105 ${(y + d * 0.4).toFixed(1)} 142 ${y + d}`);
    body = `<path d="M4 ${y} L70 ${y}" ${st} stroke-opacity=".48" stroke-width=".8"/>
      <path class="traj-trunk" pathLength="100" d="M4 ${y} L70 ${y}" stroke="#8fdcef" fill="none" stroke-width="1.35" stroke-linecap="round"/>`
      + forks.map((fd) => `<path d="${fd}" ${st} stroke-opacity=".42" stroke-width=".7"/><path class="traj-branch" pathLength="100" d="${fd}" stroke="#8fdcef" fill="none" stroke-width="1.15" stroke-linecap="round"/>`).join("")
      + `<circle class="traj-node-hit" cx="70" cy="${y}" r="2.2" fill="#fff" fill-opacity=".8"/>`;
  } else if (kind === "Expander") {
    body = [0, 1, 2].map((k) => {
      const d = `M4 ${y + 14} Q75 ${y - 26 - k * 6} 146 ${y + 4 + k * 4}`;
      return `<path d="${d}" ${st} stroke-opacity="${(0.50 - k * 0.14).toFixed(2)}" stroke-width=".8"/>
        <path class="traj-pulse" pathLength="100" d="${d}" stroke="#8fdcef" fill="none" stroke-width="${(1.3 - k * 0.25).toFixed(2)}" stroke-opacity="${(0.95 - k * 0.28).toFixed(2)}" stroke-linecap="round"/>`;
    }).join("");
  } else if (kind === "Stream") {
    body = `<defs><linearGradient id="sf-beam" gradientUnits="userSpaceOnUse" x1="4" y1="0" x2="150" y2="0">
      <stop offset="0" stop-color="${LINE}" stop-opacity=".75"/><stop offset=".7" stop-color="${LINE}" stop-opacity=".3"/><stop offset="1" stop-color="${LINE}" stop-opacity="0"/>
      </linearGradient></defs>
      <path d="M6 ${y} L150 ${y}" stroke="url(#sf-beam)" stroke-width="1.2"/>
      <path class="traj-pulse fast" pathLength="100" d="M6 ${y} L148 ${y}" stroke="#8fdcef" fill="none" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M6 ${y - 3} L104 ${y - 3} M6 ${y + 3} L104 ${y + 3}" stroke="url(#sf-beam)" stroke-width=".5" stroke-opacity=".5"/>
      <circle class="traj-node" cx="6" cy="${y}" r="2.4" fill="#fff" fill-opacity=".85"/>`;
  } else if (kind === "Pulser") {
    body = Array.from({ length: 9 }, (_, i) =>
      `<circle class="traj-dot" style="--di:${i}" cx="${(8 + i * 15 + i * i * 0.6).toFixed(1)}" cy="${y}" r="${(2.2 - i * 0.12).toFixed(2)}" fill="${LINE}" fill-opacity="${(0.75 - i * 0.06).toFixed(2)}"/>`
    ).join("");
  } else if (kind === "Impulse") {
    body = `<path d="M4 ${y} L132 ${y}" ${st} stroke-opacity=".52" stroke-width="1"/>
      <path class="traj-pulse fast" pathLength="100" d="M4 ${y} L132 ${y}" stroke="#8fdcef" fill="none" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M124 ${y - 5} L136 ${y} L124 ${y + 5}" ${st} stroke-opacity=".65" stroke-width=".9"/>`
      + Array.from({ length: 5 }, (_, i) => `<path d="M${10 + i * 14} ${y - 7} L${22 + i * 14} ${y - 7}" ${st} stroke-opacity=".22" stroke-width=".7"/>`).join("");
  } else if (kind === "Tracker") {
    let tx = 120, ty = 40, px = 4, py = 6;
    const pts = [];
    for (let k = 0; k < 140; k++) {
      pts.push(`${k === 0 ? "M" : "L"}${px.toFixed(1)} ${py.toFixed(1)}`);
      const dx = tx - px, dy = ty - py, d = Math.hypot(dx, dy) || 1;
      px += (dx / d) * 1.1; py += (dy / d) * 1.1; tx += 0.55;
      if (d < 2) break;
    }
    const d = pts.join(" ");
    body = `<path d="${d}" ${st} stroke-opacity=".48" stroke-width=".8"/>
      <path class="traj-pulse" pathLength="100" d="${d}" stroke="#8fdcef" fill="none" stroke-width="1.35" stroke-linecap="round"/>
      <path d="M120 40 L${tx.toFixed(1)} 40" ${st} stroke-opacity=".2" stroke-width=".7" stroke-dasharray="1 4"/>`;
  } else {
    body = `<path d="M4 ${y} L104 ${y}" ${st} stroke-opacity=".48" stroke-width=".8"/>
      <path class="traj-trunk" pathLength="100" d="M4 ${y} L104 ${y}" stroke="#8fdcef" fill="none" stroke-width="1.35" stroke-linecap="round"/>`
      + [-50, -25, 0, 25, 50].map((a) => {
        const fd = `M106 ${y} L${(106 + 34 * Math.cos((a * Math.PI) / 180)).toFixed(1)} ${(y + 34 * Math.sin((a * Math.PI) / 180) * 0.6).toFixed(1)}`;
        return `<path d="${fd}" ${st} stroke-opacity=".38" stroke-width=".7"/><path class="traj-branch" pathLength="100" d="${fd}" stroke="#8fdcef" fill="none" stroke-width="1.15" stroke-linecap="round"/>`;
      }).join("")
      + `<path class="traj-node-hit" d="M100 ${y - 5} L106 ${y} L100 ${y + 5} L94 ${y}Z" stroke="${LINE}" stroke-opacity=".75" fill="none" stroke-width=".8"/>`;
  }
  return `<svg class="traj" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${body}</svg>`;
}

const ARSENAL_REELS = [
  {
    id: "arsenal_01",
    tab: "追迹",
    code: "阵列追迹 PD · 反舰级点防御",
    title: "追迹",
    en: "TRACKER ARRAY",
    line: "众所周知，北极星的所有点防御角色都由反舰武器兼任。扫清来袭导弹与战机的同时，余势即可压制轻型舰船。",
  },
  {
    id: "arsenal_02",
    tab: "激发管",
    code: "拓扑态激发管 · 曲线弹道",
    title: "曲线弹道",
    en: "EXPANDER ARC",
    line: "将中子展开为宏观尺度的物质云，使其沿曲线轨迹飞行，从常规直线射界之外绕切敌舰侧舷。",
  },
  {
    id: "arsenal_03",
    tab: "碎晶",
    code: "碎晶重炮 · 动能爆裂",
    title: "碎片风暴",
    en: "CRYSTAL SHATTER",
    line: "发射菱晶弹体。命中后产生动能爆炸，并分裂出高速溅射碎片覆盖整片护盾与周边目标。",
  },
];

export class ArsenalSection {
  constructor(root, { audio = null, lenis = null, immediate = false, reducedMotion = false } = {}) {
    this.root = root;
    this.audio = audio;
    this.lenis = lenis;
    this.reelStage = new PolarisReelStage(root.querySelector(".aperture-wrap"), ARSENAL_REELS, {
      nextLabel: "V · 浸染至蓝",
      modeLabel: "战例实录 · 武器火控",
      audio,
      lenis,
      immediate,
      reducedMotion,
    });
    this.buildArmory();
    this.setupReveals(immediate || reducedMotion);
  }

  get scrollTarget() { return this.reelStage.scrollTarget; }
  apply(p) { this.reelStage.apply(p); }
  capture(params) { this.reelStage.capture(params); }
  frame(dt) { this.reelStage.frame(dt); }

  buildArmory() {
    const box = this.root.querySelector(".armory");
    if (!box) return;
    box.innerHTML = ARSENAL.map((fam) => {
      const guns = fam.weapons.map((wp) =>
        `<span class="arm-gun" data-name="${wp.name}"><img src="weapons/${wp.id}.webp" width="${wp.w}" height="${wp.h}" loading="lazy" decoding="async" alt="${wp.name}"></span>`
      ).join("");
      const defaultWp = fam.weapons[fam.weapons.length - 1]?.name || "";
      const clipId = ARSENAL_CLIP_MAP[fam.en] || "";
      const jumpBtn = clipId
        ? `<button type="button" class="reel-jump" data-clip="${clipId}">› 观看实录</button>`
        : "";
      return `<div class="arm">
        <div class="arm-guns">${guns}</div>
        <div class="arm-text">
          <div class="arm-head"><h4>${fam.cn}</h4><span class="latin">${fam.en}</span><span class="slot s-${fam.slot.toLowerCase()}">${fam.slotCn}</span></div>
          ${trajectorySvg(fam.en)}
          <p>${fam.line}</p>
          <div class="arm-foot">
            <div class="arm-pick" data-default="${defaultWp}">${fam.weapons.map((w) => w.name).join(" · ")}</div>
            ${jumpBtn}
          </div>
        </div>
      </div>`;
    }).join("");

    for (const arm of box.querySelectorAll(".arm")) {
      const pick = arm.querySelector(".arm-pick");
      const fullText = pick.textContent;
      for (const g of arm.querySelectorAll(".arm-gun")) {
        g.addEventListener("mouseenter", () => {
          pick.textContent = g.dataset.name;
          pick.classList.add("hi");
        });
        g.addEventListener("mouseleave", () => {
          pick.textContent = fullText;
          pick.classList.remove("hi");
        });
      }
      const jb = arm.querySelector(".reel-jump");
      if (jb) jb.addEventListener("click", () => this.reelStage.jumpToClip(jb.dataset.clip));
    }
  }

  setupReveals(instant) {
    if (instant) return;
    const head = this.root.querySelector(".chapter");
    const arms = [...this.root.querySelectorAll(".arm")];
    const lead = this.root.querySelector(".aperture-lead");

    const h2 = head.querySelector("h2"), lat = head.querySelector(".latin"), sub = head.querySelector("p"), num = head.querySelector(".numeral");
    gsap.set([lat, sub], { opacity: 0, y: 10 });
    gsap.set(h2, { opacity: 0, y: 16 });
    if (num) gsap.set(num, { opacity: 0, y: -12 });
    gsap.set(arms, { opacity: 0, y: 18 });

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
    ScrollTrigger.create({
      trigger: this.root.querySelector(".armory"), start: "top 84%", once: true,
      onEnter: () => gsap.to(arms, { opacity: 1, y: 0, duration: 0.75, stagger: 0.06, ease: "power3.out" }),
    });
    if (lead) {
      const line = lead.querySelector(".al-line");
      const texts = [...lead.querySelectorAll(".al-code, .al-note")];
      gsap.set(line, { scaleX: 0, transformOrigin: "left" });
      gsap.set(texts, { opacity: 0, y: 6 });
      ScrollTrigger.create({
        trigger: lead, start: "top 90%", once: true,
        onEnter: () => {
          const tl = gsap.timeline();
          tl.to(line, { scaleX: 1, duration: 0.8, ease: "power4.out" }, 0)
            .to(texts, { opacity: 1, y: 0, duration: 0.55, stagger: 0.08, ease: "power3.out" }, 0.08);
        },
      });
    }
  }
}

// ================================================================ Ⅴ 浸染至蓝（螺线三步联动 + 星座网点亮 + 实录直达）
const TRAIT_REELS = [
  {
    id: "flutter_01",
    tab: "晶格颤振",
    code: "冲击枪注入 · 扳机崩解",
    title: "颤振崩解",
    en: "FLUTTER SHATTER",
    line: "冲击枪在目标船体与护盾内不断蓄积不稳定共振，逼近临界后由扳机式武器命中引爆剧烈崩解。",
  },
  {
    id: "formation_01",
    tab: "幅能网络",
    code: "星辉调频器 · 软幅能共享",
    title: "幅能网络",
    en: "HARMONIZED GRID",
    line: "与附近同样装配星辉调频器的友舰自动同步软幅能，借助友舰富余耗散分摊开火负载，显著提升整条战线的持续火力输出效率。",
  },
];

export class TraitsSection {
  constructor(root, { audio = null, lenis = null, immediate = false, reducedMotion = false } = {}) {
    this.root = root;
    this.audio = audio;
    this.lenis = lenis;
    this.reducedMotion = reducedMotion;
    this.canvas = root.querySelector("canvas.spiral-canvas");
    this.ctx = this.canvas.getContext("2d");
    this.t = immediate ? 4.8 : 0;
    this.active = immediate;
    this.stepFocus = -1; // -1=自动循环, 0=注入(0→100), 1=共振(100→195), 2=崩解(200)
    this.stepPhaseT = 0;
    this.curFillV = immediate ? 168 : 0;
    this.curBurst = 0;
    this.curAlpha = 1;
    this.wasResetting = false;

    this.shards = this.makeShards();
    this.reelStage = new PolarisReelStage(root.querySelector(".aperture-wrap"), TRAIT_REELS, {
      nextLabel: "VI · Triglav",
      modeLabel: "战例实录 · 战斗特性",
      audio,
      lenis,
      immediate,
      reducedMotion,
    });
    this.resizeSpiral();
    this.setupFlutterSteps();
    this.buildNetwork();
    this.setupReveals(immediate || reducedMotion);
  }

  get scrollTarget() { return this.reelStage.scrollTarget; }
  apply(p) { this.reelStage.apply(p); }
  capture(params) { this.reelStage.capture(params); }

  makeShards() {
    let s = 9137;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    return Array.from({ length: 28 }, () => ({
      a: rand() * Math.PI * 2,
      d: 10 + rand() * 58,
      len: 3.5 + rand() * 7.5,
      op: 0.25 + rand() * 0.65,
      sp: 0.6 + rand() * 0.9,
    }));
  }

  setupFlutterSteps() {
    const steps = [...this.root.querySelectorAll(".flutter .step")];
    const flHead = this.root.querySelector(".fl-head");
    if (flHead && !flHead.querySelector(".reel-jump")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "reel-jump";
      btn.textContent = "› 观看实录";
      btn.addEventListener("click", () => this.reelStage.jumpToClip("flutter_01"));
      flHead.appendChild(btn);
    }

    steps.forEach((el, idx) => {
      el.setAttribute("tabindex", "0");
      el.classList.add("is-interactive");
      const enter = () => {
        this.stepFocus = idx;
        this.stepPhaseT = 0;
        steps.forEach((s, i) => s.classList.toggle("active", i === idx));
        this.drawSpiral();
      };
      const leave = () => {
        if (this.stepFocus === idx) {
          this.stepFocus = -1;
          steps.forEach((s) => s.classList.remove("active"));
        }
      };
      el.addEventListener("mouseenter", enter);
      el.addEventListener("focus", enter);
      el.addEventListener("mouseleave", leave);
      el.addEventListener("blur", leave);
      el.addEventListener("click", () => {
        this.audio?.playCue("star_tick");
        enter();
      });
    });
  }

  resizeSpiral() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.S = 440;
    this.canvas.width = Math.round(this.S * dpr);
    this.canvas.height = Math.round(this.S * dpr);
    this.drawSpiral();
  }

  drawSpiral(dt = 0) {
    const ctx = this.ctx, S = this.S, c = S / 2;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);

    const r0 = 196, r1 = 34, turns = 2.6;
    const P = (v) => {
      const th = (v / 200) * turns * Math.PI * 2 - Math.PI / 2;
      const r = r0 - ((r0 - r1) * v) / 200;
      return [c + r * Math.cos(th), c + r * Math.sin(th)];
    };

    let tgtFillV, tgtBurst, tgtAlpha;
    if (this.stepFocus === 0) {
      tgtFillV = 64 + Math.sin(this.stepPhaseT * 2.0) * 28; // 01 注入：柔和蓄能段
      tgtBurst = 0;
      tgtAlpha = 1;
      this.wasResetting = false;
    } else if (this.stepFocus === 1) {
      tgtFillV = 152 + Math.sin(this.stepPhaseT * 2.2) * 32; // 02 共振：100→195 染蓝共振段
      tgtBurst = 0;
      tgtAlpha = 1;
      this.wasResetting = false;
    } else if (this.stepFocus === 2) {
      tgtFillV = 200;
      const bCyc = (this.stepPhaseT % 2.2) / 2.2;
      tgtBurst = bCyc < 0.78 ? (bCyc / 0.78) : 1 - (bCyc - 0.78) / 0.22; // 03 崩解：柔和呼吸迸散，无硬跳
      tgtAlpha = 1;
      this.wasResetting = false;
    } else {
      const cyc = this.reducedMotion ? 0.56 : (this.t % 9.2) / 9.2;
      if (cyc < 0.62) {
        const u = cyc / 0.62;
        const eased = u * u * (3 - 2 * u);
        tgtFillV = eased * 200;
        tgtBurst = 0;
        tgtAlpha = clamp01(u / 0.08);
        if (this.wasResetting) {
          this.curFillV = 0;
          this.curBurst = 0;
          this.wasResetting = false;
        }
      } else if (cyc < 0.86) {
        tgtFillV = 200;
        const bu = (cyc - 0.62) / 0.24;
        tgtBurst = 1 - Math.pow(1 - bu, 2.2);
        tgtAlpha = 1;
      } else if (cyc < 0.96) {
        // 周期末尾先优雅淡出余烬，绝不从 200 硬跳回 0！
        tgtFillV = 200;
        tgtBurst = 1;
        tgtAlpha = 1 - (cyc - 0.86) / 0.10;
      } else {
        tgtFillV = 0;
        tgtBurst = 0;
        tgtAlpha = 0;
        this.wasResetting = true;
      }
    }

    if (dt <= 0 || this.reducedMotion) {
      this.curFillV = tgtFillV;
      this.curBurst = tgtBurst;
      this.curAlpha = tgtAlpha;
    } else {
      const damp = 1 - Math.exp(-dt * 7.5);
      this.curFillV += (tgtFillV - this.curFillV) * damp;
      this.curBurst += (tgtBurst - this.curBurst) * damp;
      this.curAlpha += (tgtAlpha - this.curAlpha) * (1 - Math.exp(-dt * 9.0));
    }

    const fillV = this.curFillV;
    const burst = this.curBurst;
    const visA = this.curAlpha;

    // 淡底轨参考螺线
    ctx.strokeStyle = `rgba(${LINE_RGB}, 0.10)`;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let v = 0; v <= 200; v += 2) {
      const [x, y] = P(v);
      if (v === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 活螺线随 fillV 逐段收紧并染蓝（周期末平滑淡隐）
    if (visA > 0.008 && fillV > 2) {
      ctx.lineCap = "round";
      const step = 2;
      for (let v = 0; v < fillV - step; v += step) {
        const [x0, y0] = P(v);
        const [x1, y1] = P(v + step);
        const frac = v / 200;
        const op = (0.16 + 0.72 * Math.pow(frac, 1.35)) * (1 - burst * 0.42) * visA;
        ctx.strokeStyle = v >= 100 ? `rgba(${CYAN_RGB}, ${op.toFixed(3)})` : `rgba(${LINE_RGB}, ${op.toFixed(3)})`;
        ctx.lineWidth = 0.65 + 0.95 * frac;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
    }

    // 200 处断口光晕与崩解飞散碎片
    const [ex, ey] = P(200);
    const nearFull = clamp01((fillV - 182) / 18);
    const glowR = 22 + burst * 28;
    const glowOp = (0.16 + nearFull * (0.64 * (1 - burst * 0.75))) * (0.35 + 0.65 * visA);
    const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, glowR);
    g.addColorStop(0, `rgba(232, 248, 252, ${(glowOp * 0.85).toFixed(3)})`);
    g.addColorStop(0.4, `rgba(${CYAN_RGB}, ${(glowOp * 0.38).toFixed(3)})`);
    g.addColorStop(1, `rgba(${CYAN_RGB}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(ex, ey, glowR, 0, Math.PI * 2); ctx.fill();

    const shardExpand = this.reducedMotion ? 0.65 : (0.14 + nearFull * (0.16 + burst * 0.95));
    const shardFade = (this.reducedMotion ? 0.85 : (0.16 + nearFull * Math.sin((1 - burst * 0.92) * Math.PI * 0.5))) * visA;
    if (shardFade > 0.01) {
      ctx.lineWidth = 0.9;
      for (const sh of this.shards) {
        const d = sh.d * shardExpand;
        const x = ex + d * Math.cos(sh.a), y = ey + d * Math.sin(sh.a);
        ctx.strokeStyle = `rgba(191, 239, 255, ${(sh.op * shardFade).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + sh.len * Math.cos(sh.a + 1), y + sh.len * Math.sin(sh.a + 1));
        ctx.stroke();
      }
    }

    // 刻度节点：0 / 100 可视 / 150 / 200
    ctx.font = '10px Consolas, "Cascadia Mono", monospace';
    for (const [v, lab] of [[0, "0"], [100, "100　可视"], [150, "150"], [200, "200"]]) {
      const [x, y] = P(v);
      const nx = x - c, ny = y - c, d = Math.hypot(nx, ny) || 1;
      const lit = visA > 0.25 && fillV >= v;
      ctx.fillStyle = lit ? "rgba(255, 255, 255, 0.9)" : `rgba(${LINE_RGB}, 0.35)`;
      ctx.beginPath(); ctx.arc(x, y, lit ? 2.5 : 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = lit ? "rgba(182, 224, 236, 0.92)" : "rgba(111, 140, 152, 0.55)";
      ctx.textAlign = nx >= 0 ? "left" : "right";
      ctx.fillText(lab, x + (nx / d) * 16, y + (ny / d) * 16 + 4);
    }
  }

  buildNetwork() {
    const svg = this.root.querySelector("svg.net");
    const mechs = [...this.root.querySelectorAll(".mechs .mech")];
    if (!svg) return;

    // 6 个协同机制卡片的星座主节点 + 10 个外围星点（悬停某卡片时点亮其星座连线！）
    const mechAnchors = [
      [185, 118], [860, 148],
      [195, 310], [865, 342],
      [190, 500], [855, 530],
    ];
    let s = 2137;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const extras = Array.from({ length: 10 }, () => [120 + rand() * 840, 55 + rand() * 510]);
    const pts = [...mechAnchors, ...extras];

    const parts = [];
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
        const maxD = (i < 6 && j < 6) ? 720 : 290;
        if (d < maxD) {
          const op = (i < 6 && j < 6) ? 0.10 : (0.14 * (1 - d / maxD));
          const owners = [];
          if (i < 6) owners.push(i);
          if (j < 6) owners.push(j);
          parts.push(`<path class="net-edge" data-owners="${owners.join(",")}" d="M${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} L${pts[j][0].toFixed(1)} ${pts[j][1].toFixed(1)}" stroke="${LINE}" stroke-opacity="${op.toFixed(3)}" stroke-width=".7"/>`);
        }
      }
    }
    pts.forEach(([x, y], i) => {
      const cls = i < 6 ? `net-dot" data-owner="${i}` : "net-dot";
      parts.push(`<circle class="${cls}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i < 6 ? 2.2 : 1.4}" fill="#ffffff" fill-opacity="${i < 6 ? ".48" : ".3"}"/>`);
    });
    svg.innerHTML = parts.join("");

    const netEdges = [...svg.querySelectorAll(".net-edge")];
    const netDots = [...svg.querySelectorAll(".net-dot[data-owner]")];

    mechs.forEach((m, idx) => {
      // 给第一枚「星辉调频器」加上直达幅能网络实录的发丝跳转
      if (idx === 0 && !m.querySelector(".reel-jump")) {
        const jump = document.createElement("button");
        jump.type = "button";
        jump.className = "reel-jump";
        jump.textContent = "› 观看幅能网络实录";
        jump.addEventListener("click", () => this.reelStage.jumpToClip("formation_01"));
        m.querySelector("div:last-child")?.appendChild(jump);
      }
      const hi = (on) => {
        m.classList.toggle("hi", on);
        for (const e of netEdges) {
          const list = e.dataset.owners ? e.dataset.owners.split(",") : [];
          e.classList.toggle("hi", on && list.includes(String(idx)));
        }
        for (const d of netDots) {
          d.classList.toggle("hi", on && d.dataset.owner === String(idx));
        }
      };
      m.addEventListener("mouseenter", () => hi(true));
      m.addEventListener("mouseleave", () => hi(false));
    });
  }

  setupReveals(instant) {
    if (instant) return;
    const head = this.root.querySelector(".chapter");
    const paras = [...this.root.querySelectorAll(".prose p")];
    const steps = [...this.root.querySelectorAll(".step")];
    const mechs = [...this.root.querySelectorAll(".mech")];

    const h2 = head.querySelector("h2"), lat = head.querySelector(".latin"), sub = head.querySelector("p"), num = head.querySelector(".numeral");
    gsap.set([lat, sub], { opacity: 0, y: 10 });
    gsap.set(h2, { opacity: 0, y: 16 });
    if (num) gsap.set(num, { opacity: 0, y: -12 });
    gsap.set(paras, { opacity: 0, y: 14 });
    gsap.set(steps, { opacity: 0, y: 14 });
    gsap.set(mechs, { opacity: 0, y: 18 });

    ScrollTrigger.create({
      trigger: this.root.querySelector(".flutter"),
      start: "top bottom",
      end: "bottom top",
      onToggle: (st) => { this.active = st.isActive; },
    });
    ScrollTrigger.create({
      trigger: head, start: "top 85%", once: true,
      onEnter: () => {
        const tl = gsap.timeline();
        if (num) tl.to(num, { opacity: 1, y: 0, duration: 1.0, ease: "power3.out" }, 0);
        tl.to(lat, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, 0.04)
          .to(h2, { opacity: 1, y: 0, duration: 0.85, ease: "power4.out" }, 0.1)
          .to(sub, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 0.22)
          .to(paras, { opacity: 1, y: 0, duration: 0.75, stagger: 0.12, ease: "power3.out" }, 0.26);
      },
    });
    ScrollTrigger.create({
      trigger: this.root.querySelector(".flutter"), start: "top 82%", once: true,
      onEnter: () => gsap.to(steps, { opacity: 1, y: 0, duration: 0.7, stagger: 0.12, ease: "power3.out" }),
    });
    ScrollTrigger.create({
      trigger: this.root.querySelector(".mechs"), start: "top 84%", once: true,
      onEnter: () => gsap.to(mechs, { opacity: 1, y: 0, duration: 0.72, stagger: 0.08, ease: "power3.out" }),
    });
  }

  frame(dt) {
    if (this.active) {
      this.t += dt;
      if (this.stepFocus >= 0) this.stepPhaseT += dt;
      this.drawSpiral(dt);
    }
    this.reelStage.frame(dt);
  }
}
