// 「圣战 · 战略态势」一节：
//   · 上半部分（.dossier）：自然滚动的圣战通报、南十字军五支编队与改装舰目击记录（见 reveal.js）
//   · 下半部分（.crusade-expanse）：全幅纵深视差展幅（不做单薄开关门），Smite 星图随滚动缓慢视差推移，
//     牧师与教皇两艘改装舰只以剪影在暗红微光与极细雷达弧线中分层显现，支持点选聚焦与微弱指针景深
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// 说明栏：精简冷峻的现代情报批注（避开与上方纸面通报的重复句）
const SHIPS = [
  { id: "tem_boss_paladin", name: "牧师", la: "Cleric", base: "帕拉丁-级改装",
    line: "来源至今不明，仅能确认它由帕拉丁-级巡洋舰深度改装而来。它并未编入圣战舰队，却被 IBB 单独列为高危悬赏目标。" },
  { id: "tem_boss_archbishop", name: "教皇", la: "Pope", base: "大主教-级改装",
    line: "凌驾于大主教-级之上的罕见改装体。星域的隐秘情报将其称为「教皇」，并普遍视其为世间最强大的单艘舰船。" },
];
const NUM = ["I", "II"];

export const SOUNDS = {};
export const IMAGES = {};

export class CrusadeSection {
  constructor(root, images, { reducedMotion } = {}) {
    this.root = root;
    this.$ = (s) => root.querySelector(s);
    this.expanse = this.$(".crusade-expanse");
    this.bgEl = this.$(".crusade-bg");
    this.sightsEl = this.$(".sights");
    this.reducedMotion = reducedMotion;
    this.focus = null;
    this.instant = false;

    this.build();
    this.setupLazyBg();
    this.setupParallax();
    this.select(SHIPS[0].id, { immediate: true });
  }

