// 北极星之首 · 第一性原理按章动态拆包架构：
//   · 首屏核心包仅含：00 封面浑天仪、程序星海、无穷远星云舞台、环境音频壳与顶栏标尺
//   · 全十章（Ⅰ 来者 / Ⅱ 舰队 / Ⅲ-Ⅴ 教条·军备·特性 / Ⅵ-Ⅷ 星系·学院·故事 / Ⅸ-Ⅹ 天青素·受限区·致谢）
//     全部随滚动临近（提前 1400px）或章节跳转按需动态 import()，彻底消除首屏大包阻塞
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { setupScroll } from "../core/scroll.js";
import { reducedMotion } from "../core/support.js";
import { StarfieldBackdrop } from "./starfield.js";
import { NebulaStage } from "./nebula.js";
import { AmbientAudio } from "./audio.js";
import { ArmillaryCover } from "./armillary.js";

const $ = (s) => document.querySelector(s);

const CHAPTERS = [
  { id: "arrival", num: "I", code: "THE ARRIVAL", name: "来者" },
  { id: "fleet", num: "II", code: "THE FLEET", name: "目击到的舰船们" },
  { id: "doctrine", num: "III", code: "DOCTRINE", name: "后-决战教条" },
  { id: "arsenal", num: "IV", code: "ARSENAL", name: "炮口与发射台" },
  { id: "traits", num: "V", code: "COMBAT TRAITS", name: "浸染至蓝" },
  { id: "system", num: "VI", code: "THE SYSTEM", name: "Triglav" },
  { id: "academy", num: "VII", code: "ACADEMY", name: "北天极学院" },
  { id: "story", num: "VIII", code: "THE STORY", name: "一名普通学员" },
  { id: "celestine", num: "IX", code: "CELESTINE", name: "天青素" },
  { id: "credits", num: "X", code: "CREDITS", name: "致谢" },
];

// 逻辑内聚的按章动态拆包（共享同一 chunk 的章节共用缓存后的 import Promise）
const CHUNK_CACHE = {};
const loadChunk = (key, fn) => (CHUNK_CACHE[key] ??= fn());

