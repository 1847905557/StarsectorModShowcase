// 圣殿骑士团演示页：按 .scene[data-section] 装配各节，每节一个 ScrollTrigger，共用一个循环与一套音效
// 纸上的条目样式直接用静态页的样式表（单一来源）；页面自己的 style.css 在其后加载
import "../../../TemplarsShowcase/src/av.css";
import { SoundBank } from "../core/audio.js";
import { setupScroll } from "../core/scroll.js";
import { hasWebGL2, isSmallTouch, loadImage, reducedMotion } from "../core/support.js";
import * as contact from "./sections/contact.js";
import * as engage from "./sections/engage.js";
import * as lattice from "./sections/lattice.js";
import { paintPageLines } from "./paper.js";

const $ = (s) => document.querySelector(s);
// 素材与页面同目录（public/templars/ 在构建后与 templars/index.html 合并）
const MODULES = { contact: [contact, contact.ContactSection], lattice: [lattice, lattice.LatticeSection], engage: [engage, engage.EngageSection] };

async function loadImages(map) {
  const keys = Object.keys(map);
  const imgs = await Promise.all(keys.map((k) => loadImage(map[k])));
  return Object.fromEntries(keys.map((k, i) => [k, imgs[i]]));
}

async function main() {
  if (!hasWebGL2() || isSmallTouch()) {
    document.body.classList.add("simple");
    $("#fallback").hidden = false;
    return;
  }

  paintPageLines();
  window.addEventListener("resize", paintPageLines);
  const roots = [...document.querySelectorAll(".scene[data-section]")];
  const sound = new SoundBank(Object.assign({}, ...roots.map((r) => MODULES[r.dataset.section][0].SOUNDS)));
  setupSound(sound);

  const sections = [];
  for (const root of roots) {
    const [mod, Ctor] = MODULES[root.dataset.section];
    const images = await loadImages(mod.IMAGES);
    sections.push({ root, s: new Ctor(root, images, { sound, reducedMotion }), visible: false });
  }

  const { ScrollTrigger, lenis } = setupScroll({ reducedMotion });
  for (const sec of sections) {
    sec.st = ScrollTrigger.create({
      trigger: sec.root, start: "top top", end: "bottom bottom",
      onUpdate: (self) => sec.s.apply(self.progress, self.direction),
    });
    // 只在视口附近时渲染
    ScrollTrigger.create({ trigger: sec.root, start: "top bottom", end: "bottom top", onToggle: (self) => { sec.visible = self.isActive; } });
  }
  ScrollTrigger.refresh();
  for (const sec of sections) {
    sec.s.apply(sec.st.progress, 1);
    sec.visible = sec.st.progress > 0 && sec.st.progress < 1 || ScrollTrigger.isInViewport(sec.root);
  }

  // 调试与分享：?s=lattice&at=0.4 跳到某节 40% 处；加 &capture 时不滚动、只显示这一节并把舞台固定在视口（供无头截图检查）
  const params = new URLSearchParams(location.search);
  const at = Math.min(1, Number(params.get("at")) || 0);
  const target = sections.find((x) => x.root.dataset.section === params.get("s")) ?? sections[sections.length - 1];
  if (params.has("capture")) {
    document.body.classList.add("capture");
    for (const sec of sections) {
      sec.st.disable();
      sec.root.hidden = sec !== target;
    }
    target.s.capture?.(params);
    target.s.apply(at, 1);
    // &warm=3：先同步模拟 3 秒；之后定格，截图时间点不受无头浏览器的虚拟时间影响
    for (let i = 0; i < Number(params.get("warm") || 0) * 60; i++) target.s.frame(1 / 60);
    const still = () => { target.s.frame(0); requestAnimationFrame(still); };
    requestAnimationFrame(still);
    return;
  }
  if (at > 0) {
    const y = target.st.start + (target.st.end - target.st.start) * at;
    lenis ? lenis.scrollTo(y, { immediate: true }) : window.scrollTo(0, y);
  }

  $("#replay")?.addEventListener("click", () => {
    const top = sections[0].root.offsetTop;
    lenis ? lenis.scrollTo(top) : window.scrollTo({ top, behavior: "smooth" });
  });

  let last = performance.now();
  const loop = (now) => {
    const dt = (now - last) / 1000;
    last = now;
    // 纸完全合上或不在视口时这一节暂停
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
