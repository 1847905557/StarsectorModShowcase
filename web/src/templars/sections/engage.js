// 「交火 · 核心特质与军备」一节：
//   · 上半部分（.dossier）：自然滚动的圣剑核心、十三件武器陈列带、四件大型武器与无毁湖光压轴块（见 reveal.js）
//   · 下半部分（.aperture-wrap）：从战术画框无缝撑开至全屏的帕拉丁大型武器实录舞台，带错拍切换与播放进度发丝线
import gsap from "gsap";
import { clamp01, window01 } from "../../core/timeline.js";
import { Reel } from "../../core/reel.js";

// 说明栏文字：紧贴实录画面的现代情报批注（与上方纸面评估完全错开）
const ARMS = [
  { id: "tem_juger", name: "审判重炮", la: "Juger",
    line: "缓慢推进的巨型能量球在飞行途中持续向周遭目标释放电弧；随着目标逼近，放电愈发密集致命。" },
  { id: "tem_joyeuse", name: "欢乐颂分形激光", la: "Joyeuse",
    line: "高能弹体在飞行中会随机分裂为更多同威力弹束，一轮齐射便足以覆盖整片空域，且存在误伤友军的风险。" },
  { id: "tem_roland", name: "罗兰系统", la: "Roland",
    line: "远程母弹越过常规拦截范围，在末段散裂为多枚追踪弹头，从多个方向同步逼近目标。" },
  { id: "tem_arondight", name: "无毁湖光轨道加速器", la: "Arondight",
    line: "漫长充能后发射的单发超高速轨道弹——直接从舰艏贯穿至舰尾，将路径上的舰体与核心设施一并摧毁。" },
];
const NUM = ["I", "II", "III", "IV"];

// 实录音效提示点（秒，按 2K 实录逐帧接触表校准到 0.05–0.1 秒）
const CUES = {
  tem_juger: [[1.6, "jugerCharge"], [2.2, "jugerFire"], [2.5, "jugerZap"], [3.25, "jugerZap"], [3.75, "jugerZap"], [4.25, "jugerZap"], [5.0, "jugerZap"], [5.55, "jugerImpact"]],
  tem_joyeuse: [[1.5, "joyeuseCharge"], [2.6, "joyeuseFire"], [2.75, "joyeuseSplit"], [3.05, "joyeuseSplit"], [3.3, "joyeuseSplit"]],
  tem_roland: [[2.0, "rolandFire"], [4.65, "clarentFire"], [5.55, "clarentImpact"], [5.9, "clarentImpact"], [6.25, "clarentImpact"]],
  tem_arondight: [[1.7, "arondightCharge"], [3.1, "arondightFire"], [3.5, "arondightImpact"]],
};
export const SOUNDS = {
  jugerCharge: ["sounds/tem_juger_charge.ogg"],
  jugerFire: ["sounds/tem_juger_fire1.ogg"],
  jugerImpact: ["sounds/tem_juger_impact.ogg"],
  jugerZap: ["sounds/tem_juger_zap1.ogg", "sounds/tem_juger_zap2.ogg", "sounds/tem_juger_zap3.ogg"],
  joyeuseCharge: ["sounds/tem_joyeuse_charge.ogg"],
  joyeuseFire: ["sounds/tem_joyeuse_fire.ogg"],
  joyeuseSplit: ["sounds/tem_joyeuse_split1.ogg", "sounds/tem_joyeuse_split2.ogg", "sounds/tem_joyeuse_split3.ogg"],
  rolandFire: ["sounds/tem_roland_fire.ogg"],
  clarentFire: ["sounds/tem_clarent_fire.ogg"],
  clarentImpact: ["sounds/tem_clarent_impact1.ogg", "sounds/tem_clarent_impact2.ogg"],
  arondightCharge: ["sounds/tem_arondight_charge.ogg"],
  arondightFire: ["sounds/tem_arondight_fire.ogg"],
  arondightImpact: ["sounds/tem_arondight_impact1.ogg", "sounds/tem_arondight_impact2.ogg", "sounds/tem_arondight_impact3.ogg"],
};
export const IMAGES = {};

const REPLAY_SVG = `<svg class="re-ico" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2.2 6a3.8 3.8 0 1 1 1.1 2.7M2.2 3.1V6h2.9" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="square"/></svg>`;

