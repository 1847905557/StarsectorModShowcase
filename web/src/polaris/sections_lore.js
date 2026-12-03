// Ⅵ Triglav（可交互星系轨道仪）+ Ⅶ 北天极学院（四系特质星图切换 + 完整格言/作者档案 + 层级筛选与点选锁定）
// + Ⅷ 一名普通学员（表情差分实时联动 + 星环响应 + 战斗台词弧双向高亮）
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import PERKS_DATA from "./data/perks.json";

const LINE = "#cfeaf3";
const LINE_RGB = "207, 234, 243";
const CYAN_RGB = "143, 220, 239";

// 与静态版 PolarisShowcase/tools/gen_full.py 完全一致的真实轨道次序与文案
const PLANETS = [
  { key: "veles", name: "Veles", tag: "星系关隘", desc: "Triglav 星系的关隘。高空的拉锯战与低空的轰炸，已在它的表面留下了无法抹除的痕迹。", x: 800, y: 210, dm: 170, side: "l", orbitIdx: 0 },
  { key: "perun", name: "Perun", tag: "北极星首府", desc: "拥有脆弱生物圈的行星，运行在几条小行星带之间。独特的位置造就了它近乎完美的自然星际防御能力。", x: 262, y: 600, dm: 236, side: "r", orbitIdx: 1 },
  { key: "chernobog", name: "Chernobog", tag: "军事要塞", desc: "位于小行星带之内的贫瘠星球，几乎没有生产开发价值，但依仗天险，适合作为加工基地或军事堡垒。", x: 760, y: 1000, dm: 150, side: "l", orbitIdx: 2, moonOfVesna: true },
  { key: "belobog", name: "Belobog", tag: "穹顶都市", desc: "阴冷且沉默的沙海。穹顶都市与生态巢区，坚韧地从崖边与谷底生长而出。", x: 744, y: 1262, dm: 150, side: "l", orbitIdx: 2, moonOfVesna: true },
  { key: "hors", name: "Hors", tag: "海盗自由港", desc: "被永久冰层包裹的岩质星球。只有被逼无路的落魄者，才会考虑在此休整。", x: 250, y: 1520, dm: 170, side: "r", orbitIdx: 3 },
];
const STAR = [540, -150];
const VESNA = [884, 1080];
const MONUMENT = { x: 825, y: 1675, dm: 68 };

/** 沿圆弧排列台词的共用工具（支持双向点击高亮星点） */
function renderArcQuotes(host, items, { step, R, apex, side, width, cw, interactive = false }) {
  const n = items.length;
  const Hh = step * (n - 1) + 130;
  const cy = (step * (n - 1)) / 2 + 14;
  const sgn = side === "l" ? 1 : -1;
  const cx = apex - sgn * R;
  const xAt = (y) => cx + sgn * Math.sqrt(Math.max(0, R * R - (y - cy) ** 2));
  const gap = 26;

  const arcPts = [];
  for (let y = -10; y <= Hh - 50; y += 4) {
    const px = xAt(y) - gap;
    arcPts.push(`${arcPts.length === 0 ? "M" : "L"}${px.toFixed(1)} ${y.toFixed(1)}`);
  }
  const defs = `<defs><radialGradient id="aqGlow"><stop offset="0" stop-color="#e8f8fc" stop-opacity=".85"/>
    <stop offset=".35" stop-color="#8fdcef" stop-opacity=".28"/><stop offset="1" stop-color="#8fdcef" stop-opacity="0"/></radialGradient></defs>`;
  const dots = [];
  const blocks = [];
  items.forEach(([q, c, meta], i) => {
    const y = i * step;
    const x = xAt(y + 14);
    const dx = x - gap;
    dots.push(`<g class="aq-dot" data-idx="${i}">
      <circle class="aq-halo" cx="${dx.toFixed(1)}" cy="${(y + 14).toFixed(1)}" r="9" fill="url(#aqGlow)"/>
      <circle class="aq-core" cx="${dx.toFixed(1)}" cy="${(y + 14).toFixed(1)}" r="2.2" fill="#ffffff" fill-opacity=".85"/>
    </g>`);
    const moodAttr = meta ? ` data-mood="${meta}"` : "";
    const tag = interactive ? "button" : "div";
    const extra = interactive ? ` type="button" class="aq aq-btn" data-idx="${i}"${moodAttr}` : ` class="aq" data-idx="${i}"${moodAttr}`;
    blocks.push(`<${tag}${extra} style="left:${Math.round(x)}px;top:${y}px;width:${width}px">
      <span class="q">${q}</span><span class="c">${c}</span></${tag}>`);
  });
  host.style.height = `${Hh}px`;
  host.innerHTML = `<svg class="aq-arc" width="${cw}" height="${Hh}" viewBox="0 0 ${cw} ${Hh}" aria-hidden="true">${defs}
    <path d="${arcPts.join(" ")}" stroke="${LINE}" stroke-opacity=".26" stroke-width=".8" fill="none"/>${dots.join("")}</svg>${blocks.join("")}`;
}

