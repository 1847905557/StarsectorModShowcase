// 圣殿骑士团演示页 · 第一性原理按章动态拆包架构：
//   · 首屏核心包仅含：主 KV、纸面排版线条、档案编辑部显影与顶栏标尺（零章节逻辑、零 Reel、零 Three.js）
//   · 四大交互章节（contact / engage / lattice / crusade）随滚动临近（提前 1400px）或跳转点击按需动态 import()
//   · 实录视频与 WebGL 贴图各自二次按需挂载，确保首屏毫秒级起播、跨网零堵塞
import "../../../TemplarsShowcase/src/av.css";
import { SoundBank } from "../core/audio.js";
import { setupScroll } from "../core/scroll.js";
import { hasWebGL2, isSmallTouch, loadImage, reducedMotion } from "../core/support.js";
import { paintPageLines } from "./paper.js";
import { setupKV } from "./kv.js";
import { setupEditorialReveals } from "./reveal.js";

const $ = (s) => document.querySelector(s);

// 按章动态拆包表：首屏不静态引入任何一章代码或数据
const SECTION_LOADERS = {
  contact: () => import("./sections/contact.js").then((m) => [m, m.ContactSection]),
  engage: () => import("./sections/engage.js").then((m) => [m, m.EngageSection]),
  lattice: () => import("./sections/lattice.js").then((m) => [m, m.LatticeSection]),
  crusade: () => import("./sections/crusade.js").then((m) => [m, m.CrusadeSection]),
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
  const keys = Object.keys(map || {});
  if (!keys.length) return {};
  const imgs = await Promise.all(keys.map((k) => loadCachedImage(map[k])));
  return Object.fromEntries(keys.map((k, i) => [k, imgs[i]]));
}