export class EngageSection {
  constructor(root, images, { sound, reducedMotion }) {
    this.root = root;
    this.$ = (s) => root.querySelector(s);
    this.scrollTarget = this.$(".aperture-wrap");
    this.stage = this.$(".aperture-stage");
    this.reelBar = this.$("[data-ui=reel-bar]");
    this.sound = sound;
    this.reducedMotion = reducedMotion;

    this.reel = new Reel(this.$(".aperture-frame video"), {
      cues: CUES,
      onCue: (name) => this.sound.play(name),
    });
    this.arms = this.reel.order.map((id) => ARMS.find((a) => a.id === id));
    this.focus = null;
    this.exp = 0;
    this.ui = 0;
    this.instant = false;

    this.buildBeats();
    this.setupPicker();
    this.select(this.arms[0].id, { immediate: true });
  }

  get open() { return 1; }

  buildBeats() {
    const box = this.$(".beats");
    for (const a of this.arms) {
      const el = document.createElement("article");
      el.className = "beat";
      el.dataset.beat = a.id;
      el.innerHTML = `<div class="code b-line">帕拉丁 · 大型槽位</div>
        <div class="b-line b-head"><h3>${a.name}</h3><span class="la">${a.la}</span></div>
        <p class="b-line">${a.line}</p>`;
      box.appendChild(el);
    }
    this.beatEls = [...box.querySelectorAll(".beat")];
  }

  setupPicker() {
    const box = this.$(".arms");
    this.arms.forEach((a, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.id = a.id;
      b.innerHTML = `<i class="idx-badge"><span class="num">${NUM[i]}</span>${REPLAY_SVG}</i><b>${a.name}</b>`;
      b.addEventListener("click", () => { if (a.id === this.focus) this.reel.replay(); else this.select(a.id); });
      box.appendChild(b);
    });
  }

  select(id, { immediate = false } = {}) {
    if (id === this.focus) return;
    const prevEl = this.beatEls.find((el) => el.dataset.beat === this.focus);
    const nextEl = this.beatEls.find((el) => el.dataset.beat === id);
    this.focus = id;
    for (const b of this.$(".arms").children) {
      const on = b.dataset.id === id;
      b.setAttribute("aria-pressed", String(on));
      b.title = on ? "重播实录" : "";
    }
    this.reel.show(id);

    const instant = immediate || this.instant || this.reducedMotion;
    for (const el of this.beatEls) {
      gsap.killTweensOf(el);
      gsap.killTweensOf(el.querySelectorAll(".b-line"));
      if (el !== prevEl && el !== nextEl) {
        el.classList.remove("on");
        gsap.set(el, { opacity: 0, y: 0 });
      }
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
      const lines = nextEl.querySelectorAll(".b-line");
      nextEl.classList.add("on");
      gsap.set(nextEl, { opacity: 1, y: 0 });
      gsap.fromTo(lines,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.42, stagger: 0.045, delay: prevEl ? 0.1 : 0, ease: "power3.out" },
      );
    }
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

    const insetTop = (1 - exp) * 11.0;
    const insetBot = (1 - exp) * 7.5;
    const insetX = (1 - exp) * 6.5;
    this.stage.style.setProperty("--exp", exp.toFixed(4));
    this.stage.style.setProperty("--ui", ui.toFixed(4));
    this.stage.style.setProperty("--inset-top", `${insetTop.toFixed(3)}vh`);
    this.stage.style.setProperty("--inset-bot", `${insetBot.toFixed(3)}vh`);
    this.stage.style.setProperty("--inset-x", `${insetX.toFixed(3)}vw`);
    this.stage.style.setProperty("--exit", eOut.toFixed(4));
    this.stage.classList.toggle("armed", ui > 0.55);
  }

  capture(params) {
    this.instant = true;
    this.reel.arm();
    const arm = params?.get("arm");
    if (arm && this.reel.order.includes(arm)) {
      this.select(arm, { immediate: true });
    } else {
      const cur = this.beatEls.find((el) => el.dataset.beat === this.focus);
      if (cur) {
        cur.classList.add("on");
        gsap.set(cur, { opacity: 1, y: 0 });
        gsap.set(cur.querySelectorAll(".b-line"), { opacity: 1, y: 0 });
      }
    }
  }

  frame() {
    this.reel.tick();
    if (this.reelBar) {
      const d = this.reel.el.duration || 0;
      const prog = d > 0 ? clamp01(this.reel.el.currentTime / d) : 0;
      this.reelBar.style.transform = `scaleX(${prog.toFixed(4)})`;
    }
  }
}
