// 圣殿骑士团演示页：统一编排主 KV、自然滚读档案（编辑部入场）、视口扩张实录、实时 WebGL 舞台与圣战视差展幅
import "../../../TemplarsShowcase/src/av.css";
import { SoundBank } from "../core/audio.js";
import { setupScroll } from "../core/scroll.js";
import { hasWebGL2, isSmallTouch, loadImage, reducedMotion } from "../core/support.js";
import * as contact from "./sections/contact.js";
import * as crusade from "./sections/crusade.js";
import * as engage from "./sections/engage.js";
import * as lattice from "./sections/lattice.js";
import { paintPageLines } from "./paper.js";
import { setupKV } from "./kv.js";
import { setupEditorialReveals } from "./reveal.js";

const $ = (s) => document.querySelector(s);
const MODULES = {
  contact: [contact, contact.ContactSection],
  engage: [engage, engage.EngageSection],
  lattice: [lattice, lattice.LatticeSection],
  crusade: [crusade, crusade.CrusadeSection],
};

// 全站章节目录：顶栏当前位置读数与右侧章节标尺共用
const CHAPTERS = [
  { id: "overview", num: "00", code: "情报 · 总览", name: "势力概述" },
  { id: "contact", num: "I", code: "T+00:00 · 接触", name: "舰级识别" },
  { id: "engage", num: "II", code: "T+00:41 · 交火", name: "核心特质与军备" },
  { id: "lattice", num: "III", code: "T+02:15 · 包围", name: "晶格护盾矩阵" },
  { id: "crusade", num: "IV", code: "数年之后 · 圣战", name: "战略态势" },
  { id: "end", num: "V", code: "档案终卷", name: "通报完毕" },
];

// 共享图片缓存：contact 与 lattice 共用的背景/粒子/晶格贴图全局只下载一次
const IMAGE_CACHE = new Map();
function loadCachedImage(url) {
  let p = IMAGE_CACHE.get(url);
  if (!p) {
    p = loadImage(url);
    IMAGE_CACHE.set(url, p);
  }
  return p;
}

async function loadImages(map) {
  const keys = Object.keys(map);
  if (!keys.length) return {};
  const imgs = await Promise.all(keys.map((k) => loadCachedImage(map[k])));
  return Object.fromEntries(keys.map((k, i) => [k, imgs[i]]));
}

/** 顶栏状态读数 + 右侧极简章节标尺 */
function setupChrome({ gsap, ScrollTrigger, lenis, immediate = false }) {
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

  const kvEl = $("#kv");
  if (kvEl && !immediate) {
    ScrollTrigger.create({
      trigger: kvEl,
      start: "bottom 72%",
      onEnter: () => document.body.classList.add("past-kv"),
      onLeaveBack: () => document.body.classList.remove("past-kv"),
    });
  }

  for (const it of items) {
    if (!it.target || immediate) continue;
    ScrollTrigger.create({
      trigger: it.target,
      start: "top 45%",
      end: "bottom 45%",
      onEnter: () => setActive(it.id),
      onEnterBack: () => setActive(it.id),
    });
  }

  setActive("overview", { silent: true });
  return { setActive };
}

function revealAllDossiers(opts) {
  for (const el of document.querySelectorAll("#overview, .dossier, #end")) {
    setupEditorialReveals(el, opts);
  }
}