// ================================================================ Ⅵ Triglav（可交互活星系轨道仪）
export class SystemSection {
  constructor(root, { audio = null, immediate = false, reducedMotion = false } = {}) {
    this.root = root;
    this.audio = audio;
    this.reducedMotion = reducedMotion;
    this.orrery = root.querySelector(".orrery");
    this.canvas = root.querySelector("canvas.orrery-canvas");
    this.ctx = this.canvas.getContext("2d");
    this.W = 1080;
    this.H = 1780;
    this.t = 0;
    this.active = immediate;
    this.hoverKey = null;

    this.buildOrreryDOM();
    this.initBelts();
    this.resize();
    this.setupReveals(immediate || reducedMotion);
  }

  buildOrreryDOM() {
    const wins = [];
    for (const p of PLANETS) {
      wins.push(`<div class="pw" data-body="${p.key}" tabindex="0" role="group" aria-label="${p.name} · ${p.tag}" style="left:${Math.round(p.x - p.dm / 2)}px;top:${Math.round(p.y - p.dm / 2)}px;width:${p.dm}px;height:${p.dm}px">
        <img src="planets/${p.key}.webp" width="480" height="300" loading="lazy" decoding="async" alt="${p.name}"></div>`);
      const tx = p.side === "l" ? p.x - p.dm / 2 - 44 - 360 : p.x + p.dm / 2 + 44;
      wins.push(`<div class="pt ${p.side}" data-body="${p.key}" style="left:${Math.round(tx)}px;top:${Math.round(p.y - 58)}px">
        <h4>${p.name}</h4><span>${p.tag}</span><p>${p.desc}</p></div>`);
    }
    wins.push(`<div class="pw ghost" data-body="monument" tabindex="0" role="group" aria-label="未知空位坐标" style="left:${Math.round(MONUMENT.x - MONUMENT.dm / 2)}px;top:${Math.round(MONUMENT.y - MONUMENT.dm / 2)}px;width:${MONUMENT.dm}px;height:${MONUMENT.dm}px"><img src="planets/monument.webp" width="480" height="300" loading="lazy" decoding="async" alt=""></div>
      <div class="pt l" data-body="monument" style="left:386px;top:1632px"><h4>？</h4><span>星图上空无一物</span><p>清冷的淡淡荧光。</p></div>`);
    this.orrery.insertAdjacentHTML("beforeend", wins.join(""));

    this.bodyEls = [...this.orrery.querySelectorAll("[data-body]")];
    const setFocus = (key) => {
      if (this.hoverKey === key) return;
      this.hoverKey = key;
      this.orrery.classList.toggle("has-focus", Boolean(key));
      for (const el of this.bodyEls) {
        el.classList.toggle("focused", Boolean(key) && el.dataset.body === key);
      }
      if (key) this.audio?.playCue("star_tick");
      this.draw();
    };

    for (const el of this.bodyEls) {
      const k = el.dataset.body;
      el.addEventListener("mouseenter", () => setFocus(k));
      el.addEventListener("focus", () => setFocus(k));
      el.addEventListener("mouseleave", () => { if (this.hoverKey === k) setFocus(null); });
      el.addEventListener("blur", () => { if (this.hoverKey === k) setFocus(null); });
    }
  }

