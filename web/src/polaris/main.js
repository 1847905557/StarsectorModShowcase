// 北极星之首 · 完整星界线艺演示页（00 封面 + Ⅰ—Ⅹ 全十章 + 3 组实录视窗 + 无穷远固定星云舞台 + 受限区暗场音轨接管）
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { setupScroll } from "../core/scroll.js";
import { reducedMotion } from "../core/support.js";
import { StarfieldBackdrop } from "./starfield.js";
import { NebulaStage } from "./nebula.js";
import { AmbientAudio } from "./audio.js";
import { ArmillaryCover } from "./armillary.js";
import { ArrivalSection } from "./arrival.js";
import { FleetSection } from "./fleet.js";
import { DoctrineSection, ArsenalSection, TraitsSection } from "./sections_mid.js";
import { SystemSection, AcademySection, StorySection } from "./sections_lore.js";
import { CelestineSection, CreditsSection } from "./celestine.js";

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

function setupChrome({ lenis, immediate = false }) {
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
    btn.addEventListener("click", () => {
      if (!target) return;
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

function main() {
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
  const arrival = new ArrivalSection($("#arrival"), { immediate: isCapture, reducedMotion });
  const fleet = new FleetSection($("#fleet"), { audio, lenis, immediate: isCapture, reducedMotion });
  const doctrine = new DoctrineSection($("#doctrine"), { audio, immediate: isCapture, reducedMotion });
  const arsenal = new ArsenalSection($("#arsenal"), { audio, lenis, immediate: isCapture, reducedMotion });
  const traits = new TraitsSection($("#traits"), { audio, lenis, immediate: isCapture, reducedMotion });
  const system = new SystemSection($("#system"), { audio, immediate: isCapture, reducedMotion });
  const academy = new AcademySection($("#academy"), { audio, immediate: isCapture, reducedMotion });
  const story = new StorySection($("#story"), { audio, immediate: isCapture, reducedMotion });
  const celestine = new CelestineSection($("#celestine"), { sky, nebula, audio, lenis, immediate: isCapture, reducedMotion });
  const credits = new CreditsSection($("#credits"), { immediate: isCapture, reducedMotion });
  const chrome = setupChrome({ lenis, immediate: isCapture });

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

  const fleetReel = bindReelStage(fleet);
  const arsenalReel = bindReelStage(arsenal);
  const traitsReel = bindReelStage(traits);
  ScrollTrigger.refresh();
  fleet.apply(fleetReel.st.progress);
  arsenal.apply(arsenalReel.st.progress);
  traits.apply(traitsReel.st.progress);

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
    "fleet-reel": { id: "fleet", sec: fleet, st: fleetReel.st, hide: "#fleet .fleet-body", resize: () => fleet.resizeSchematic() },
    "arsenal-reel": { id: "arsenal", sec: arsenal, st: arsenalReel.st, hide: "#arsenal .arsenal-body" },
    "traits-reel": { id: "traits", sec: traits, st: traitsReel.st, hide: "#traits .traits-body" },
  };
  if (isCapture && REEL_CAPTURES[sParam]) {
    const cfg = REEL_CAPTURES[sParam];
    document.body.classList.add("capture", "past-cover");
    gsap.set($(".topbar"), { opacity: 1, y: 0 });
    chrome.setActive(cfg.id, { silent: true });
    cfg.st.disable();
    for (const el of document.querySelectorAll("body > main > section")) el.hidden = el.id !== cfg.id;
    const hideEl = $(cfg.hide);
    if (hideEl) hideEl.hidden = true;
    nebula.setStatic(null);
    cfg.sec.capture(params);
    cfg.sec.apply(Number(params.get("at") ?? 0.5));
    cfg.resize?.();
    const still = () => { sky.frame(0); cfg.sec.frame(0); requestAnimationFrame(still); };
    requestAnimationFrame(still);
    return;
  }

  if (sParam === "deck" && isCapture) {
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
    // 等待北极星徽记图片 onload 后重绘一次，确保阶段 B 血红徽记 100% 进帧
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
      celestine.forceUnlockForCapture();
    } else if (sParam === "terminal" && params.get("q")) {
      celestine.terminal.instantMode = true;
      for (const q of params.get("q").split(",")) celestine.terminal?.runQuery(q);
      celestine.fx.singleCut = 0;
      celestine.fx.mx = 0.58;
      celestine.fx.my = 0.46;
      celestine.fx.mxPx = 928;
      celestine.fx.myPx = 414;
      if (celestine.fx.level >= 2) {
        celestine.fx.trail = [
          { x: 856, y: 452, age: 0.48 },
          { x: 882, y: 438, age: 0.32 },
          { x: 906, y: 425, age: 0.16 },
        ];
      }
      if (celestine.fx.level === 1 && celestine.fx.dispEl) {
        $("main").classList.add("svg-tear-on");
        celestine.fx.dispEl.setAttribute("scale", "26");
      } else if (celestine.fx.level >= 2 && celestine.fx.dispEl) {
        $("main").classList.add("svg-tear-on");
        celestine.fx.dispEl.setAttribute("scale", "8");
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

    // 冻结所有活画布到极具表现力的静帧
    arrival.t = 4.2; arrival.resize();
    traits.t = 4.8; traits.resizeSpiral();
    system.t = 2.0; system.resize();
    celestine.t = 2.4; celestine.resize();
    credits.t = 1.5; credits.resize();
    const still = () => {
      sky.frame(0);
      if (cfg.id === "arrival") arrival.frame(0);
      if (cfg.id === "traits") traits.drawSpiral();
      if (cfg.id === "system") system.draw();
      if (cfg.id === "celestine") {
        celestine.drawTesseract();
        celestine.drawFlatline(2.4);
        if (celestine.deck?.active) celestine.deck.draw();
        if (celestine.fx?.level > 0) { celestine.fx.t = 1.8; celestine.fx.draw(); }
      }
      if (cfg.id === "credits") credits.draw();
      requestAnimationFrame(still);
    };
    requestAnimationFrame(still);
    return;
  }

  // 正常启动
  if (reducedMotion) cover.tl.progress(1);
  else cover.tl.play();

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
    arrival.frame(dt);
    if (fleetReel.visible) fleet.frame(dt);
    if (arsenalReel.visible) arsenal.frame(dt);
    traits.frame(dt);
    system.frame(dt);
    celestine.frame(dt);
    credits.frame(dt);
    audio.tick(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

main();
