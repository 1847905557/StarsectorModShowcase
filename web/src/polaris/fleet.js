// Ⅱ 目击到的舰船们（The Fleet）：
//   · 上半部分：5 道同心行星地平线弧 + 30 艘真实比例舰船与战机。
//     默认圈选 4 艘点名舰（凌日 / 真空星 / 光行差 / 新月），悬停或点击任意一艘舰船时，
//     该行的作图圆、刻度、引线与下方注记沿地平线弧平滑滑向目标并切换显示 Mod 原文介绍。
//   · 下半部分：视口扩张式实录舞台（fleet_01 / fleet_02 / fleet_03）。
//     放入 web/public/polaris/video/fleet_01.webm|mp4 后自动无缝播实录；未录齐前以纯冰蓝星界线艺实时推演机动。
import gsap from "gsap";
import { canvasMono } from "../core/fonts.js";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { whenVisible } from "../core/chapters.js";
import { clamp01, window01 } from "../core/timeline.js";
import { Reel } from "../core/reel.js";
import FLEET from "./data/fleet.json";
import { arcRadius } from "./line-art.js";

const W = 1080;
const SCALE = 0.5;
const LINE_RGB = "207, 234, 243";
const CYAN_RGB = "143, 220, 239";
const NUM = ["I", "II", "III"];
const REPLAY_SVG = `<svg class="re-ico" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2.2 6a3.8 3.8 0 1 1 1.1 2.7M2.2 3.1V6h2.9" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="square"/></svg>`;

const REELS = [
  {
    id: "fleet_01",
    tab: "天极之下",
    code: "战线推进 · 集团作战",
    title: "天极之下",
    en: "UNDER THE POLE",
    line: "相较于单打独斗，天青工艺舰船更适合以完整战线推进——射程优势、幅能网络与护盾分担在编队成型时彼此叠加。",
  },
  {
    id: "fleet_02",
    tab: "凌日",
    code: "凌日-级战列舰 · 战术系统",
    title: "惯性投射闪现",
    en: "INERTIAL PROJECTION",
    line: "凌日-级战列舰是纯粹的战争机器，它稳定、高效、完美。短距惯性投射使其得以在厚重战线上瞬间重塑射界。",
  },
  {
    id: "fleet_03",
    tab: "新月",
    code: "新月-级护卫舰 · 战术系统",
    title: "朔望传送门",
    en: "SYZYGY PORTAL",
    line: "新月-级的牵制力甚至足以让主力舰不得不重视。远端展开朔望传送门，直接自门内向敌舰侧翼倾泻火力。",
  },
];

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function makeReticle() {
  const g = svgEl("g", { class: "row-reticle" });
  const cInner = svgEl("circle", { stroke: "#cfeaf3", "stroke-opacity": "0.48", "stroke-width": "0.85", fill: "none" });
  const cOuter = svgEl("circle", { stroke: "#8fdcef", "stroke-opacity": "0.22", "stroke-width": "0.7", fill: "none", "stroke-dasharray": "1.5 5" });
  const ticks = [-60, 30, 120, 210].map(() => svgEl("path", { stroke: "#cfeaf3", "stroke-opacity": "0.55", "stroke-width": "0.75" }));
  const leader = svgEl("path", { stroke: "#cfeaf3", "stroke-opacity": "0.40", "stroke-width": "0.75", fill: "none" });
  const dot = svgEl("circle", { r: "1.8", fill: "#8fdcef", "fill-opacity": "0.85" });
  g.append(cInner, cOuter, ...ticks, leader, dot);
  return { g, cInner, cOuter, ticks, leader, dot };
}

function placeReticle({ cInner, cOuter, ticks }, x, y, r, gap) {
  for (const [circle, radius] of [[cInner, r], [cOuter, r + gap]]) {
    circle.setAttribute("cx", x);
    circle.setAttribute("cy", y);
    circle.setAttribute("r", radius);
  }
  [-60, 30, 120, 210].forEach((angle, i) => {
    const a = angle * Math.PI / 180;
    const dx = Math.cos(a), dy = Math.sin(a);
    ticks[i].setAttribute("d", `M${x + r * dx} ${y + r * dy} L${x + (r + gap / 2) * dx} ${y + (r + gap / 2) * dy}`);
  });
}

