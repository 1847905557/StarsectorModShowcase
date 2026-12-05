// 两站共用章节临近挂载、滚动位置刷新与目录跳转。
import { trackForeground } from "./foreground.js";

const frameVisibility = new Map();
const frameObserver = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    frameVisibility.get(target).visible = isIntersecting;
  }
});

export function observeFrameVisibility(target, state = { visible: false }) {
  frameVisibility.set(target, state);
  frameObserver.observe(target);
  return state;
}

export function whenVisible(target, prepare) {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    prepare();
  });
  observer.observe(target);
}

export function createChapterLoader(chapters, { hasModule, mountChapter, ScrollTrigger, lenis }) {
  const mounted = new Map();
  const byId = new Map(chapters.map((ch, i) => [ch.id, i]));
  let refreshFrame = 0;
  let request = 0;
  let navigating = false;

  const refresh = () => {
    if (refreshFrame) {
      cancelAnimationFrame(refreshFrame);
    }
    refreshFrame = 0;
    ScrollTrigger.refresh();
  };

  function mount(id, options) {
    if (!hasModule(id)) return Promise.resolve(null);
    if (!mounted.has(id)) {
      mounted.set(id, trackForeground(() => mountChapter(id, options)).then((instance) => {
        if (!navigating && !refreshFrame) {
          refreshFrame = requestAnimationFrame(refresh);
        }
        return instance;
      }));
    }
    return mounted.get(id);
  }

  function observe() {
    const load = (id) => mount(id).catch((error) => { console.warn("Chapter load failed:", id, error); });
    const io = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        io.unobserve(target);
        load(target.id);
      }
    }, { rootMargin: "750px 0px" });
    for (const { id } of chapters) {
      if (hasModule(id)) io.observe(document.getElementById(id));
    }
  }

  async function jump(id, { scroll, status }) {
    const ticket = ++request;
    const i = byId.get(id);
    navigating = true;
    status(`正在打开 · ${chapters[i].name}`);
    let target;
    try {
      const required = chapters.slice(0, i).filter((ch) => ch.affectsLayout);
      [target] = await Promise.all([
        mount(id),
        ...required.map((ch) => mount(ch.id)),
      ]);
    } catch {
      if (ticket === request) {
        navigating = false;
        refresh();
        status("章节加载失败 · 请刷新");
      }
      return;
    }
    if (ticket !== request) return;
    navigating = false;
    refresh();
    // 章节改变了文档高度，等待尺寸观察器会让 Lenis 用旧的滚动上限截断落点。
    lenis?.resize();
    status("");
    scroll(document.getElementById(id), target);
  }

  return { mount, observe, jump };
}

export function bindChapterStage(ScrollTrigger, section, state) {
  const trigger = section.scrollTarget;
  state.st = ScrollTrigger.create({
    trigger,
    start: "top top",
    end: "bottom bottom",
    onUpdate: (self) => section.apply(self.progress, self.direction),
  });
  section.apply(state.st.progress, 1);
  observeFrameVisibility(trigger, state);
  if (section.prepare) whenVisible(trigger, () => section.prepare());
  return state;
}

export function setupChapterMenu(chapters, onJumpChapter) {
  const rail = document.querySelector("#chapter-rail");
  const toggle = document.querySelector(".chapter-toggle");
  const links = new Map([...rail.querySelectorAll("a")].map((link) => [link.dataset.id, link]));
  rail.classList.add("is-enhanced");
  toggle.setAttribute("aria-expanded", "false");
  const setOpen = (open) => {
    rail.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  };
  if (rail.matches(":target")) setOpen(true);
  toggle.addEventListener("click", (event) => {
    event.preventDefault();
    setOpen(!rail.classList.contains("is-open"));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && rail.classList.contains("is-open")) {
      setOpen(false);
      toggle.focus({ preventScroll: true });
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (rail.classList.contains("is-open") && !rail.contains(event.target) && !toggle.contains(event.target)) {
      setOpen(false);
    }
  });

  const ids = new Set(chapters.map(({ id }) => id));
  for (const [id, link] of links) {
    link.hidden = !ids.has(id);
  }
  return chapters.map((ch) => {
    const link = links.get(ch.id);
    if (onJumpChapter) {
      link.addEventListener("click", (event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (rail.classList.contains("is-open")) {
          setOpen(false);
          toggle.focus({ preventScroll: true });
        }
        onJumpChapter(ch.id);
      });
    }
    return { ...ch, link, target: document.getElementById(ch.id) };
  });
}

export function setupChapterRail({
  chapters,
  initial,
  cover,
  coverClass,
  gsap,
  ScrollTrigger,
  immediate = false,
  reducedMotion,
  onJumpChapter,
}) {
  const loc = document.querySelector("#topbar-loc");
  const codeEl = loc.querySelector(".loc-code");
  const nameEl = loc.querySelector(".loc-name");
  const items = setupChapterMenu(chapters, onJumpChapter);

  let active;
  let status = "";
  const paint = () => {
    codeEl.textContent = active.code;
    nameEl.textContent = status || active.name;
  };
  const setStatus = (message) => {
    status = message;
    loc.classList.toggle("has-status", Boolean(message));
    gsap.killTweensOf([codeEl, nameEl]);
    gsap.set([codeEl, nameEl], { opacity: 1, y: 0 });
    paint();
  };
  const setActive = (id, { silent = false } = {}) => {
    if (active?.id === id) return;
    active = items.find((ch) => ch.id === id);
    for (const it of items) {
      it.link.setAttribute("aria-current", it === active ? "true" : "false");
    }
    if (status) return;
    if (silent || immediate || reducedMotion) {
      paint();
      return;
    }
    gsap.killTweensOf([codeEl, nameEl]);
    gsap.to([codeEl, nameEl], {
      opacity: 0,
      y: -6,
      duration: 0.14,
      ease: "power2.in",
      onComplete: () => {
        paint();
        gsap.fromTo([codeEl, nameEl], { opacity: 1, y: 8 }, {
          opacity: 1,
          y: 0,
          duration: 0.34,
          stagger: 0.03,
          ease: "power3.out",
        });
      },
    });
  };

  if (!immediate) {
    ScrollTrigger.create({
      trigger: cover,
      start: "bottom 72%",
      onEnter: () => document.body.classList.add(coverClass),
      onLeaveBack: () => document.body.classList.remove(coverClass),
    });
    for (const it of items) {
      ScrollTrigger.create({
        trigger: it.target,
        start: "top 45%",
        end: "bottom 45%",
        onEnter: () => setActive(it.id),
        onEnterBack: () => setActive(it.id),
      });
    }
  }
  setActive(initial, { silent: true });
  return { setActive, setStatus };
}