/** 顶栏状态读数 + 右侧极简章节标尺 */
function setupChrome({ gsap, ScrollTrigger, lenis, immediate = false, onJumpChapter = null }) {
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
      onJumpChapter?.(ch.id);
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
  const sound = new SoundBank();
  setupSound(sound);

  const params = new URLSearchParams(location.search);
  const sParam = params.get("s");
  const isCapture = params.has("capture");
  const { gsap, ScrollTrigger, lenis } = setupScroll({ reducedMotion });

  const roots = [...document.querySelectorAll("[data-section]")];
  const slots = roots.map((root) => ({
    name: root.dataset.section,
    root,
    mod: null,
    s: null,
    st: null,
    trigger: null,
    visible: false,
    mountPromise: null,
    imagesPromise: null,
  }));
  const slotByName = new Map(slots.map((slot) => [slot.name, slot]));

  const ensureImages = (slot) => {
    if (!slot?.s?.attachImages || !slot.mod || !Object.keys(slot.mod.IMAGES || {}).length) {
      return Promise.resolve();
    }
    if (!slot.imagesPromise) {
      slot.imagesPromise = loadImages(slot.mod.IMAGES)
        .then((imgs) => slot.s.attachImages(imgs))
        .catch((err) => { console.warn("WebGL textures load failed:", slot.name, err); });
    }
    return slot.imagesPromise;
  };

  const mountSection = (slot, { bindST = true, loadTextures = true } = {}) => {
    if (!slot) return Promise.resolve(null);
    if (!slot.mountPromise) {
      const loader = SECTION_LOADERS[slot.name];
      if (!loader) return Promise.resolve(null);
      slot.mountPromise = loader().then(([mod, Ctor]) => {
        slot.mod = mod;
        sound.register(mod.SOUNDS);
        slot.s = new Ctor(slot.root, null, { sound, reducedMotion });

        if (bindST && slot.s.scrollTarget) {
          const trigger = slot.s.scrollTarget;
          slot.trigger = trigger;
          slot.st = ScrollTrigger.create({
            trigger, start: "top top", end: "bottom bottom",
            onUpdate: (self) => slot.s.apply(self.progress, self.direction),
          });
          ScrollTrigger.create({
            trigger, start: "top bottom", end: "bottom top",
            onToggle: (self) => { slot.visible = self.isActive; },
          });
          ScrollTrigger.refresh();
          slot.s.apply(slot.st.progress, 1);
          slot.visible = (slot.st.progress > 0 && slot.st.progress < 1) || ScrollTrigger.isInViewport(trigger);
        }
        return slot;
      });
    }
    if (loadTextures) {
      return slot.mountPromise.then((s) => {
        if (s) ensureImages(s);
        return s;
      });
    }
    return slot.mountPromise;
  };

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
    const targetSlot = slotByName.get(keepId);
    if (targetSlot) {
      await mountSection(targetSlot, { bindST: false, loadTextures: false });
      await ensureImages(targetSlot);
      targetSlot.s?.capture?.(params);
    }
    return;
  }

  // 2. 开场 KV（零外部依赖，首屏毫秒级点亮）：?s=kv&t=2.1 / &p=0.52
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
  const chrome = setupChrome({
    gsap, ScrollTrigger, lenis, immediate: isCapture,
    onJumpChapter: (id) => {
      const slot = slotByName.get(id);
      if (slot) mountSection(slot);
    },
  });

  // 5. 视口扩张舞台截图模式：?s=contact|engage|lattice&at=0.5&capture
  const at = Math.min(1, Number(params.get("at")) || 0);
  if (isCapture) {
    const targetSlot = slotByName.get(sParam) ?? slots[0];
    await mountSection(targetSlot, { bindST: true, loadTextures: false });
    await ensureImages(targetSlot);
    document.body.classList.add("capture", "past-kv");
    chrome.setActive(targetSlot.name, { silent: true });
    for (const slot of slots) {
      slot.st?.disable();
      slot.root.hidden = slot !== targetSlot;
    }
    const dossier = targetSlot.root.querySelector(".dossier");
    if (dossier) dossier.hidden = true;
    targetSlot.s.capture?.(params);
    targetSlot.s.apply(at, 1);
    for (let i = 0; i < Number(params.get("warm") || 0) * 60; i++) targetSlot.s.frame(1 / 60);
    const still = () => { targetSlot.s.frame(0); requestAnimationFrame(still); };
    requestAnimationFrame(still);
    return;
  }

  // 6. 直达参数模式（?s=lattice&at=0.4）：只加载目标章并滚动到位
  if (at > 0 && sParam && slotByName.has(sParam)) {
    const targetSlot = slotByName.get(sParam);
    await mountSection(targetSlot);
    if (targetSlot.st) {
      const y = targetSlot.st.start + (targetSlot.st.end - targetSlot.st.start) * at;
      lenis ? lenis.scrollTo(y, { immediate: true }) : window.scrollTo(0, y);
    }
  }

  // 7. 按章临近视窗自动动态拆包挂载（提前 1400px，用户滑到前即已就绪）
  if (typeof IntersectionObserver !== "undefined") {
    for (const slot of slots) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          mountSection(slot);
        }
      }, { rootMargin: "1400px 0px" });
      io.observe(slot.root);
    }
  } else {
    for (const slot of slots) mountSection(slot);
  }

  // 舞台右下时间码支持点击直达下一章节
  for (const btn of document.querySelectorAll(".stage-next[data-next]")) {
    btn.addEventListener("click", () => {
      const nextId = btn.dataset.next;
      const next = document.getElementById(nextId);
      if (!next) return;
      const slot = slotByName.get(nextId);
      if (slot) mountSection(slot);
      lenis ? lenis.scrollTo(next, { offset: 0 }) : next.scrollIntoView({ behavior: "smooth" });
    });
  }

  // 纸面档案条目直达下方视口扩张实录 / 实时模拟舞台（若该章尚未挂载则先异步挂载再精准落位）
  const jumpToStage = async (sectionName, onSelect) => {
    const slot = slotByName.get(sectionName);
    if (!slot) return;
    await mountSection(slot);
    if (!slot.st) return;
    onSelect(slot.s);
    slot.s.reel?.arm();
    const y = slot.st.start + (slot.st.end - slot.st.start) * 0.32;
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

  let last = performance.now();
  const loop = (now) => {
    const dt = (now - last) / 1000;
    last = now;
    for (const slot of slots) {
      if (slot.s && slot.visible && slot.s.open > 0.002) slot.s.frame(dt);
    }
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