function setupChrome({ lenis, immediate = false, onJumpChapter = null }) {
  const rail = $("#chapter-rail");
  const loc = $("#topbar-loc");
  const codeEl = loc?.querySelector(".loc-code");
  const nameEl = loc?.querySelector(".loc-name");

  const items = CHAPTERS.map((ch) => {
    const target = document.getElementById(ch.id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.id = ch.id;
    btn.innerHTML = `<span class="cr-lbl"><em>${ch.num}</em>${ch.name}</span><i class="cr-tick"></i>`;
    btn.addEventListener("click", async () => {
      if (!target) return;
      if (onJumpChapter) await onJumpChapter(ch.id);
      lenis ? lenis.scrollTo(target, { offset: 0 }) : target.scrollIntoView({ behavior: "smooth" });
    });
    rail?.appendChild(btn);
    return { ...ch, target, btn };
  });

  let activeId = null;
  const setActive = (id, { silent = false } = {}) => {
    if (!id || id === activeId) return;
    activeId = id;
    const ch = items.find((x) => x.id === id);
    if (!ch) return;
    for (const it of items) it.btn.setAttribute("aria-current", it.id === id ? "true" : "false");
    if (!loc || !codeEl || !nameEl) return;
    if (silent || immediate || reducedMotion) {
      codeEl.textContent = ch.code;
      nameEl.textContent = ch.name;
      return;
    }
    gsap.killTweensOf([codeEl, nameEl]);
    gsap.to([codeEl, nameEl], {
      opacity: 0, y: -6, duration: 0.14, ease: "power2.in",
      onComplete: () => {
        codeEl.textContent = ch.code;
        nameEl.textContent = ch.name;
        gsap.fromTo([codeEl, nameEl], { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.34, stagger: 0.03, ease: "power3.out" });
      },
    });
  };

  if (!immediate) {
    ScrollTrigger.create({
      trigger: $("#cover"),
      start: "bottom 72%",
      onEnter: () => document.body.classList.add("past-cover"),
      onLeaveBack: () => document.body.classList.remove("past-cover"),
    });
    for (const it of items) {
      if (!it.target) continue;
      ScrollTrigger.create({
        trigger: it.target,
        start: "top 45%",
        end: "bottom 45%",
        onEnter: () => setActive(it.id),
        onEnterBack: () => setActive(it.id),
      });
    }
  }
  setActive("arrival", { silent: true });
  return { setActive };
}

function setupSound(audio) {
  const btn = $("#sound");
  btn?.addEventListener("click", async () => {
    const on = !audio.enabled;
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "声音 · 开" : "声音 · 关";
    if (on) await audio.enable(); else audio.disable();
  });
}

function bindReelStage(sectionObj) {
  const st = ScrollTrigger.create({
    trigger: sectionObj.scrollTarget,
    start: "top top",
    end: "bottom bottom",
    onUpdate: (self) => sectionObj.apply(self.progress),
  });
  const state = { visible: false, st };
  ScrollTrigger.create({
    trigger: sectionObj.scrollTarget,
    start: "top bottom",
    end: "bottom top",
    onToggle: (self) => { state.visible = self.isActive; },
  });
  return state;
}

async function main() {
  const { lenis } = setupScroll({ reducedMotion });
  const params = new URLSearchParams(location.search);
  const sParam = params.get("s");
  const isCapture = params.has("capture");

  const sky = new StarfieldBackdrop($("#sky"), { reducedMotion });
  const nebula = new NebulaStage($("#nebula-stage"), { reducedMotion });
  const audio = new AmbientAudio({
    starsystem: "sounds/PLSP_starsystem_music.ogg",
    celestite: "sounds/PLSC_celestite_interaction.ogg",
  });
  setupSound(audio);

  const cover = new ArmillaryCover($("#cover"), { topbar: $(".topbar"), nebula, reducedMotion });

  // 7 幕无穷远固定星云舞台：深空留白与实录区自动淡出，Triglav 与致谢（星就此复归）均有星云托底
  nebula.setZones([
    { id: "cover", el: $("#cover"), mode: "cover" },
    { id: "arrival", el: $("#arrival"), in0: 0.02, in1: 0.24, out0: 0.72, out1: 0.96, maxOp: 0.54, drift: 34, zoom: 0.055 },
    { id: "fleet", el: $("#fleet .fleet-body"), in0: 0.04, in1: 0.22, out0: 0.64, out1: 0.92, maxOp: 0.48, drift: 38, zoom: 0.05 },
    { id: "traits", el: $("#traits .traits-body"), in0: 0.04, in1: 0.24, out0: 0.70, out1: 0.94, maxOp: 0.42, drift: 34, zoom: 0.05 },
    { id: "system", el: $("#system"), in0: 0.03, in1: 0.20, out0: 0.72, out1: 0.94, maxOp: 0.44, drift: 36, zoom: 0.05 },
    { id: "celestine", el: $("#celestine .cel-public"), in0: 0.04, in1: 0.26, out0: 0.72, out1: 0.94, maxOp: 0.52, drift: 32, zoom: 0.05 },
    { id: "credits", el: $("#credits"), in0: 0.04, in1: 0.24, out0: 1.0, out1: 1.08, maxOp: 0.44, drift: 28, zoom: 0.045 },
  ]);

  const mounted = {};
  const mountPromises = {};
  const reelStates = {};
  let refreshTimer = null;
  const scheduleRefresh = () => {
    if (isCapture) return;
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      ScrollTrigger.refresh();
    }, 40);
  };

  const FACTORIES = {
    arrival: async () => {
      const { ArrivalSection } = await loadChunk("arrival", () => import("./arrival.js"));
      return new ArrivalSection($("#arrival"), { immediate: isCapture, reducedMotion });
    },
    fleet: async () => {
      const { FleetSection } = await loadChunk("fleet", () => import("./fleet.js"));
      const sec = new FleetSection($("#fleet"), { audio, lenis, immediate: isCapture, reducedMotion });
      reelStates.fleet = bindReelStage(sec);
      sec.apply(reelStates.fleet.st.progress);
      return sec;
    },
    doctrine: async () => {
      const { DoctrineSection } = await loadChunk("mid", () => import("./sections_mid.js"));
      return new DoctrineSection($("#doctrine"), { audio, immediate: isCapture, reducedMotion });
    },
    arsenal: async () => {
      const { ArsenalSection } = await loadChunk("mid", () => import("./sections_mid.js"));
      const sec = new ArsenalSection($("#arsenal"), { audio, lenis, immediate: isCapture, reducedMotion });
      reelStates.arsenal = bindReelStage(sec);
      sec.apply(reelStates.arsenal.st.progress);
      return sec;
    },
    traits: async () => {
      const { TraitsSection } = await loadChunk("mid", () => import("./sections_mid.js"));
      const sec = new TraitsSection($("#traits"), { audio, lenis, immediate: isCapture, reducedMotion });
      reelStates.traits = bindReelStage(sec);
      sec.apply(reelStates.traits.st.progress);
      return sec;
    },
    system: async () => {
      const { SystemSection } = await loadChunk("lore", () => import("./sections_lore.js"));
      return new SystemSection($("#system"), { audio, immediate: isCapture, reducedMotion });
    },
    academy: async () => {
      const { AcademySection } = await loadChunk("lore", () => import("./sections_lore.js"));
      return new AcademySection($("#academy"), { audio, immediate: isCapture, reducedMotion });
    },
    story: async () => {
      const { StorySection } = await loadChunk("lore", () => import("./sections_lore.js"));
      return new StorySection($("#story"), { audio, immediate: isCapture, reducedMotion });
    },
    celestine: async () => {
      const { CelestineSection } = await loadChunk("celestine", () => import("./celestine.js"));
      return new CelestineSection($("#celestine"), { sky, nebula, audio, lenis, immediate: isCapture, reducedMotion });
    },
    credits: async () => {
      const { CreditsSection } = await loadChunk("celestine", () => import("./celestine.js"));
      return new CreditsSection($("#credits"), { immediate: isCapture, reducedMotion });
    },
  };

  const mountChapter = (id) => {
    if (!FACTORIES[id]) return Promise.resolve(null);
    if (!mountPromises[id]) {
      mountPromises[id] = FACTORIES[id]().then((inst) => {
        mounted[id] = inst;
        scheduleRefresh();
        return inst;
      });
    }
    return mountPromises[id];
  };

  // 点击章节标尺跨章直达时，先并行挂载沿途章节并刷新高度，确保落点像素精准不偏移
  const mountUpTo = async (id) => {
    const idx = CHAPTERS.findIndex((c) => c.id === id);
    if (idx < 0) return;
    await Promise.all(CHAPTERS.slice(0, idx + 1).map((c) => mountChapter(c.id)));
    ScrollTrigger.refresh();
  };

  const chrome = setupChrome({ lenis, immediate: isCapture, onJumpChapter: mountUpTo });

  // ---------------- 无头截图验证模式 ----------------
  if (sParam === "cover") {
    document.body.classList.add("capture-cover");
    cover.tl.progress(0).pause();
    cover.tl.seek(Number(params.get("t") ?? cover.tl.duration()), false);
    if (params.has("p")) cover.paintScroll(Number(params.get("p")));
    nebula.updateFromScroll(0);
    nebula.frame(0);
    const still = () => { sky.frame(0); cover.frame(0); requestAnimationFrame(still); };
    requestAnimationFrame(still);
    return;
  }

  const REEL_CAPTURES = {
    "fleet-reel": { id: "fleet", hide: "#fleet .fleet-body", resize: (s) => s.resizeSchematic() },
    "arsenal-reel": { id: "arsenal", hide: "#arsenal .arsenal-body" },
    "traits-reel": { id: "traits", hide: "#traits .traits-body" },
  };
  if (isCapture && REEL_CAPTURES[sParam]) {
    const cfg = REEL_CAPTURES[sParam];
    const sec = await mountChapter(cfg.id);
    document.body.classList.add("capture", "past-cover");
    gsap.set($(".topbar"), { opacity: 1, y: 0 });
    chrome.setActive(cfg.id, { silent: true });
    reelStates[cfg.id]?.st?.disable();
    for (const el of document.querySelectorAll("body > main > section")) el.hidden = el.id !== cfg.id;
    const hideEl = $(cfg.hide);
    if (hideEl) hideEl.hidden = true;
    nebula.setStatic(null);
    sec.capture(params);
    sec.apply(Number(params.get("at") ?? 0.5));
    cfg.resize?.(sec);
    const still = () => { sky.frame(0); sec.frame(0); requestAnimationFrame(still); };
    requestAnimationFrame(still);
    return;
  }

  if (sParam === "deck" && isCapture) {
    const celestine = await mountChapter("celestine");
    await celestine.deck.preloadAbyss();
    document.body.classList.add("capture-doc", "capture-deck", "past-cover");
    gsap.set($(".topbar"), { opacity: 1, y: 0 });
    chrome.setActive("celestine", { silent: true });
    for (const el of document.querySelectorAll("body > main > section")) el.hidden = el.id !== "celestine";
    $(".cel-public").hidden = true;
    $(".probe").hidden = true;
    nebula.setStatic(null);
    const stage = Number(params.get("stage") ?? 0);
    celestine.captureDeckStage(stage);
    if (stage <= 1) {
      celestine.fx.mxPx = 940;
      celestine.fx.myPx = 420;
      celestine.fx.trail = [
        { x: 874, y: 454, age: 0.44 },
        { x: 898, y: 440, age: 0.28 },
        { x: 922, y: 428, age: 0.12 },
      ];
      celestine.fx.drawHud();
    }
    setTimeout(() => {
      celestine.deck.t = 2.4;
      celestine.deck.draw(0.016);
      if (stage <= 1) celestine.fx.drawHud();
    }, 300);
    const still = () => {
      sky.frame(0);
      celestine.deck.draw(0);
      requestAnimationFrame(still);
    };
    requestAnimationFrame(still);
    return;
  }

  const DOC_SECTIONS = {
    arrival: { id: "arrival", neb: "arrival", nebOp: 0.54 },
    "fleet-lineup": { id: "fleet", neb: "fleet", nebOp: 0.48, hideReel: true, moveSel: "#fleet .fleet-body" },
    doctrine: { id: "doctrine", neb: null },
    arsenal: { id: "arsenal", neb: null, hideReel: true, moveSel: "#arsenal .arsenal-body" },
    traits: { id: "traits", neb: "traits", nebOp: 0.42, hideReel: true, moveSel: "#traits .traits-body" },
    system: { id: "system", neb: "system", nebOp: 0.44 },
    academy: { id: "academy", neb: null },
    story: { id: "story", neb: null },
    celestine: { id: "celestine", neb: "celestine", nebOp: 0.52 },
    terminal: { id: "celestine", neb: "celestine", nebOp: 0.36 },
    redzone: { id: "celestine", neb: null, dark: 1, unlockRedzone: true },
    credits: { id: "credits", neb: "credits", nebOp: 0.44 },
  };
  if (isCapture && DOC_SECTIONS[sParam]) {
    const cfg = DOC_SECTIONS[sParam];
    const sec = await mountChapter(cfg.id);
    document.body.classList.add("capture-doc", "past-cover");
    gsap.set($(".topbar"), { opacity: 1, y: 0 });
    chrome.setActive(cfg.id, { silent: true });
    for (const el of document.querySelectorAll("body > main > section")) el.hidden = el.id !== cfg.id;
    if (cfg.hideReel) {
      const wrap = document.querySelector(`#${cfg.id} .aperture-wrap`);
      if (wrap) wrap.hidden = true;
    }
    const y = Number(params.get("y") || 0);
    const moveTarget = $(cfg.moveSel || `#${cfg.id}`);
    if (y && moveTarget) moveTarget.style.transform = `translateY(${-y}px)`;

    if (cfg.unlockRedzone) {
      sec.forceUnlockForCapture();
    } else if (sParam === "terminal" && params.get("q")) {
      sec.terminal.instantMode = true;
      for (const q of params.get("q").split(",")) sec.terminal?.runQuery(q);
      sec.fx.singleCut = 0;
      sec.fx.mx = 0.58;
      sec.fx.my = 0.46;
      sec.fx.mxPx = 928;
      sec.fx.myPx = 414;
      if (sec.fx.level >= 2) {
        sec.fx.trail = [
          { x: 856, y: 452, age: 0.48 },
          { x: 882, y: 438, age: 0.32 },
          { x: 906, y: 425, age: 0.16 },
        ];
      }
      if (sec.fx.level === 1 && sec.fx.dispEl) {
        $("main").classList.add("svg-tear-on");
        sec.fx.dispEl.setAttribute("scale", "26");
      } else if (sec.fx.level >= 2 && sec.fx.dispEl) {
        $("main").classList.add("svg-tear-on");
        sec.fx.dispEl.setAttribute("scale", "8");
      }
    }

    if (cfg.dark) {
      sky.setDarkness(1);
      nebula.setStatic(null);
    } else if (cfg.neb) {
      const keepNeb = cfg.id === "system" || cfg.id === "credits" || sParam === "terminal" || y <= 700;
      nebula.setStatic(keepNeb ? cfg.neb : null, { opacity: cfg.nebOp, y: 0, scale: 1.02 });
    } else {
      nebula.setStatic(null);
    }

    if (cfg.id === "arrival") { sec.t = 4.2; sec.resize(); }
    if (cfg.id === "traits") { sec.t = 4.8; sec.resizeSpiral(); }
    if (cfg.id === "system") { sec.t = 2.0; sec.resize(); }
    if (cfg.id === "celestine") { sec.t = 2.4; sec.resize(); }
    if (cfg.id === "credits") { sec.t = 1.5; sec.resize(); }
    const still = () => {
      sky.frame(0);
      if (cfg.id === "arrival") sec.frame(0);
      if (cfg.id === "traits") sec.drawSpiral();
      if (cfg.id === "system") sec.draw();
      if (cfg.id === "celestine") {
        sec.drawTesseract();
        sec.drawFlatline(2.4);
        if (sec.deck?.active) sec.deck.draw();
        if (sec.fx?.level > 0) { sec.fx.t = 1.8; sec.fx.draw(); }
      }
      if (cfg.id === "credits") sec.draw();
      requestAnimationFrame(still);
    };
    requestAnimationFrame(still);
    return;
  }

  // ---------------- 正常启动：首屏立即可交互，其余各章临近 1400px 按需动态拆包 ----------------
  if (reducedMotion) cover.tl.progress(1);
  else cover.tl.play();

  if (typeof IntersectionObserver !== "undefined") {
    for (const ch of CHAPTERS) {
      const el = document.getElementById(ch.id);
      if (!el) continue;
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          mountChapter(ch.id);
        }
      }, { rootMargin: "750px 0px" });
      io.observe(el);
    }
  } else {
    for (const ch of CHAPTERS) mountChapter(ch.id);
  }

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const sy = window.scrollY || 0;
    sky.setScroll(sy);
    nebula.updateFromScroll(sy);
    nebula.frame(dt);

    sky.frame(dt);
    cover.frame(dt);
    mounted.arrival?.frame(dt);
    if (reelStates.fleet?.visible) mounted.fleet?.frame(dt);
    if (reelStates.arsenal?.visible) mounted.arsenal?.frame(dt);
    mounted.traits?.frame(dt);
    mounted.system?.frame(dt);
    mounted.celestine?.frame(dt);
    mounted.credits?.frame(dt);
    audio.tick(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

main();