function arcPath(cx, cy, r, a0, a1) {
  const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

const SHIP_REEL_MAP = {
  PLSP_transit: { id: "fleet_02", label: "观看惯性投射实录" },
  PLSP_crescent: { id: "fleet_03", label: "观看朔望传送门实录" },
  PLSP_flocculus: { id: "fleet_01", label: "观看战线推进实录" },
  PLSP_gravastar: { id: "fleet_01", label: "观看战线推进实录" },
};

export class FleetSection {
  constructor(root, { audio = null, lenis = null, immediate = false, reducedMotion = false } = {}) {
    this.root = root;
    this.audio = audio;
    this.lenis = lenis;
    this.$ = (s) => root.querySelector(s);
    this.reducedMotion = reducedMotion;
    this.immediate = immediate;

    this.lineupEl = this.$(".lineup");
    this.lineupFrame = this.$(".lineup-frame");
    this.scrollTarget = this.$(".aperture-wrap");
    this.stage = this.$(".aperture-stage");
    this.schemCanvas = this.$("canvas.schematic");
    this.schemCtx = this.schemCanvas.getContext("2d");
    this.reelBar = this.$("[data-ui=reel-bar]");
    this.modeTag = this.$("[data-ui=reel-mode]");

    this.reel = new Reel(this.$(".aperture-frame video"));
    this.reels = this.reel.order.map((id) => REELS.find((r) => r.id === id));
    this.focusReel = null;
    this.shownReel = null;
    this.t = 0;
    this.exp = 0;
    this.ui = 0;
    this.instant = immediate;
    this.rows = [];
    this.lineupRefreshFrame = 0;

    this.buildLineup();
    const resizeLineArt = new ResizeObserver(() => {
      if (this.groupedLineup) this.drawCompactLineup(this.rows);
    });
    resizeLineArt.observe(this.lineupFrame);
    for (const row of this.rows) resizeLineArt.observe(row.ships);
    this.buildReelUI();
    if (immediate) this.resizeSchematic();
    else whenVisible(this.stage, () => this.resizeSchematic());
    window.addEventListener("resize", () => {
      if (this.sw) this.resizeSchematic();
    });
    this.selectReel(this.reels[0].id, { immediate: true });
    this.setupLineupReveals(immediate || reducedMotion);
  }

  get open() { return 1; }

  get groupedLineup() {
    return this.lineupFrame.getBoundingClientRect().width < W;
  }

  refreshLineupLayout() {
    cancelAnimationFrame(this.lineupRefreshFrame);
    this.lineupRefreshFrame = requestAnimationFrame(() => {
      ScrollTrigger.refresh();
      this.lenis?.resize();
    });
  }

  /** 按真实像素比例构建 5 道同心行星地平线弧，并给每行挂上可平滑移动的作图圆 + 引线 + 注记 */
  buildLineup() {
    const cx = W / 2, R0 = 4200, capH = 30, gapRow = 48, noteH = 112;
    const groups = document.createDocumentFragment();
    let y = 32;
    const svg = svgEl("svg", { class: "ln-arcs", width: W, height: 100, viewBox: `0 0 ${W} 100`, "aria-hidden": "true" });

    FLEET.forEach((cls, k) => {
      const sz = cls.ships.map((s) => [Math.round(s.w * SCALE), Math.round(s.h * SCALE)]);
      const tall = Math.max(...sz.map(([, h]) => h));
      const yBase = y + tall;
      const R = R0 + 400 * k;
      const cy = yBase + R;
      const sumW = sz.reduce((acc, [w]) => acc + w, 0);
      const gap = cls.ships.length > 1 ? Math.min(54, (840 - sumW) / (cls.ships.length - 1)) : 0;
      let x = cx + 24 - (sumW + gap * (cls.ships.length - 1)) / 2;
      const aHalf = Math.asin(500 / R);

      // 地平线弧
      const horizon = svgEl("path", {
        class: "horizon-arc", pathLength: 1,
        d: arcPath(cx, cy, R, -Math.PI / 2 - aHalf, -Math.PI / 2 + aHalf),
        stroke: "#cfeaf3", "stroke-opacity": "0.30", "stroke-width": "0.8", fill: "none",
      });
      svg.appendChild(horizon);

      // 每行专属动态作图圆组（圆 + 外虚环 + 4 刻度 + 折引线 + 节点点）
      const reticle = makeReticle();
      svg.appendChild(reticle.g);

      // 左侧竖排舰级名
      const ax = cx - 500;
      const ay = cy - Math.sqrt(R * R - 500 * 500);
      const group = document.createElement("div");
      group.className = "ln-row";
      group.setAttribute("role", "group");
      group.setAttribute("aria-labelledby", `fleet-class-${k}`);
      groups.appendChild(group);
      const art = svgEl("svg", { class: "ln-compact-art", "aria-hidden": "true" });
      const arcs = svgEl("path", { class: "ln-compact-horizons", fill: "none" });
      const compactReticle = makeReticle();
      art.append(arcs, compactReticle.g);
      group.appendChild(art);

      const clsLbl = document.createElement("div");
      clsLbl.id = `fleet-class-${k}`;
      clsLbl.className = "ln-cls";
      clsLbl.style.left = `${(ax - 7).toFixed(0)}px`;
      clsLbl.style.top = `${(ay - 74).toFixed(0)}px`;
      clsLbl.innerHTML = `<b>${cls.cn}</b>`;
      group.appendChild(clsLbl);

      const ships = document.createElement("div");
      ships.className = "ln-ships";
      group.appendChild(ships);

      const ny = yBase + capH + 26;
      const noteEl = document.createElement("div");
      noteEl.className = "ln-note";
      noteEl.style.top = `${(ny - 8).toFixed(0)}px`;
      noteEl.id = `fleet-note-${k}`;
      group.appendChild(noteEl);

      const items = [];
      let defaultIdx = -1;
      cls.ships.forEach((ship, idx) => {
        const [w, hh] = sz[idx];
        const sx = x + w / 2;
        const sag = R - Math.sqrt(R * R - (sx - cx) ** 2);
        const by = yBase + sag;
        const mcy = by - hh / 2;
        const rad = Math.max(w, hh) * 0.56 + 5;
        if (ship.pick) defaultIdx = idx;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `ln-ship${ship.pick ? " is-pick" : ""}`;
        btn.style.left = `${sx.toFixed(1)}px`;
        btn.style.top = `${(by - hh).toFixed(1)}px`;
        btn.style.width = `${w}px`;
        btn.dataset.id = ship.id;
        btn.setAttribute("aria-controls", noteEl.id);
        btn.innerHTML = `<span class="ln-icon"><img src="ships/${ship.id}.webp" width="${w}" height="${hh}" loading="lazy" decoding="async" alt="${ship.zh}"></span>
          <span class="ln-cap">${ship.pick ? `<i>${ship.pick.no}</i>` : ""}${ship.zh}</span>`;
        ships.appendChild(btn);
        items.push({ ship, btn, icon: btn.querySelector(".ln-icon"), sx, mcy, rad, w, hh });
        x += w + gap;
      });

      const row = {
        k, cls, group, horizon, clsLbl, noteEl, items, ships, art, arcs, compactReticle,
        reticle: { ...reticle, x: 0, y: 0, r: 20, op: 0 },
        ny, activeIdx: -1, hasDefault: defaultIdx >= 0,
      };
      this.rows.push(row);

      items.forEach((item, idx) => {
        const preview = () => {
          if (!this.groupedLineup) this.focusShip(row, idx);
        };
        item.btn.addEventListener("mouseenter", preview);
        item.btn.addEventListener("focus", preview);
        item.btn.addEventListener("click", () => {
          this.audio?.playCue("star_tick");
          this.focusShip(row, idx);
        });
      });

      // 默认选中每行的点名舰（战机行默认选第一架摄动但更轻柔，悬停即清晰聚焦）
      if (defaultIdx >= 0) this.focusShip(row, defaultIdx, { immediate: true });
      else this.focusShip(row, 0, { immediate: true, subtle: true });

      y = yBase + capH + noteH + gapRow;
    });

    const totalH = Math.round(y - 12);
    svg.setAttribute("height", String(totalH));
    svg.setAttribute("viewBox", `0 0 ${W} ${totalH}`);
    this.lineupEl.style.height = `${totalH}px`;
    this.lineupEl.append(svg, groups);
  }

  drawCompactLineup(rows) {
    // 各行先量完，再修改绝对定位的线层。
    const geometry = rows.map((row) => this.measureCompactLineup(row));
    for (const { row, width, height, horizon, leader, endX, endY, x, y, r } of geometry) {
      const { art, arcs, compactReticle } = row;
      art.setAttribute("viewBox", `0 0 ${width} ${height}`);
      arcs.setAttribute("d", horizon);
      placeReticle(compactReticle, x, y, r, 5);
      compactReticle.leader.setAttribute("d", leader);
      compactReticle.dot.setAttribute("cx", endX);
      compactReticle.dot.setAttribute("cy", endY);
    }
  }

  measureCompactLineup(row) {
    const { art, items, ships, noteEl, activeIdx } = row;
    const box = art.getBoundingClientRect();
    const width = box.width, height = box.height;
    const bands = new Map();
    const centers = items.map(({ icon }) => {
      const rect = icon.getBoundingClientRect();
      const x = rect.left + rect.width / 2 - box.left;
      const y = rect.top + rect.height / 2 - box.top;
      const baseline = Math.round(rect.bottom - box.top + 3);
      const band = bands.get(baseline) ?? { left: x, right: x };
      band.right = x;
      bands.set(baseline, band);
      return { x, y, r: Math.min(rect.width, rect.height) * 0.41, baseline };
    });
    const horizon = Array.from(bands, ([y, { left, right }]) => {
      const x0 = Math.max(6, left - 36), x1 = Math.min(width - 6, right + 36);
      const r = arcRadius(x1 - x0, 8);
      return `M${x0} ${y} A${r} ${r} 0 0 1 ${x1} ${y}`;
    }).join(" ");

    const { x, y, r, baseline } = centers[activeIdx];
    const left = x <= width / 2;
    const side = left ? 7 : width - 7;
    const exit = x + (left ? -r * 0.72 : r * 0.72);
    const joinY = baseline + 13;
    const turnY = ships.getBoundingClientRect().bottom - box.top + 6;
    const note = noteEl.getBoundingClientRect();
    const endX = left ? note.left - box.left + 3 : note.right - box.left - 3;
    const endY = note.top - box.top + 4;
    const leader = `M${exit} ${y + r * 0.72} C${exit} ${joinY - 5} ${side} ${joinY - 15} ${side} ${joinY} V${turnY} Q${side} ${endY} ${endX} ${endY}`;
    return { row, width, height, horizon, leader, endX, endY, x, y, r };
  }

  /** 将该行的作图圆、四向刻度与引线平滑滑到目标舰船，并优雅切换下方注记 */
  focusShip(row, idx, { immediate = false, subtle = false } = {}) {
    if (row.activeIdx === idx && !immediate) return;
    row.activeIdx = idx;
    const item = row.items[idx];
    const { ship, sx, mcy, rad } = item;
    row.items.forEach((it, i) => {
      it.btn.classList.toggle("active", i === idx && !subtle);
      it.btn.setAttribute("aria-pressed", String(i === idx));
    });

    // 注记贴近目标舰船左右摆放（右半侧舰船注记向左展开，避免超出 1080 版心）
    const noteW = 420;
    const goLeft = sx + 32 + noteW > W - 24;
    const noteLeft = goLeft ? Math.max(24, sx - 32 - noteW) : Math.min(W - noteW - 24, sx + 32);

    const ret = row.reticle;
    const drawReticle = () => {
      const { x, y, r } = ret;
      placeReticle(ret, x, y, r, 12);
      const ly0 = y + r + 12;
      const ly1 = row.ny + 6;
      const ex = x + (goLeft ? -24 : 24);
      ret.leader.setAttribute("d", `M${x.toFixed(1)} ${ly0.toFixed(1)} V${ly1.toFixed(1)} H${ex.toFixed(1)}`);
      ret.dot.setAttribute("cx", x.toFixed(1));
      ret.dot.setAttribute("cy", ly0.toFixed(1));
      ret.g.style.opacity = String(ret.op.toFixed(3));
    };

    const targetOp = subtle ? 0.45 : 1;
    if (immediate || this.reducedMotion) {
      ret.x = sx; ret.y = mcy; ret.r = rad; ret.op = targetOp;
      drawReticle();
    } else {
      gsap.killTweensOf(ret);
      gsap.to(ret, { x: sx, y: mcy, r: rad, op: targetOp, duration: 0.46, ease: "power3.out", onUpdate: drawReticle });
    }

    // 更新下方无框注记（有对应战例实录的舰船附带发丝线跳转链接）
    const badge = ship.pick ? `<i>${ship.pick.no}</i>` : "";
    const subCls = ship.pick ? ship.pick.cls : ship.desig;
    const sysTag = ship.sys ? `<span class="nt-sys">${ship.sys}</span>` : "";
    const reelRef = SHIP_REEL_MAP[ship.id];
    const jumpHtml = reelRef ? `<button type="button" class="reel-jump nt-jump" data-clip="${reelRef.id}">› ${reelRef.label}</button>` : "";
    const renderNote = () => {
      row.noteEl.classList.toggle("align-r", goLeft);
      row.noteEl.style.left = `${noteLeft.toFixed(0)}px`;
      row.noteEl.innerHTML = `<div class="nt-head">${badge}<b>${ship.zh}</b><span class="latin">${ship.en} / ${subCls}</span>${sysTag}</div>
        <p>${ship.desc}</p>${jumpHtml}`;
      const jb = row.noteEl.querySelector(".nt-jump");
      if (jb) jb.addEventListener("click", () => this.jumpToReel(jb.dataset.clip));
    };

    const grouped = !immediate && this.groupedLineup;
    if (immediate || this.reducedMotion || grouped) {
      if (!immediate) gsap.killTweensOf(row.noteEl);
      renderNote();
      row.noteEl.style.opacity = subtle ? "0.62" : "1";
      if (grouped) {
        this.drawCompactLineup([row]);
        this.refreshLineupLayout();
      }
    } else {
      gsap.killTweensOf(row.noteEl);
      gsap.to(row.noteEl, {
        opacity: 0, y: -4, duration: 0.12, ease: "power2.in",
        onComplete: () => {
          renderNote();
          gsap.fromTo(row.noteEl, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.34, ease: "power3.out" });
        },
      });
    }
  }

  setupLineupReveals(instant) {
    const head = this.root.querySelector(".chapter");
    const lead = this.root.querySelector(".aperture-lead");
    if (instant) return;

    const h2 = head.querySelector("h2"), lat = head.querySelector(".latin"), sub = head.querySelector("p"), num = head.querySelector(".numeral");
    gsap.set([lat, sub], { opacity: 0, y: 10 });
    gsap.set(h2, { opacity: 0, y: 16 });
    if (num) gsap.set(num, { opacity: 0, y: -12 });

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

    const reveals = new Map(this.rows.map((row) => [row.items[0].btn, row]));
    for (const row of this.rows) {
      row.group.classList.add("ln-pending");
      row.horizon.style.strokeDasharray = "1";
      row.horizon.style.strokeDashoffset = "1";
      row.reticle.g.style.opacity = "0";
    }
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting, boundingClientRect } of entries) {
        // 目录直达后，已经从上方越过的行也直接完成入场。
        if (!isIntersecting && boundingClientRect.bottom > 0) continue;
        observer.unobserve(target);
        const row = reveals.get(target);
        reveals.delete(target);
        const imgs = row.items.map(({ btn }) => btn.querySelector("img"));
        const caps = row.items.map(({ btn }) => btn.querySelector(".ln-cap"));
        row.group.classList.remove("ln-pending");
        if (!isIntersecting) {
          row.horizon.style.strokeDashoffset = "0";
          row.reticle.g.style.opacity = row.hasDefault ? "1" : "0.45";
          continue;
        }
        gsap.set(imgs, { opacity: 0, scale: 0.94, filter: "brightness(0.32)" });
        gsap.set(caps, { opacity: 0, y: 4 });
        gsap.set([row.clsLbl, row.noteEl], { opacity: 0 });
        const tl = gsap.timeline();
        tl.to(row.horizon, { strokeDashoffset: 0, duration: 1.05, ease: "power3.out" }, 0)
          .to(row.clsLbl, { opacity: 1, duration: 0.6, ease: "power2.out" }, 0.1)
          .to(imgs, { opacity: 1, scale: 1, filter: "brightness(1)", duration: 0.75, stagger: 0.055, ease: "power2.out" }, 0.14)
          .to(caps, { opacity: 1, y: 0, duration: 0.5, stagger: 0.045, ease: "power2.out" }, 0.26)
          .to(row.reticle.g, { opacity: row.hasDefault ? 1 : 0.45, duration: 0.6, ease: "power2.out" }, 0.34)
          .to(row.noteEl, { opacity: row.hasDefault ? 1 : 0.62, duration: 0.6, ease: "power2.out" }, 0.38);
      }
    }, { rootMargin: `0px 0px -${innerHeight * 0.12}px` });
    for (const target of reveals.keys()) observer.observe(target);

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

  // ---------------- 下半部分：视口扩张式实录舞台（兼容实机视频与线艺推演） ----------------
  buildReelUI() {
    const idxBox = this.$(".fleet-index");
    const beatsBox = this.$(".beats");
    this.reels.forEach((r, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.id = r.id;
      b.innerHTML = `<i class="idx-badge"><span class="num">${NUM[i]}</span>${REPLAY_SVG}</i><b>${r.tab}</b>`;
      b.addEventListener("click", () => {
        this.audio?.playCue("star_tick");
        if (r.id === this.focusReel) { if (!this.reel.replay()) this.t = 0; }
        else this.selectReel(r.id);
      });
      idxBox.appendChild(b);

      const el = document.createElement("article");
      el.className = "beat";
      el.dataset.beat = r.id;
      el.innerHTML = `<div class="code b-line">${r.code}</div>
        <div class="b-line b-head"><h3>${r.title}</h3><span class="la">${r.en}</span></div>
        <p class="b-line">${r.line}</p>`;
      beatsBox.appendChild(el);
    });
    this.beatEls = [...beatsBox.querySelectorAll(".beat")];
  }

  selectReel(id, { immediate = false } = {}) {
    if (id === this.focusReel) return;
    const prevEl = this.beatEls.find((el) => el.dataset.beat === this.focusReel);
    const nextEl = this.beatEls.find((el) => el.dataset.beat === id);
    this.focusReel = id;
    this.shownReel = id;
    this.t = 0;

    for (const b of this.$(".fleet-index").children) {
      const on = b.dataset.id === id;
      b.setAttribute("aria-pressed", String(on));
      b.title = on ? "重播" : "";
    }

    // 尝试加载实录视频；若尚未录制，自动保持纯冰蓝星界线艺推演画布
    if (this.reel.ok[id] === false) this.setVideoMode(false);
    this.reel.show(id).then((good) => {
      if (this.shownReel === id) this.setVideoMode(good);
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

  setVideoMode(on) {
    this.stage.classList.toggle("reel-on", on);
    if (this.modeTag) this.modeTag.textContent = on ? "战例实录 · 舰队机动" : "星界线艺推演 · 实录待接入";
  }

  /** 从舰船地平线图鉴平滑跳转至下方机动实录舞台并切换对应战例 */
  jumpToReel(id) {
    if (!this.scrollTarget) return;
    this.audio?.playCue("star_tick");
    this.reel.arm();
    this.selectReel(id);
    const rect = this.scrollTarget.getBoundingClientRect();
    const targetY = rect.top + window.scrollY + Math.round((rect.height - innerHeight) * 0.5);
    if (this.lenis) this.lenis.scrollTo(targetY, { duration: 1.05 });
    else window.scrollTo({ top: targetY, behavior: this.reducedMotion ? "instant" : "smooth" });
  }

  apply(p) {
    const pIn = clamp01(p / 0.22);
    const eIn = 1 - Math.pow(1 - pIn, 3);
    const pOut = clamp01((p - 0.84) / 0.16);
    const eOut = pOut * pOut * (3 - 2 * pOut);
    const exp = eIn * (1 - eOut * 0.55);
    const ui = window01(p, 0.13, 0.88, 0.09);
    this.exp = exp;
    this.ui = ui;

    this.stage.style.setProperty("--exp", exp.toFixed(4));
    this.stage.style.setProperty("--ui", ui.toFixed(4));
    this.stage.style.setProperty("--inset-top", `${((1 - exp) * 11.0).toFixed(3)}vh`);
    this.stage.style.setProperty("--inset-bot", `${((1 - exp) * 7.5).toFixed(3)}vh`);
    this.stage.style.setProperty("--inset-x", `${((1 - exp) * 6.5).toFixed(3)}vw`);
    this.stage.style.setProperty("--exit", eOut.toFixed(4));
    this.stage.classList.toggle("armed", ui > 0.55);
  }

  capture(params) {
    this.instant = true;
    const clip = params?.get("clip");
    if (clip && this.reel.order.includes(clip)) this.selectReel(clip, { immediate: true });
    this.setVideoMode(false);
    this.t = Number(params?.get("t") || 2.2);
  }

  resizeSchematic() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.sdpr = dpr;
    this.sw = this.schemCanvas.clientWidth || window.innerWidth;
    this.sh = this.schemCanvas.clientHeight || window.innerHeight;
    this.schemCanvas.width = Math.round(this.sw * dpr);
    this.schemCanvas.height = Math.round(this.sh * dpr);
    if (this.focusReel && !this.stage.classList.contains("reel-on")) this.drawSchematic();
  }

  frame(dt) {
    this.t += dt;
    if (this.stage.classList.contains("reel-on")) {
      this.reel.tick();
      if (this.reelBar) {
        const d = this.reel.el.duration || 0;
        this.reelBar.style.transform = `scaleX(${(d > 0 ? clamp01(this.reel.el.currentTime / d) : 0).toFixed(4)})`;
      }
      return;
    }
    this.drawSchematic();
    if (this.reelBar) {
      const cyc = (this.t % 7) / 7;
      this.reelBar.style.transform = `scaleX(${cyc.toFixed(4)})`;
    }
  }

  /** 实录尚未放入时的纯星界线艺实时机动推演（1px 冰蓝几何，与全页风格严丝合缝） */
  drawSchematic() {
    const ctx = this.schemCtx, w = this.sw, h = this.sh;
    if (!w || !h) return;
    ctx.setTransform(this.sdpr, 0, 0, this.sdpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 右侧展示区中心
    const cx = w * 0.65, cy = h * 0.50;
    const sc = Math.min(w, h) / 900;
    const t = this.t;

    // 淡极坐标背景网格 + 方位十字与外圈 15° 精密刻度
    ctx.strokeStyle = `rgba(${LINE_RGB}, 0.085)`;
    ctx.lineWidth = 0.7;
    for (const r of [110, 210, 320]) {
      ctx.beginPath(); ctx.arc(cx, cy, r * sc, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = `rgba(${LINE_RGB}, 0.055)`;
    ctx.beginPath();
    ctx.moveTo(cx - 360 * sc, cy); ctx.lineTo(cx + 360 * sc, cy);
    ctx.moveTo(cx, cy - 350 * sc); ctx.lineTo(cx, cy + 350 * sc);
    ctx.stroke();
    for (let deg = 0; deg < 360; deg += 15) {
      const a = deg * Math.PI / 180;
      const major = deg % 90 === 0;
      const r0 = (major ? 310 : 316) * sc, r1 = 324 * sc;
      ctx.strokeStyle = `rgba(${LINE_RGB}, ${major ? 0.24 : 0.11})`;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }

    ctx.font = `10px ${canvasMono}`;

    if (this.focusReel === "fleet_01") {
      // 天极之下：7 艘新月形战线同步推进，射线齐射汇向目标点
      const cyc = (t % 7) / 7;
      const shift = Math.sin(cyc * Math.PI) * 34 * sc;
      const aimX = cx + 195 * sc, aimY = cy - 68 * sc;

      // 战线大弧 + 虚线推进参考弧
      ctx.strokeStyle = `rgba(${LINE_RGB}, 0.34)`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(cx - 260 * sc + shift, cy + 36 * sc, 260 * sc, -0.78, 0.56);
      ctx.stroke();

      ctx.save();
      ctx.strokeStyle = `rgba(${LINE_RGB}, 0.14)`;
      ctx.setLineDash([2, 6]);
      ctx.beginPath();
      ctx.arc(cx - 260 * sc + shift, cy + 36 * sc, 290 * sc, -0.72, 0.5);
      ctx.stroke();
      ctx.restore();

      const nodes = [];
      for (let i = -3; i <= 3; i++) {
        const a = -0.1 + i * 0.21;
        const nx = cx - 260 * sc + shift + Math.cos(a) * 260 * sc;
        const ny = cy + 36 * sc + Math.sin(a) * 260 * sc;
        nodes.push([nx, ny, a]);
      }
      // 友舰幅能网同步连线
      ctx.strokeStyle = `rgba(${CYAN_RGB}, 0.34)`;
      ctx.lineWidth = 0.85;
      for (let i = 0; i < nodes.length - 1; i++) {
        ctx.beginPath(); ctx.moveTo(nodes[i][0], nodes[i][1]); ctx.lineTo(nodes[i + 1][0], nodes[i + 1][1]); ctx.stroke();
      }
      // 汇聚光束
      const pulse = 0.32 + 0.55 * Math.pow(Math.max(0, Math.sin(cyc * Math.PI * 2)), 2);
      for (const [nx, ny] of nodes) {
        ctx.strokeStyle = `rgba(${CYAN_RGB}, ${(pulse * 0.68).toFixed(3)})`;
        ctx.lineWidth = 0.95;
        ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(aimX, aimY); ctx.stroke();
        ctx.strokeStyle = `rgba(${LINE_RGB}, 0.58)`;
        ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.arc(nx, ny, 7 * sc, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(nx, ny, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      // 目标交汇双环与坐标注记
      ctx.strokeStyle = `rgba(${CYAN_RGB}, ${(0.34 + pulse * 0.52).toFixed(3)})`;
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.arc(aimX, aimY, (18 + pulse * 26) * sc, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(${LINE_RGB}, 0.35)`;
      ctx.beginPath(); ctx.arc(aimX, aimY, 8 * sc, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgba(143, 220, 239, 0.72)";
      ctx.fillText("LINK ×7  //  CONVERGENCE", cx - 90 * sc, cy - 260 * sc);
    } else if (this.focusReel === "fleet_02") {
      // 凌日 · 惯性投射闪现：虚影矢量线 → 瞬时跃迁 → 扩散波纹
      const cyc = (t % 7) / 7;
      const x0 = cx - 150 * sc, y0 = cy + 82 * sc;
      const x1 = cx + 125 * sc, y1 = cy - 75 * sc;
      const blink = clamp01((cyc - 0.25) / 0.16);
      const ease = blink * blink * (3 - 2 * blink);
      const px = x0 + (x1 - x0) * ease, py = y0 + (y1 - y0) * ease;

      // 投射矢量虚线与射界扇区
      ctx.save();
      ctx.strokeStyle = `rgba(${LINE_RGB}, 0.36)`;
      ctx.setLineDash([3, 6]);
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.restore();

      // 起点残影双环
      ctx.strokeStyle = `rgba(${LINE_RGB}, ${(0.48 * (1 - ease * 0.55)).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.arc(x0, y0, 34 * sc, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x0, y0, 48 * sc, -0.8, 1.4); ctx.stroke();

      // 跃迁残影列（始终留出淡淡惯性轨迹）
      for (let i = 1; i <= 5; i++) {
        const k = Math.max(0, ease - i * 0.11);
        if (k <= 0.01) continue;
        const op = (0.44 - i * 0.07) * (1 - clamp01((cyc - 0.65) / 0.35));
        ctx.strokeStyle = `rgba(${CYAN_RGB}, ${Math.max(0.08, op).toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.beginPath(); ctx.arc(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 24 * sc, 0, Math.PI * 2); ctx.stroke();
      }
      // 终点闪现冲击环
      const after = clamp01((cyc - 0.38) / 0.48);
      if (after > 0) {
        ctx.strokeStyle = `rgba(${CYAN_RGB}, ${(0.78 * (1 - after)).toFixed(3)})`;
        ctx.lineWidth = 1.15;
        ctx.beginPath(); ctx.arc(x1, y1, (26 + after * 115) * sc, 0, Math.PI * 2); ctx.stroke();
      }
      // 当前舰位星芒双环
      ctx.strokeStyle = `rgba(${CYAN_RGB}, 0.9)`;
      ctx.lineWidth = 1.15;
      ctx.beginPath(); ctx.arc(px, py, 26 * sc, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(${LINE_RGB}, 0.38)`;
      ctx.lineWidth = 0.75;
      ctx.beginPath(); ctx.arc(px, py, 40 * sc, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(px, py, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(143, 220, 239, 0.72)";
      ctx.fillText("TRANSIT  //  Δv VECTOR PROJECTION", x0 - 10 * sc, y0 + 68 * sc);
    } else {
      // 新月 · 朔望传送门：双共轭相位环 + 测地连线 + 相位脉冲穿梭
      const cyc = (t % 7) / 7;
      const ax = cx - 148 * sc, ay = cy + 72 * sc;
      const bx = cx + 148 * sc, by = cy - 72 * sc;

      for (const [px, py, rot, lbl] of [[ax, ay, t * 0.6, "NODE α"], [bx, by, -t * 0.6, "NODE ω"]]) {
        ctx.strokeStyle = `rgba(${CYAN_RGB}, 0.62)`;
        ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.arc(px, py, 46 * sc, rot, rot + Math.PI * 1.65); ctx.stroke();
        ctx.strokeStyle = `rgba(${LINE_RGB}, 0.28)`;
        ctx.lineWidth = 0.75;
        ctx.beginPath(); ctx.arc(px, py, 64 * sc, -rot, -rot + Math.PI * 1.4); ctx.stroke();
        ctx.fillStyle = "rgba(143, 220, 239, 0.65)";
        ctx.fillText(lbl, px - 18 * sc, py + 82 * sc);
      }
      ctx.strokeStyle = `rgba(${CYAN_RGB}, 0.42)`;
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();

      const s = (Math.sin(cyc * Math.PI * 2 - Math.PI / 2) + 1) / 2;
      const mx = ax + (bx - ax) * s, my = ay + (by - ay) * s;
      const g = ctx.createRadialGradient(mx, my, 0, mx, my, 20);
      g.addColorStop(0, "rgba(255,255,255,0.95)");
      g.addColorStop(0.4, `rgba(${CYAN_RGB}, 0.48)`);
      g.addColorStop(1, `rgba(${CYAN_RGB}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(mx, my, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(143, 220, 239, 0.72)";
      ctx.fillText("SYZYGY  //  Φ = 180°", cx - 58 * sc, cy - 255 * sc);
    }
  }
}
