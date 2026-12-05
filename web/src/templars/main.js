// 圣殿骑士团演示页 · 第一性原理按章动态拆包架构：
//   · 首屏核心包仅含：主 KV、纸面排版线条、档案编辑部显影与顶栏标尺（零章节逻辑、零 Reel、零 Three.js）
//   · 四大交互章节（contact / engage / lattice / crusade）随滚动临近（提前 1400px）或跳转点击按需动态 import()
//   · 实录视频与 WebGL 贴图各自二次按需挂载，确保首屏毫秒级起播、跨网零堵塞
import "../../../posters/templars/src/av.css";
import { SoundBank } from "../core/audio.js";
import { setupScroll } from "../core/scroll.js";
import { bindChapterStage, createChapterLoader, setupChapterMenu, setupChapterRail } from "../core/chapters.js";
import { setReelCatalog, startMediaPrefetch, trackReelForeground } from "../core/reel-prefetch.js";
import reelCatalog from "virtual:showcase-reels/templars";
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
  { id: "crusade", affectsLayout: true, num: "IV", code: "数年之后 · 圣战", name: "战略态势" },
  { id: "end", num: "V", code: "档案终卷", name: "通报完毕" },
];

// 共享图片缓存：供 lattice WebGL 舞台按需加载贴图，避免重复下载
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

function revealAllDossiers(opts) {
  for (const el of document.querySelectorAll("#overview, .dossier, #end")) {
    setupEditorialReveals(el, opts);
  }
}

async function main() {
  setReelCatalog(reelCatalog);
  const params = new URLSearchParams(location.search);
  const sParam = params.get("s");
  const isCapture = params.has("capture");
  if (!hasWebGL2() || isSmallTouch()) {
    document.body.classList.add("simple");
    $("#fallback").hidden = false;
    setupChapterMenu([
      CHAPTERS[0],
      { id: "fallback", num: "I", name: "舰船与武器" },
      CHAPTERS.at(-1),
    ], (id) => document.getElementById(id).scrollIntoView());
    if (!isCapture) {
      startMediaPrefetch();
    }
    return;
  }

  paintPageLines();
  window.addEventListener("resize", paintPageLines);
  const sound = new SoundBank();
  setupSound(sound);

  const { gsap, ScrollTrigger, lenis } = setupScroll({ reducedMotion });

  const roots = [...document.querySelectorAll("[data-section]")];
  const slots = roots.map((root) => ({
    name: root.dataset.section,
    root,
    mod: null,
    s: null,
    st: null,
    visible: false,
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

  const chapters = createChapterLoader(CHAPTERS, {
    hasModule: (id) => Object.hasOwn(SECTION_LOADERS, id),
    async mountChapter(id, { bindST = true, loadTextures = true } = {}) {
      const slot = slotByName.get(id);
      const [mod, Ctor] = await trackReelForeground(SECTION_LOADERS[id]());
      slot.mod = mod;
      sound.register(mod.SOUNDS);
      slot.s = new Ctor(slot.root, null, { sound, reducedMotion });
      if (bindST && slot.s.scrollTarget) {
        bindChapterStage(ScrollTrigger, slot.s, slot);
      }
      if (loadTextures) {
        ensureImages(slot);
      }
      return slot;
    },
    ScrollTrigger,
    lenis,
    rootMargin: "1400px 0px",
  });
  const railOptions = {
    chapters: CHAPTERS,
    initial: "overview",
    cover: $("#kv"),
    coverClass: "past-kv",
    gsap,
    ScrollTrigger,
    reducedMotion,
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
    const chrome = setupChapterRail({ ...railOptions, immediate: true });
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
      await chapters.mount(targetSlot.name, { bindST: false, loadTextures: false });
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
  const scrollToChapter = (el) => {
    if (lenis) {
      return lenis.scrollTo(el, { offset: 0 });
    } else {
      return el.scrollIntoView({ behavior: "instant" });
    }
  };
  const jumpToChapter = (id, scroll = scrollToChapter) => chapters.jump(id, {
    scroll,
    status: chrome.setStatus,
  });
  const chrome = setupChapterRail({
    ...railOptions,
    immediate: isCapture,
    onJumpChapter: jumpToChapter,
  });

  // 5. 视口扩张舞台截图模式：?s=contact|engage|lattice&at=0.5&capture
  const at = Math.min(1, Number(params.get("at")) || 0);
  if (isCapture) {
    const targetSlot = slotByName.get(sParam) ?? slots[0];
    await chapters.mount(targetSlot.name, { loadTextures: false });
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
    targetSlot.s.reel?.setActive(true);
    targetSlot.s.apply(at, 1);
    for (let i = 0; i < Number(params.get("warm") || 0) * 60; i++) targetSlot.s.frame(1 / 60);
    const still = () => { targetSlot.s.frame(0); requestAnimationFrame(still); };
    requestAnimationFrame(still);
    return;
  }

  // 6. 直达参数模式（?s=lattice&at=0.4）
  if (at > 0 && slotByName.has(sParam)) {
    await jumpToChapter(sParam, (_, slot) => {
      if (!slot.st) return;
      const y = slot.st.start + (slot.st.end - slot.st.start) * at;
      if (lenis) {
        lenis.scrollTo(y, { immediate: true });
      } else {
        window.scrollTo(0, y);
      }
    });
  }

  startMediaPrefetch();
  chapters.observe();

  // 舞台右下时间码支持点击直达下一章节
  for (const btn of document.querySelectorAll(".stage-next[data-next]")) {
    btn.addEventListener("click", () => jumpToChapter(btn.dataset.next));
  }

  // 纸面档案条目直达实录 / 实时模拟舞台。
  const jumpToStage = (name, onSelect) => jumpToChapter(name, (_, slot) => {
    onSelect(slot.s);
    slot.s.reel?.arm();
    const y = slot.st.start + (slot.st.end - slot.st.start) * 0.32;
    if (lenis) {
      lenis.scrollTo(y, { duration: 1.05 });
    } else {
      window.scrollTo({ top: y, behavior: "instant" });
    }
  });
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