  /** 视口临近时再加载 Smite 星图，避免首屏抢占带宽并兼容任意子路径部署 */
  setupLazyBg() {
    if (!this.bgEl) return;
    const load = () => {
      if (this._bgLoaded) return;
      this._bgLoaded = true;
      const abs = new URL(this.bgEl.dataset.bg, document.baseURI).href;
      this.bgEl.style.setProperty("--crusade-bg", `url("${abs}")`);
    };
    this._loadBg = load;
    if (typeof IntersectionObserver !== "undefined" && this.expanse) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { io.disconnect(); load(); }
      }, { rootMargin: "900px 0px" });
      io.observe(this.expanse);
    } else {
      load();
    }
  }

  get open() { return 0; }

  build() {
    const box = this.$(".beats"), sights = this.sightsEl, index = this.$(".index");
    SHIPS.forEach((a, i) => {
      const el = document.createElement("article");
      el.className = "beat";
      el.dataset.beat = a.id;
      el.innerHTML = `<div class="code b-line">改装舰 · 目击记录</div>
        <div class="b-line b-head"><h3>${a.name}</h3><span class="la">${a.la} · ${a.base}</span></div>
        <p class="b-line">${a.line}</p>`;
      box.appendChild(el);

      const wrap = document.createElement("figure");
      wrap.className = "sight-item";
      wrap.dataset.id = a.id;
      const img = document.createElement("img");
      img.src = `silhouettes/${a.id}.webp`;
      img.loading = "lazy";
      img.decoding = "async";
      img.alt = "";
      wrap.appendChild(img);
      sights.appendChild(wrap);

      const b = document.createElement("button");
      b.type = "button";
      b.dataset.id = a.id;
      b.innerHTML = `<i>${NUM[i]}</i><b>${a.name}</b>`;
      b.addEventListener("click", () => this.select(a.id));
      index.appendChild(b);
    });
    this.beatEls = [...box.querySelectorAll(".beat")];
    this.sightEls = [...sights.querySelectorAll(".sight-item")];
    // 点击剪影区域即可在牧师 / 教皇间切换
    this.$(".crusade-visual")?.addEventListener("click", () => {
      const next = SHIPS.find((s) => s.id !== this.focus) || SHIPS[0];
      this.select(next.id);
    });
  }

  setupParallax() {
    if (this.reducedMotion || !this.expanse || !this.bgEl) return;
    // Smite 星图随滚轮缓慢纵深推移
    gsap.fromTo(this.bgEl,
      { yPercent: -7, scale: 1.09 },
      {
        yPercent: 7, scale: 1.03, ease: "none",
        scrollTrigger: { trigger: this.expanse, start: "top bottom", end: "bottom top", scrub: true },
      },
    );
    // 指针微视差（±9px，阻尼跟手）
    const moveX = gsap.quickTo(this.sightsEl, "x", { duration: 0.9, ease: "power3.out" });
    const moveY = gsap.quickTo(this.sightsEl, "y", { duration: 0.9, ease: "power3.out" });
    this.expanse.addEventListener("pointermove", (e) => {
      if (this.instant) return;
      const r = this.expanse.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      moveX(-nx * 18);
      moveY(-ny * 12);
    });
    this.expanse.addEventListener("pointerleave", () => { moveX(0); moveY(0); });
  }

  select(id, { immediate = false } = {}) {
    if (id === this.focus) return;
    const prevBeat = this.beatEls.find((el) => el.dataset.beat === this.focus);
    const nextBeat = this.beatEls.find((el) => el.dataset.beat === id);
    const prevSight = this.sightEls.find((el) => el.dataset.id === this.focus);
    const nextSight = this.sightEls.find((el) => el.dataset.id === id);

    this.focus = id;
    for (const b of this.$(".index").children) b.setAttribute("aria-pressed", String(b.dataset.id === id));

    const instant = immediate || this.instant || this.reducedMotion;
    for (const el of this.beatEls) {
      gsap.killTweensOf(el);
      gsap.killTweensOf(el.querySelectorAll(".b-line"));
      if (el !== prevBeat && el !== nextBeat) { el.classList.remove("on"); gsap.set(el, { opacity: 0, y: 0 }); }
    }
    for (const s of this.sightEls) {
      gsap.killTweensOf(s);
      if (s !== prevSight && s !== nextSight) { s.classList.remove("on"); gsap.set(s, { opacity: 0, scale: 0.95 }); }
    }

    if (instant) {
      if (prevBeat) { prevBeat.classList.remove("on"); gsap.set(prevBeat, { opacity: 0, y: 0 }); }
      if (nextBeat) {
        nextBeat.classList.add("on");
        gsap.set(nextBeat, { opacity: 1, y: 0 });
        gsap.set(nextBeat.querySelectorAll(".b-line"), { opacity: 1, y: 0 });
      }
      if (prevSight) { prevSight.classList.remove("on"); gsap.set(prevSight, { opacity: 0 }); }
      if (nextSight) { nextSight.classList.add("on"); gsap.set(nextSight, { opacity: 1, scale: 1, filter: "brightness(1)" }); }
      return;
    }

    if (prevBeat) {
      prevBeat.classList.remove("on");
      gsap.to(prevBeat, { opacity: 0, y: -8, duration: 0.18, ease: "power2.in" });
    }
    if (nextBeat) {
      nextBeat.classList.add("on");
      gsap.set(nextBeat, { opacity: 1, y: 0 });
      gsap.fromTo(nextBeat.querySelectorAll(".b-line"),
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.45, stagger: 0.05, delay: prevBeat ? 0.1 : 0, ease: "power3.out" },
      );
    }

    if (prevSight) {
      prevSight.classList.remove("on");
      gsap.to(prevSight, { opacity: 0, scale: 0.96, duration: 0.35, ease: "power2.inOut" });
    }
    if (nextSight) {
      nextSight.classList.add("on");
      gsap.fromTo(nextSight,
        { opacity: 0, scale: 1.03, filter: "brightness(0.28)" },
        { opacity: 1, scale: 1, filter: "brightness(1)", duration: 0.72, delay: prevSight ? 0.12 : 0, ease: "power3.out" },
      );
    }
  }

  apply() {}

  capture(params) {
    this.instant = true;
    this._loadBg?.();
    const ship = params?.get("ship");
    if (ship && SHIPS.some((s) => s.id === ship)) this.select(ship, { immediate: true });
    else this.select(this.focus ?? SHIPS[0].id, { immediate: true });
  }

  frame() {}
}