  initBelts() {
    const [sx, sy] = STAR;
    const anchors = [
      [3200, Math.hypot(PLANETS[0].x - sx, PLANETS[0].y - sy)],
      [8400, Math.hypot(PLANETS[1].x - sx, PLANETS[1].y - sy)],
      [12500, Math.hypot(VESNA[0] - sx, VESNA[1] - sy)],
      [18000, Math.hypot(PLANETS[4].x - sx, PLANETS[4].y - sy)],
    ];
    this.orbitRadii = anchors.map(([, r]) => r);
    const rOf = (d) => {
      for (let i = 0; i < anchors.length - 1; i++) {
        const [d0, r0] = anchors[i], [d1, r1] = anchors[i + 1];
        if (d <= d1) return r0 + ((r1 - r0) * (d - d0)) / (d1 - d0);
      }
      return anchors[anchors.length - 1][1];
    };

    let seed = 4093;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-6, rand()))) * Math.cos(Math.PI * 2 * rand());

    this.asteroids = [];
    for (const d of [4000, 4200, 4600, 7300, 7400, 7600, 9600]) {
      const baseR = rOf(d);
      const speed = (0.0022 + 1.8 / baseR) * (rand() > 0.5 ? 1 : 0.8);
      for (let i = 0; i < 200; i++) {
        this.asteroids.push({
          r: baseR + gauss() * 7.5,
          a: -0.25 + rand() * (Math.PI + 0.5),
          size: rand() < 0.4 ? 0.55 : rand() < 0.8 ? 0.72 : 0.95,
          op: 0.14 + rand() * 0.28,
          speed,
        });
      }
    }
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

    const [sx, sy] = STAR;
    const focusPlanet = PLANETS.find((p) => p.key === this.hoverKey) || null;
    const focusOrbit = focusPlanet ? focusPlanet.orbitIdx : -1;
    const focusVesna = Boolean(focusPlanet?.moonOfVesna);

    // 主恒星轨道大圆（悬停行星时高亮其对应公转轨道）
    this.orbitRadii.forEach((r, idx) => {
      const hi = idx === focusOrbit;
      ctx.strokeStyle = hi ? `rgba(${CYAN_RGB}, 0.72)` : `rgba(${LINE_RGB}, ${focusOrbit >= 0 ? 0.15 : 0.26})`;
      ctx.lineWidth = hi ? 1.35 : 0.85;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
    });

    // 缓慢公转的小行星带散点
    const rot = this.reducedMotion ? 0 : this.t;
    for (const ast of this.asteroids) {
      const ang = ast.a + rot * ast.speed;
      const x = sx + ast.r * Math.cos(ang);
      const y = sy + ast.r * Math.sin(ang);
      if (y < 0 || y > H || x < -10 || x > W + 10) continue;
      ctx.fillStyle = `rgba(${LINE_RGB}, ${ast.op.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, ast.size, 0, Math.PI * 2); ctx.fill();
    }

    // VESNA 气态巨行星及其两颗卫星（Chernobog / Belobog）虚线轨道
    const [vx, vy] = VESNA;
    ctx.save();
    ctx.setLineDash([2, 5]);
    for (const p of [PLANETS[2], PLANETS[3]]) {
      const r = Math.hypot(p.x - vx, p.y - vy);
      const hiMoon = this.hoverKey === p.key;
      ctx.strokeStyle = hiMoon
        ? `rgba(${CYAN_RGB}, 0.82)`
        : focusVesna ? `rgba(${CYAN_RGB}, 0.42)` : `rgba(${LINE_RGB}, 0.20)`;
      ctx.lineWidth = hiMoon ? 1.3 : 0.75;
      ctx.beginPath(); ctx.arc(vx, vy, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    if (focusVesna) {
      const vg = ctx.createRadialGradient(vx, vy, 4, vx, vy, 38);
      vg.addColorStop(0, `rgba(${CYAN_RGB}, 0.36)`);
      vg.addColorStop(1, `rgba(${CYAN_RGB}, 0)`);
      ctx.fillStyle = vg;
      ctx.beginPath(); ctx.arc(vx, vy, 38, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = "#0b1a28";
    ctx.strokeStyle = focusVesna ? `rgba(${CYAN_RGB}, 0.88)` : `rgba(${LINE_RGB}, 0.52)`;
    ctx.lineWidth = focusVesna ? 1.2 : 0.85;
    ctx.beginPath(); ctx.arc(vx, vy, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.font = '10px Consolas, "Cascadia Mono", monospace';
    ctx.fillStyle = focusVesna ? `rgba(${CYAN_RGB}, 0.95)` : "rgba(111, 140, 152, 0.9)";
    ctx.fillText(focusVesna ? "VESNA · GAS GIANT" : "VESNA", vx + 22, vy + 4);
    ctx.fillStyle = "rgba(111, 140, 152, 0.9)";
    ctx.fillText("TRIGLAV", sx + 14, 22);

    // 五颗行星的刻度外环（聚焦行星外环点亮、加绘虚线外轨并微速旋转）
    const tickSpin = this.reducedMotion ? 0 : this.t * 0.04;
    for (const p of PLANETS) {
      const hi = this.hoverKey === p.key;
      const r = p.dm / 2 + 9;
      ctx.strokeStyle = hi ? `rgba(${CYAN_RGB}, 0.85)` : `rgba(${LINE_RGB}, ${this.hoverKey ? 0.22 : 0.34})`;
      ctx.lineWidth = hi ? 1.2 : 0.8;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();

      if (hi) {
        ctx.save();
        ctx.strokeStyle = `rgba(${CYAN_RGB}, 0.36)`;
        ctx.lineWidth = 0.75;
        ctx.setLineDash([2, 5]);
        ctx.beginPath(); ctx.arc(p.x, p.y, r + 11, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      const sp = hi ? tickSpin * 4.5 : tickSpin;
      ctx.strokeStyle = hi ? `rgba(${CYAN_RGB}, 0.92)` : `rgba(${LINE_RGB}, 0.48)`;
      for (const deg of [-90, 0, 90, 180]) {
        const a = (deg * Math.PI) / 180 + sp;
        ctx.beginPath();
        ctx.moveTo(p.x + r * Math.cos(a), p.y + r * Math.sin(a));
        ctx.lineTo(p.x + (r + (hi ? 10 : 6)) * Math.cos(a), p.y + (r + (hi ? 10 : 6)) * Math.sin(a));
        ctx.stroke();
      }
    }

    // 神秘空位坐标「？」悬停响应：极冷淡青扫频环与微弱未登记坐标（严格不剧透第九章）
    if (this.hoverKey === "monument") {
      const { x, y, dm } = MONUMENT;
      const pulse = this.reducedMotion ? 0.5 : (Math.sin(this.t * 3.2) * 0.5 + 0.5);
      const r = dm / 2 + 12;
      ctx.save();
      ctx.strokeStyle = `rgba(${CYAN_RGB}, ${(0.28 + pulse * 0.34).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.setLineDash([3, 7]);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(${CYAN_RGB}, ${(0.18 + pulse * 0.22).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, r + 14 + pulse * 6, -0.8 + this.t * 0.5, 0.9 + this.t * 0.5); ctx.stroke();
      ctx.font = '10px Consolas, "Cascadia Mono", monospace';
      ctx.fillStyle = `rgba(${CYAN_RGB}, ${(0.52 + pulse * 0.32).toFixed(3)})`;
      ctx.fillText("UNCHARTED // SIGNAL FAINT", x - 72, y + r + 24);
      ctx.restore();
    }
  }

  setupReveals(instant) {
    if (instant) return;
    const head = this.root.querySelector(".chapter");
    const items = [...this.root.querySelectorAll(".pw, .pt")];

    const h2 = head.querySelector("h2"), lat = head.querySelector(".latin"), sub = head.querySelector("p"), num = head.querySelector(".numeral");
    gsap.set([lat, sub], { opacity: 0, y: 10 });
    gsap.set(h2, { opacity: 0, y: 16 });
    if (num) gsap.set(num, { opacity: 0, y: -12 });

    ScrollTrigger.create({
      trigger: this.orrery, start: "top bottom", end: "bottom top",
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

    for (const el of items) {
      const targetOp = el.classList.contains("ghost") ? 0.34 : 1;
      gsap.set(el, { opacity: 0, y: 16 });
      ScrollTrigger.create({
        trigger: el, start: "top 86%", once: true,
        onEnter: () => gsap.to(el, { opacity: targetOp, y: 0, duration: 0.85, ease: "power3.out" }),
      });
    }
  }

  frame(dt) {
    if (!this.active) return;
    this.t += dt;
    this.draw();
  }
}

// ================================================================ Ⅶ 北天极学院（四系特质星图 + 完整格言/作者档案）
const LEVEL_CN = { vital: "核心特质", special: "特殊特质", common: "常规特质", normal: "常规特质", unknown: "" };
const TIER_FILTERS = [
  { key: "all", label: "全部" },
  { key: "vital", label: "核心" },
  { key: "special", label: "特殊" },
  { key: "common", label: "常规" },
];

export class AcademySection {
  constructor(root, { audio = null, immediate = false, reducedMotion = false } = {}) {
    this.root = root;
    this.audio = audio;
    this.reducedMotion = reducedMotion;
    this.trees = PERKS_DATA.trees || [
      { id: "polaris", cn: "北极星特质树", short: "北极星", en: "POLARIS", motto: '"永远铭记我们为何来到此地。"', summary: "", defaultPerk: "PLSP_perk_specialization", grid: PERKS_DATA.grid },
    ];
    this.perks = PERKS_DATA.perks || {};
    this.activeTreeId = this.trees[0].id;
    this.activeFilter = "all";
    this.pinnedPos = null;
    this.currentPos = null;

    this.switcherEl = root.querySelector(".tree-switcher");
    this.summaryEl = root.querySelector(".tree-summary");
    this.dossierEl = root.querySelector(".tree-dossier");
    this.filtersEl = root.querySelector(".tree-filters");
    this.hostEl = root.querySelector(".ctree");
    this.capEl = root.querySelector(".tree-cap");

    this.buildSwitcher();
    this.buildFilters();
    this.renderTree(this.activeTreeId, { immediate: true });
    this.setupReveals(immediate || reducedMotion);
  }

  buildSwitcher() {
    if (!this.switcherEl) return;
    this.switcherEl.innerHTML = this.trees.map((tr) => {
      const uniq = new Set(tr.grid.flat().filter((id) => id && id !== "empty"));
      return `<button type="button" class="tsw-btn" role="tab" data-tree="${tr.id}" aria-selected="${tr.id === this.activeTreeId}">
        <span class="tsw-head"><b>${tr.cn}</b><span class="latin">${tr.en}</span><em>${uniq.size}</em></span>
      </button>`;
    }).join("");

    for (const btn of this.switcherEl.querySelectorAll(".tsw-btn")) {
      btn.addEventListener("click", () => {
        const tid = btn.dataset.tree;
        if (tid === this.activeTreeId) return;
        this.audio?.playCue("star_tick");
        this.activeTreeId = tid;
        this.activeFilter = "all";
        this.pinnedPos = null;
        this.syncSwitcherUI();
        this.syncFilterUI();
        this.renderTree(tid, { immediate: false });
      });
    }
    this.syncSwitcherUI();
  }

  syncSwitcherUI() {
    if (!this.switcherEl) return;
    for (const b of this.switcherEl.querySelectorAll(".tsw-btn")) {
      const on = b.dataset.tree === this.activeTreeId;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    }
    const tr = this.trees.find((t) => t.id === this.activeTreeId);
    if (this.summaryEl && tr) {
      this.summaryEl.textContent = tr.summary || "";
    }
  }

  buildFilters() {
    if (!this.filtersEl) return;
    this.filtersEl.innerHTML = TIER_FILTERS.map((f) =>
      `<button type="button" class="tf-pill" data-tier="${f.key}" aria-pressed="${f.key === this.activeFilter}">${f.label}</button>`
    ).join("");
    for (const b of this.filtersEl.querySelectorAll(".tf-pill")) {
      b.addEventListener("click", () => {
        this.activeFilter = b.dataset.tier;
        this.audio?.playCue("star_tick");
        this.syncFilterUI();
        this.applyTierFilter();
      });
    }
    this.syncFilterUI();
  }

  syncFilterUI() {
    if (!this.filtersEl) return;
    for (const b of this.filtersEl.querySelectorAll(".tf-pill")) {
      const on = b.dataset.tier === this.activeFilter;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    }
  }

  applyTierFilter() {
    if (!this.nodes) return;
    const f = this.activeFilter;
    const matchSet = new Set();
    for (const n of this.nodes) {
      const ok = f === "all" || n.dataset.lvl === f;
      n.classList.toggle("tier-dim", !ok);
      n.classList.toggle("tier-hit", f !== "all" && ok);
      if (ok) matchSet.add(n.dataset.pos);
    }
    for (const e of this.edges) {
      const ok = f === "all" || (matchSet.has(e.dataset.a) && matchSet.has(e.dataset.b));
      e.classList.toggle("tier-dim", !ok);
    }
  }

  renderDossier(pos) {
    if (!this.dossierEl) return;
    const btn = this.nodes?.find((n) => n.dataset.pos === pos);
    if (!btn) return;
    const p = this.perks[btn.dataset.pid];
    if (!p) return;
    const lvl = (p.level || "common").toLowerCase();
    const lvlTag = LEVEL_CN[lvl] || "";
    const authorHtml = p.author ? `<cite class="td-author">${p.author}</cite>` : "";

    this.dossierEl.innerHTML = `
      <svg class="dossier-arc" viewBox="0 0 28 240" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id="tdArcGlow"><stop offset="0" stop-color="#e8f8fc" stop-opacity=".9"/>
            <stop offset=".4" stop-color="#8fdcef" stop-opacity=".3"/><stop offset="1" stop-color="#8fdcef" stop-opacity="0"/></radialGradient>
        </defs>
        <path d="M22 4 Q2 120 22 236" stroke="#cfeaf3" stroke-opacity=".32" stroke-width=".85" fill="none"/>
        <circle cx="13.5" cy="48" r="8" fill="url(#tdArcGlow)"/>
        <circle cx="13.5" cy="48" r="2.2" fill="#ffffff" fill-opacity=".92"/>
      </svg>
      <div class="td-top">
        <div class="td-ico ${lvl}"><img src="icons/perks/${p.icon}" width="44" height="44" loading="lazy" decoding="async" alt="${p.name}"></div>
        <div class="td-title">
          <div class="td-name-row"><b>${p.name}</b>${lvlTag ? `<span class="td-lvl ${lvl}">${lvlTag}</span>` : ""}</div>
        </div>
      </div>
      <blockquote class="td-quote">${p.desc || "北极星学院副官进修特质。"}</blockquote>
      ${authorHtml}
    `;
  }

  highlightNode(pos, { playSound = false } = {}) {
    if (!pos || !this.nodes) return;
    this.currentPos = pos;
    const targetBtn = this.nodes.find((n) => n.dataset.pos === pos);
    if (!targetBtn) return;

    // 找出 1 跳直连邻居，形成星座分支高亮
    const directNeighbors = new Set([pos]);
    for (const e of this.edges) {
      if (e.dataset.a === pos) directNeighbors.add(e.dataset.b);
      else if (e.dataset.b === pos) directNeighbors.add(e.dataset.a);
    }

    for (const n of this.nodes) {
      n.classList.toggle("active", n.dataset.pos === pos);
      n.classList.toggle("pinned", Boolean(this.pinnedPos) && n.dataset.pos === this.pinnedPos);
      n.classList.toggle("neighbor", n.dataset.pos !== pos && directNeighbors.has(n.dataset.pos));
    }
    for (const e of this.edges) {
      const hit = e.dataset.a === pos || e.dataset.b === pos;
      e.classList.toggle("hi", hit);
    }
    this.renderDossier(pos, { pinned: Boolean(this.pinnedPos) && this.pinnedPos === pos });
    if (playSound) this.audio?.playCue("star_tick");
  }

  renderTree(treeId, { immediate = false } = {}) {
    const host = this.hostEl;
    if (!host) return;
    const tree = this.trees.find((t) => t.id === treeId) || this.trees[0];
    const grid = tree.grid;
    const step = 62, pad = 31, ic = 40;
    const S = pad * 2 + step * 6;
    host.style.width = `${S}px`;
    host.style.height = `${S}px`;

    const svgLines = [];
    const svgRings = [];
    const buttons = [];

    const cellAt = (i, j) => {
      const pid = grid[j]?.[i];
      return pid && pid !== "empty" ? this.perks[pid] : null;
    };

    for (let j = 0; j < grid.length; j++) {
      for (let i = 0; i < grid[j].length; i++) {
        const p = cellAt(i, j);
        const x = pad + i * step, y = pad + j * step;
        for (const [di, dj] of [[1, 0], [0, 1]]) {
          const q = cellAt(i + di, j + dj);
          if (p && q) {
            svgLines.push(`<path class="ct-edge" data-a="${i},${j}" data-b="${i + di},${j + dj}" d="M${x} ${y} L${x + di * step} ${y + dj * step}" stroke="${LINE}" stroke-opacity=".2" stroke-width=".75"/>`);
          }
        }
        if (!p) {
          svgRings.push(`<circle cx="${x}" cy="${y}" r="1.4" fill="${LINE}" fill-opacity=".25"/>`);
          continue;
        }
        const lvl = (p.level || "common").toLowerCase();
        if (lvl === "vital") {
          svgRings.push(`<circle cx="${x}" cy="${y}" r="26" stroke="${LINE}" stroke-opacity=".5" stroke-width=".8" fill="none"/>
            <circle cx="${x}" cy="${y}" r="30" stroke="${LINE}" stroke-opacity=".16" stroke-width=".7" fill="none" stroke-dasharray="1 4"/>`);
        } else if (lvl === "special") {
          svgRings.push(`<circle cx="${x}" cy="${y}" r="24" stroke="${LINE}" stroke-opacity=".24" stroke-width=".7" fill="none" stroke-dasharray="1 4"/>`);
        }
        buttons.push(`<button type="button" class="ct-node ${lvl}" data-pos="${i},${j}" data-i="${i}" data-j="${j}" data-lvl="${lvl}" data-pid="${p.id}" style="left:${x - ic / 2}px;top:${y - ic / 2}px" aria-label="${p.name}">
          <img src="icons/perks/${p.icon}" width="${ic}" height="${ic}" loading="lazy" decoding="async" alt="${p.name}"></button>`);
      }
    }

    host.innerHTML = `<svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" aria-hidden="true">${svgLines.join("")}${svgRings.join("")}</svg>${buttons.join("")}`;
    if (this.capEl) this.capEl.textContent = `${tree.cn}　　${tree.motto}`;

    this.nodes = [...host.querySelectorAll(".ct-node")];
    this.edges = [...host.querySelectorAll(".ct-edge")];

    for (const btn of this.nodes) {
      const pos = btn.dataset.pos;
      btn.addEventListener("mouseenter", () => this.highlightNode(pos));
      btn.addEventListener("focus", () => this.highlightNode(pos));
      btn.addEventListener("click", () => {
        if (this.pinnedPos === pos) {
          this.pinnedPos = null;
          this.highlightNode(pos, { playSound: true });
        } else {
          this.pinnedPos = pos;
          this.highlightNode(pos, { playSound: true });
        }
      });
      btn.addEventListener("keydown", (e) => {
        const dirs = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
        const d = dirs[e.key];
        if (!d) return;
        e.preventDefault();
        let ni = Number(btn.dataset.i) + d[0];
        let nj = Number(btn.dataset.j) + d[1];
        while (ni >= 0 && ni < 7 && nj >= 0 && nj < 7) {
          const next = this.nodes.find((x) => Number(x.dataset.i) === ni && Number(x.dataset.j) === nj);
          if (next) { next.focus(); return; }
          ni += d[0]; nj += d[1];
        }
      });
    }

    host.onmouseleave = () => {
      if (this.pinnedPos) this.highlightNode(this.pinnedPos);
    };

    const initBtn = this.nodes.find((n) => n.dataset.pid === tree.defaultPerk)
      || this.nodes.find((n) => n.classList.contains("vital"))
      || this.nodes[0];
    if (initBtn) this.highlightNode(initBtn.dataset.pos);
    this.applyTierFilter();

    if (!immediate && !this.reducedMotion) {
      gsap.fromTo(this.nodes, { opacity: 0, scale: 0.86 }, {
        opacity: 1, scale: 1, duration: 0.36, stagger: 0.008, ease: "power2.out",
        clearProps: "opacity,transform",
      });
    }
  }

  setupReveals(instant) {
    if (instant) return;
    const head = this.root.querySelector(".chapter");
    const banner = this.root.querySelector(".banner");
    const ac = this.root.querySelector(".ac");

    const h2 = head.querySelector("h2"), lat = head.querySelector(".latin"), sub = head.querySelector("p"), num = head.querySelector(".numeral");
    gsap.set([lat, sub], { opacity: 0, y: 10 });
    gsap.set(h2, { opacity: 0, y: 16 });
    if (num) gsap.set(num, { opacity: 0, y: -12 });
    if (banner) gsap.set(banner, { opacity: 0, y: 18 });
    if (ac) gsap.set(ac, { opacity: 0, y: 20 });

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
    if (banner) ScrollTrigger.create({ trigger: banner, start: "top 85%", once: true, onEnter: () => gsap.to(banner, { opacity: 1, y: 0, duration: 1.0, ease: "power3.out" }) });
    if (ac) ScrollTrigger.create({ trigger: ac, start: "top 82%", once: true, onEnter: () => gsap.to(ac, { opacity: 1, y: 0, duration: 0.9, ease: "power3.out" }) });
  }
}

// ================================================================ Ⅷ 一名普通学员（表情差分实时联动 + 弧排台词互锁）
const ATHEA_MOODS = {
  relaxed: {
    code: "RELAXED // 日常通讯",
    line: '"唔……只要没人认出来，待在贵舰上当个普通副官其实挺舒服的。"',
    arcIdx: 0,
  },
  thinking: {
    code: "THINKING // 战术简报",
    line: '"这个幅能配置……在学院的演习里好像见过类似的结构呢。我记一下。"',
    arcIdx: 1,
  },
  closed: {
    code: "DROWSY // 休整待命",
    line: '"……唔，跃迁还有多久？再让我眯五分钟……就五分钟……"',
    arcIdx: 0,
  },
  sad: {
    code: "QUIET // 战后残片",
    line: '"……击毁之后，能分给咱一些残片当纪念品么……总觉得以后还会用到。"',
    arcIdx: 2,
  },
};

export class StorySection {
  constructor(root, { audio = null, immediate = false, reducedMotion = false } = {}) {
    this.root = root;
    this.audio = audio;
    this.reducedMotion = reducedMotion;
    this.activeMood = "relaxed";
    this.haloEl = root.querySelector(".st-fig .halo");
    this.commsEl = root.querySelector(".face-comms");

    this.buildLines();
    this.setupFaces();
    this.setMood("relaxed", { immediate: true });
    this.setupReveals(immediate || reducedMotion);
  }

  buildLines() {
    const lHost = this.root.querySelector(".lines.arcq");
    if (!lHost) return;
    const lines = [
      ['"...加油...Skia！"', "战斗开始", "relaxed"],
      ['"北天极学院里接受的特训...是时候派上用场辽..."', "抵达前线", "thinking"],
      ['"...击毁之后，能分给咱一些残片当纪念品么..."', "遭遇强敌", "sad"],
    ];
    renderArcQuotes(lHost, lines, { step: 78, R: 700, apex: 360, side: "r", width: 470, cw: 888, interactive: true });
    this.arcBtns = [...lHost.querySelectorAll(".aq-btn")];
    this.arcDots = [...lHost.querySelectorAll(".aq-dot")];
    for (const ab of this.arcBtns) {
      ab.addEventListener("click", () => {
        const mood = ab.dataset.mood || "relaxed";
        this.setMood(mood, { playSound: true, arcOverride: Number(ab.dataset.idx) });
      });
    }
  }

  setupFaces() {
    this.faceBtns = [...this.root.querySelectorAll(".faces button")];
    this.faceBtns.forEach((b) => {
      b.addEventListener("click", () => {
        const mood = b.dataset.mood || "relaxed";
        this.setMood(mood, { playSound: true });
      });
    });
  }

  setMood(mood, { immediate = false, playSound = false, arcOverride = null } = {}) {
    const data = ATHEA_MOODS[mood] || ATHEA_MOODS.relaxed;
    this.activeMood = mood;
    if (playSound) this.audio?.playCue("star_tick");

    for (const b of this.faceBtns || []) {
      const on = b.dataset.mood === mood;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    }

    // 背后星环随情绪产生细微光感与角位移呼应
    if (this.haloEl) {
      this.haloEl.dataset.mood = mood;
    }

    // 同步下方战斗台词弧高亮对应节点
    const hiIdx = arcOverride != null ? arcOverride : data.arcIdx;
    for (const ab of this.arcBtns || []) ab.classList.toggle("active", Number(ab.dataset.idx) === hiIdx);
    for (const ad of this.arcDots || []) ad.classList.toggle("active", Number(ad.dataset.idx) === hiIdx);

    if (!this.commsEl) return;
    const render = () => {
      this.commsEl.innerHTML = `
        <svg class="comms-arc" viewBox="0 0 22 86" preserveAspectRatio="none" aria-hidden="true">
          <path d="M18 3 Q2 43 18 83" stroke="#8fdcef" stroke-opacity=".42" stroke-width=".85" fill="none"/>
          <circle cx="10.8" cy="24" r="2.1" fill="#e8f8fc"/>
        </svg>
        <span class="fc-code">${data.code}</span>
        <p class="fc-line">${data.line}</p>
      `;
    };
    if (immediate || this.reducedMotion) {
      render();
      this.commsEl.style.opacity = "1";
    } else {
      gsap.killTweensOf(this.commsEl);
      gsap.to(this.commsEl, {
        opacity: 0, y: -4, duration: 0.14, ease: "power2.in",
        onComplete: () => {
          render();
          gsap.fromTo(this.commsEl, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.32, ease: "power3.out" });
        },
      });
    }
  }

  setupReveals(instant) {
    if (instant) return;
    const head = this.root.querySelector(".chapter");
    const st = this.root.querySelector(".st");
    const lines = this.root.querySelector(".lines");
    const cast = this.root.querySelector(".cast");

    const h2 = head.querySelector("h2"), lat = head.querySelector(".latin"), sub = head.querySelector("p"), num = head.querySelector(".numeral");
    gsap.set([lat, sub], { opacity: 0, y: 10 });
    gsap.set(h2, { opacity: 0, y: 16 });
    if (num) gsap.set(num, { opacity: 0, y: -12 });
    if (st) gsap.set(st, { opacity: 0, y: 20 });
    if (lines) gsap.set(lines, { opacity: 0, y: 16 });
    if (cast) gsap.set(cast, { opacity: 0, y: 16 });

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
    if (st) ScrollTrigger.create({ trigger: st, start: "top 82%", once: true, onEnter: () => gsap.to(st, { opacity: 1, y: 0, duration: 0.95, ease: "power3.out" }) });
    if (lines) ScrollTrigger.create({ trigger: lines, start: "top 86%", once: true, onEnter: () => gsap.to(lines, { opacity: 1, y: 0, duration: 0.85, ease: "power3.out" }) });
    if (cast) ScrollTrigger.create({ trigger: cast, start: "top 88%", once: true, onEnter: () => gsap.to(cast, { opacity: 1, y: 0, duration: 0.85, ease: "power3.out" }) });
  }
}