async function main() {
  if (!hasWebGL2() || isSmallTouch()) {
    document.body.classList.add("simple");
    $("#fallback").hidden = false;
    return;
  }

  paintPageLines();
  window.addEventListener("resize", paintPageLines);
  const roots = [...document.querySelectorAll("[data-section]")];
  const sound = new SoundBank(Object.assign({}, ...roots.map((r) => MODULES[r.dataset.section][0].SOUNDS)));
  setupSound(sound);

  const params = new URLSearchParams(location.search);
  const sParam = params.get("s");
  const isCapture = params.has("capture");

  // 立即同步实例化各节 UI（不阻塞等待 WebGL 贴图），让封面 KV 与正文显影在毫秒内启动！
  const sections = roots.map((root) => {
    const [mod, Ctor] = MODULES[root.dataset.section];
    return { root, mod, s: new Ctor(root, null, { sound, reducedMotion }), visible: false, imagesPromise: null };
  });

  const ensureSectionImages = (sec) => {
    if (!sec || !sec.s.attachImages || !Object.keys(sec.mod.IMAGES).length) return Promise.resolve();
    if (!sec.imagesPromise) {
      sec.imagesPromise = loadImages(sec.mod.IMAGES)
        .then((imgs) => { sec.s.attachImages(imgs); })
        .catch((err) => { console.warn("WebGL textures load failed:", sec.root.id, err); });
    }
    return sec.imagesPromise;
  };

  // 截图模式按需同步等待目标节贴图，保证无头截图 100% 稳定
  if (isCapture) {
    await Promise.all(sections.map((sec) => ensureSectionImages(sec)));
  }

  const { gsap, ScrollTrigger, lenis } = setupScroll({ reducedMotion });

  // 1. 静态档案与展幅截图模式：?s=overview|end|contact-dossier|engage-dossier|lattice-dossier|crusade-dossier|crusade&y=...&capture
  const docModes = {
    overview: ["overview", "overview", null],
    end: ["end", "end", null],
    "contact-dossier": ["contact", "contact", ".dossier"],
    "engage-dossier": ["engage", "engage", ".dossier"],
    "lattice-dossier": ["lattice", "lattice", ".dossier"],
    "crusade-dossier": ["crusade", "crusade", ".dossier"],
    crusade: ["crusade", "crusade", ".crusade-expanse"],
  };
  if (isCapture && sParam && docModes[sParam]) {
    const [keepId, chapId, subSel] = docModes[sParam];
    document.body.classList.add("capture-doc", "past-kv");
    const chrome = setupChrome({ gsap, ScrollTrigger, lenis, immediate: true });
    chrome.setActive(chapId, { silent: true });
    revealAllDossiers({ immediate: true });
    for (const el of document.querySelectorAll("body > section")) el.hidden = el.id !== keepId;
    if (subSel) {
      const parent = document.getElementById(keepId);
      for (const child of parent.children) child.hidden = !child.matches(subSel);
      const y = Number(params.get("y") || 0);
      if (y) parent.querySelector(subSel).style.transform = `translateY(${-y}px)`;
    }
    const sec = sections.find((x) => x.root.id === keepId);
    sec?.s.capture?.(params);
    return;
  }

  // 2. 开场 KV：?s=kv&t=2.1 / &p=0.52
  const kv = await setupKV($("#kv"), { gsap, ScrollTrigger, topbar: $(".topbar") });
  if (sParam === "kv") {
    document.body.classList.add("capture-kv");
    revealAllDossiers({ immediate: true });
    kv.tl.progress(0).pause();
    kv.tl.seek(Number(params.get("t") ?? kv.tl.duration()), false);
    if (params.has("p")) {
      const p = Number(params.get("p")), y = ($("#kv").offsetHeight - innerHeight) * p;
      $("#overview").style.transform = `translateY(${-y}px)`;
      kv.paint(p);
    }
    return;
  }
  if (reducedMotion) kv.tl.progress(1); else kv.tl.play();

  // 3. 全站编辑部自然滚读入场
  revealAllDossiers({ immediate: isCapture, reducedMotion, sound });

  // 4. 顶栏状态读数 + 右侧章节标尺
  const chrome = setupChrome({ gsap, ScrollTrigger, lenis, immediate: isCapture });

  // 5. 各视口扩张舞台 ScrollTrigger
  for (const sec of sections) {
    const trigger = sec.s.scrollTarget;
    if (!trigger) continue;
    sec.trigger = trigger;
    sec.st = ScrollTrigger.create({
      trigger, start: "top top", end: "bottom bottom",
      onUpdate: (self) => sec.s.apply(self.progress, self.direction),
    });
    ScrollTrigger.create({
      trigger, start: "top bottom", end: "bottom top",
      onToggle: (self) => { sec.visible = self.isActive; },
    });
  }
  ScrollTrigger.refresh();
  for (const sec of sections) {
    if (!sec.st) continue;
    sec.s.apply(sec.st.progress, 1);
    sec.visible = sec.st.progress > 0 && sec.st.progress < 1 || ScrollTrigger.isInViewport(sec.trigger);
  }

  // 6. 视口扩张舞台截图模式：?s=contact|engage|lattice&at=0.5&capture
  const at = Math.min(1, Number(params.get("at")) || 0);
  const target = sections.find((x) => x.root.dataset.section === sParam && x.st) ?? sections.find((x) => x.st);
  if (isCapture && target) {
    document.body.classList.add("capture", "past-kv");
    chrome.setActive(target.root.dataset.section, { silent: true });
    for (const sec of sections) {
      sec.st?.disable();
      sec.root.hidden = sec !== target;
    }
    const dossier = target.root.querySelector(".dossier");
    if (dossier) dossier.hidden = true;
    target.s.capture?.(params);
    target.s.apply(at, 1);
    for (let i = 0; i < Number(params.get("warm") || 0) * 60; i++) target.s.frame(1 / 60);
    const still = () => { target.s.frame(0); requestAnimationFrame(still); };
    requestAnimationFrame(still);
    return;
  }

  if (at > 0 && sParam && target?.st) {
    const y = target.st.start + (target.st.end - target.st.start) * at;
    lenis ? lenis.scrollTo(y, { immediate: true }) : window.scrollTo(0, y);
  }

  // 舞台右下时间码支持点击直达下一章节
  for (const btn of document.querySelectorAll(".stage-next[data-next]")) {
    btn.addEventListener("click", () => {
      const next = document.getElementById(btn.dataset.next);
      if (!next) return;
      lenis ? lenis.scrollTo(next, { offset: 0 }) : next.scrollIntoView({ behavior: "smooth" });
    });
  }

  // 纸面档案条目直达下方视口扩张实录 / 实时模拟舞台（落点位于扩张后的稳定驻留区）
  const jumpToStage = (sectionName, onSelect) => {
    const sec = sections.find((x) => x.root.dataset.section === sectionName);
    if (!sec?.st) return;
    ensureSectionImages(sec);
    sec.s.reel?.arm();
    onSelect(sec.s);
    const y = sec.st.start + (sec.st.end - sec.st.start) * 0.32;
    lenis ? lenis.scrollTo(y, { duration: 1.05 }) : window.scrollTo({ top: y, behavior: "smooth" });
  };
  for (const btn of document.querySelectorAll("[data-jump-ship]")) {
    btn.addEventListener("click", () => jumpToStage("contact", (s) => s.select(btn.dataset.jumpShip)));
  }
  for (const btn of document.querySelectorAll("[data-jump-arm]")) {
    btn.addEventListener("click", () => jumpToStage("engage", (s) => s.select(btn.dataset.jumpArm)));
  }
  for (const btn of document.querySelectorAll("[data-jump-phase]")) {
    btn.addEventListener("click", () => jumpToStage("lattice", (s) => s.selectById(btn.dataset.jumpPhase)));
  }

  // 非阻塞按需加载 WebGL 舞台贴图：临近视窗（提前 ~1.5 屏）立刻加载；封面动画结束后再静默预热晶格舞台
  if (!isCapture) {
    if (typeof IntersectionObserver !== "undefined") {
      for (const sec of sections) {
        if (!sec.s.attachImages || !Object.keys(sec.mod.IMAGES).length) continue;
        const targetEl = sec.s.scrollTarget || sec.root;
        const io = new IntersectionObserver((entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io.disconnect();
            ensureSectionImages(sec);
          }
        }, { rootMargin: "1200px 0px" });
        io.observe(targetEl);
      }
    } else {
      for (const sec of sections) ensureSectionImages(sec);
    }
    // 首屏 KV 播完后空闲静默预热实时晶格（lattice），确保用户滑到第 III 章时 WebGL 已就绪
    window.setTimeout(() => {
      const lat = sections.find((x) => x.root.dataset.section === "lattice");
      ensureSectionImages(lat);
    }, 2600);
  }

  let last = performance.now();
  const loop = (now) => {
    const dt = (now - last) / 1000;
    last = now;
    for (const sec of sections) if (sec.visible && sec.s.open > 0.002) sec.s.frame(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function setupSound(sound) {
  const btn = $("#sound");
  btn.addEventListener("click", async () => {
    const on = !sound.enabled;
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "声音 · 开" : "声音 · 关";
    if (on) await sound.enable(); else sound.disable();
  });
}

main().catch((e) => {
  console.error(e);
  document.body.classList.add("simple");
  $("#fallback").hidden = false;
});
