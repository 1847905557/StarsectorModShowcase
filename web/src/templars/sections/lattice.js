// 「包围 · 晶格护盾矩阵」一节：全站唯一实时 WebGL 互动核心高潮
//   · 上半部分（.dossier）：自然滚动的晶格三态档案（见 reveal.js）
//   · 下半部分（.aperture-wrap.hero-lattice）：仪式级空间切入——深空与十字军在视窗扩张的同时由远景推近，
//     进入近两屏稳定互动驻留；阶段切换采用错拍编排，面板采用暗青毛玻璃质感
import gsap from "gsap";
import { trackReelForeground } from "../../core/reel-prefetch.js";
import { clamp01, window01 } from "../../core/timeline.js";
import { LATTICE, TYPE_LABEL, WEAPONS } from "../lattice/sim.js";

export const SOUNDS = {
  light: ["sounds/tem_lattice_hit_weak_1.ogg", "sounds/tem_lattice_hit_weak_2.ogg"],
  solid: ["sounds/tem_lattice_hit_solid_1.ogg", "sounds/tem_lattice_hit_solid_2.ogg", "sounds/tem_lattice_hit_solid_3.ogg"],
  heavy: ["sounds/tem_lattice_hit_heavy_1.ogg", "sounds/tem_lattice_hit_heavy_2.ogg", "sounds/tem_lattice_hit_heavy_3.ogg"],
  up: ["sounds/tem_latticeshield_up.ogg"],
  down: ["sounds/tem_latticeshield_down.ogg"],
  warning: ["sounds/tem_latticeshield_warning.ogg"],
};
for (const ms of [400, 600, 900, 1200]) SOUNDS[`activate${ms}`] = [`sounds/tem_priwenburstshield_activate_${ms}ms.ogg`];
for (const k of ["weak", "mid", "strong", "ultra", "mega"]) SOUNDS[`blast_${k}`] = [`sounds/tem_priwenburstshield_blast_${k}.ogg`];
for (const k of ["short", "med", "long"]) SOUNDS[`underlay_${k}`] = [`sounds/tem_priwenburstshield_underlay_${k}.ogg`];

export const IMAGES = {
  ship: "ships/tem_crusader.webp", lattice: "lattice/tem_all_lattice.webp", outline: "lattice/tem_crusader_shield_01.webp",
  bg: "bg/antioch.webp", hitGlow: "fx/hit_glow.webp", exp0: "fx/explosion0.webp", exp1: "fx/explosion1.webp",
  exp2: "fx/explosion2.webp", ring: "fx/explosion_ring0.webp", sq: "fx/particlealpha32sq.webp",
};

// 视窗未展开时的深空远景；各阶段镜头 [视野高度, 中心 x] 与火力压力
const FAR = [1550, 0];
const NUM = ["I", "II", "III", "IV"];
const PHASES = [
  { id: "standby", name: "晶格待机", cam: [600, -110], pressure: 0.25 },
  { id: "types", name: "反常的抗性", cam: [500, -95], pressure: 0.4 },
  { id: "priwen", name: "亚瑟之盾", cam: [1300, -260], pressure: 0.6 },
  { id: "fenestra", name: "受击窗口", cam: [640, -120], pressure: 0.5 },
];
const PRIWEN_DELAY = 0.8;
const WEAPON_NAME = { hveldriver: "高速打击者", gauss: "高斯炮", heavymauler: "重型撕裂者", hellbore: "炼狱炮", heavyblaster: "重型冲击波" };
const TYPE_ORDER = ["HIGH_EXPLOSIVE", "KINETIC", "ENERGY"];

export class LatticeSection {
  constructor(root, images, { sound, reducedMotion }) {
    this.root = root;
    this.$ = (s) => root.querySelector(s);
    this.scrollTarget = this.$(".aperture-wrap");
    this.stage = this.$(".aperture-stage");
    this.beatEls = [...root.querySelectorAll(".beat")];
    this.phase = PHASES[0];
    this.cam = [...PHASES[0].cam];
    this.exp = 0;
    this.dolly = 0;
    this.ui = 0;
    this.autoIn = -1;
    this.lastP = 0;
    this.instant = false;
    this.reducedMotion = reducedMotion;
    this.sound = sound;

    this.scene = null;
    this.selectedWeapon = WEAPONS[0];
    window.addEventListener("resize", () => this.scene?.resize());

    this.setupWeapons();
    this.setupPhases();
    this.showBeat(this.phase.id, { immediate: true });
    if (images) this.attachImages(images);

    // 点击舰体亲手开火；首次开火后撤除极淡的准星提示圈
    this.fireCue = this.$(".fire-cue");
    this.$(".aperture-frame canvas").addEventListener("pointerdown", (e) => {
      if (!this.scene?.fireOn) return;
      this.fireCue?.classList.add("fired");
      this.scene.fireAt(e.clientX, e.clientY);
    });
    this.$("[data-act=priwen]").addEventListener("click", () => this.triggerIfIdle());
    this.$("[data-act=full]").addEventListener("click", () => this.fullBurst());
  }

  /** 延迟挂载实时晶格 WebGL 舞台（动态拆包 Three.js），避免首屏阻塞 */
  async attachImages(images) {
    if (this.scene || this._attaching || !images) return;
    this._attaching = true;
    const { LatticeScene } = await trackReelForeground(import("../lattice/scene.js"));
    if (this.scene) return;
    this.scene = new LatticeScene(this.$(".aperture-frame canvas"), images, {
      reducedMotion: this.reducedMotion, floatLayer: this.$(".float-layer"), onEvent: (e) => this.onSimEvent(e),
    });
    this.scene.weapon = this.selectedWeapon;
    this.scene.pressure = this.phase.pressure * this.ui;
    this.scene.fireOn = this.ui > 0.55;
    this.updateView();
    this.scene.resize();
    this.updateHud();
  }

  get open() { return 1; }

  apply(p) {
    const pIn = clamp01(p / 0.24);
    const eIn = 1 - Math.pow(1 - pIn, 3);
    const pOut = clamp01((p - 0.85) / 0.15);
    const eOut = pOut * pOut * (3 - 2 * pOut);

    const exp = eIn * (1 - eOut * 0.5);
    const dolly = eIn * (1 - eOut * 0.25);
    const ui = window01(p, 0.15, 0.88, 0.08);
    this.exp = exp;
    this.dolly = dolly;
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

    this.updateView();
    if (this.scene) {
      this.scene.pressure = this.phase.pressure * ui;
      this.scene.fireOn = ui > 0.55;

      // 完整离开回到顶部时重置护盾状态，不干扰初始画框预览和截图模式
      if (!this.instant && p <= 0.005 && this.lastP > 0.15) {
        this.scene.sim.reset();
        this.scene.shots = [];
      }
    }
    this.lastP = p;
  }

  updateView() {
    if (!this.scene) return;
    const o = this.dolly;
    this.scene.setView(FAR[0] + (this.cam[0] - FAR[0]) * o, FAR[1] + (this.cam[1] - FAR[1]) * o);
  }

  setupPhases() {
    const box = this.$(".phases");
    PHASES.forEach((ph, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.id = ph.id;
      b.setAttribute("aria-pressed", String(i === 0));
      b.innerHTML = `<i>${NUM[i]}</i><b>${ph.name}</b>`;
      b.addEventListener("click", () => this.select(ph));
      box.appendChild(b);
    });
  }

  showBeat(id, { immediate = false } = {}) {
    const prevEl = this.beatEls.find((el) => el.classList.contains("on") && el.dataset.beat !== id);
    const nextEl = this.beatEls.find((el) => el.dataset.beat === id);
    const instant = immediate || this.instant || this.reducedMotion;

    for (const el of this.beatEls) {
      gsap.killTweensOf(el);
      gsap.killTweensOf(el.children);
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
        gsap.set(nextEl.children, { opacity: 1, y: 0 });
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
      gsap.fromTo(nextEl.children,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.42, stagger: 0.045, delay: prevEl ? 0.1 : 0, ease: "power3.out" },
      );
    }
  }

  selectById(id, opts) {
    const ph = PHASES.find((x) => x.id === id);
    if (ph) this.select(ph, opts);
  }

  select(ph, { immediate = false } = {}) {
    if (ph === this.phase && !immediate) return;
    this.phase = ph;
    for (const b of this.$(".phases").children) b.setAttribute("aria-pressed", String(b.dataset.id === ph.id));
    if (this.scene) this.scene.pressure = ph.pressure * this.ui;
    this.autoIn = ph.id === "priwen" ? PRIWEN_DELAY : -1;
    if (ph.id === "fenestra" && !immediate) this.triggerIfIdle();
    this.showBeat(ph.id, { immediate });
  }

  triggerIfIdle() {
    if (!this.scene) return;
    const sim = this.scene.sim;
    if (sim.priwen.state === "charging" || sim.priwenVulnerable() || sim.destroyed) return;
    sim.triggerPriwen();
  }

  capture(params) {
    this.instant = true;
    const ph = PHASES.find((x) => x.id === params.get("phase"));
    if (ph) { this.select(ph, { immediate: true }); this.cam = [...ph.cam]; }
    else this.showBeat(this.phase.id, { immediate: true });
    if (this.scene) {
      this.scene.sim.flux = Number(params.get("flux") || 0) * this.scene.sim.ship.maxFlux;
      if (params.has("full")) this.fullBurst();
      this.scene.resize();
    }
  }

  frame(dt) {
    if (!this.scene) return;
    const e = 1 - Math.exp(-dt * 5);
    this.cam[0] += (this.phase.cam[0] - this.cam[0]) * e;
    this.cam[1] += (this.phase.cam[1] - this.cam[1]) * e;
    this.updateView();
    if (this.autoIn >= 0 && this.ui > 0.7) {
      this.autoIn -= dt;
      if (this.autoIn < 0) this.triggerIfIdle();
    }
    this.scene.frame(dt);
    this.updateHud();
  }

  fullBurst() {
    if (!this.scene) return;
    const sim = this.scene.sim;
    if (sim.priwen.state === "charging" || sim.priwenVulnerable() || sim.destroyed) return;
    sim.setFlux(1);
    sim.triggerPriwen();
  }

  onSimEvent(e) {
    const sound = this.sound, sim = this.scene.sim;
    const pitch = sim.ship.pitch, vol = 1.22;
    if (e.type === "hit") {
      if (e.sound === "light") sound.play("light", { volume: Math.max(Math.min((0.7 * e.weapon.damage) / 70, 1), 0.35) });
      else if (e.sound === "solid" || e.sound === "heavy") sound.play(e.sound, { volume: 0.7 });
      else sound.play("solid", { volume: 0.35, pitch: 0.7 });
    } else if (e.type === "offline") sound.play("down", { pitch, volume: vol });
    else if (e.type === "online") sound.play("up", { pitch, volume: vol });
    else if (e.type === "warning") sound.play("warning", { pitch, volume: vol });
    else if (e.type === "priwen-charge") {
      const ms = e.time <= 0.4 ? 400 : e.time <= 0.6 ? 600 : e.time <= 0.9 ? 900 : 1200;
      sound.play(`activate${ms}`, { pitch: Math.min(4, ms / 1000 / Math.max(e.time, 0.01)) });
    } else if (e.type === "priwen-blast") {
      const ap = e.power * Math.sqrt(sim.ship.maxFlux + 5000);
      const [k, kp] = ap < 50 ? ["weak", pitch] : ap < 100 ? ["mid", (pitch + 0.5) / 1.5] : ap < 150 ? ["strong", (pitch + 1) / 2]
        : ap < 200 ? ["ultra", (pitch + 1.5) / 2.5] : ["mega", (pitch + 2) / 3];
      sound.play(`blast_${k}`, { pitch: kp });
      const u = ap >= 175 ? "long" : ap >= 125 ? "med" : ap >= 75 ? "short" : null;
      if (u) sound.play(`underlay_${u}`, { pitch, volume: e.power });
    } else if (e.type === "destroyed") {
      sound.play("excalBlast", { volume: 0.92, pitch: 0.92 });
    }
  }

  setupWeapons() {
    const box = this.$(".fire .opts");
    const list = [...WEAPONS].sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type));
    for (const w of list) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `opt ${w.type.toLowerCase()}`;
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(w === this.selectedWeapon));
      b.innerHTML = `<i>${TYPE_LABEL[w.type]}</i><span>${WEAPON_NAME[w.id] ?? w.name}</span>`;
      b.addEventListener("click", () => {
        this.selectedWeapon = w;
        if (this.scene) this.scene.weapon = w;
        for (const o of box.children) o.setAttribute("aria-checked", String(o === b));
      });
      box.appendChild(b);
    }
  }

  updateHud() {
    if (!this.scene) return;
    const $ = this.$, sim = this.scene.sim, s = sim.ship, p = sim.priwen;
    const dead = sim.destroyed;
    const open = !dead && sim.priwenVulnerable();
    const status = dead ? "舰体损毁 · 重建中"
      : open ? "受击窗口"
      : sim.reduction <= 0 ? "晶格离线"
      : sim.fluxLevel > LATTICE.WARNING_THRESHOLD ? "晶格告急"
      : sim.reduction >= 0.9 ? "晶格稳定" : "吸收减弱";
    $(".hud").dataset.status = dead ? "destroyed" : sim.status();
    $("[data-ui=status]").textContent = status;
    $("[data-ui=bar-flux]").style.transform = `scaleX(${dead ? 0 : sim.fluxLevel})`;
    $("[data-ui=bar-armor]").style.transform = `scaleX(${dead ? 0 : sim.armorLevel})`;
    $("[data-ui=bar-hull]").style.transform = `scaleX(${dead ? 0 : sim.hull / s.hp})`;
    $("[data-act=priwen]").disabled = $("[data-act=full]").disabled = dead || p.state === "charging" || open;

    $("[data-ui=window]").classList.toggle("open", open);
    $("[data-ui=window-t]").textContent = dead ? "离线" : open ? "开启" : p.state === "charging" ? "充能中" : "关闭";
    const left = open ? Math.max(0, 1 - p.sinceEnd / sim.vulnerabilityTime(p.power)) : 0;
    $("[data-ui=window-bar]").style.transform = `scaleX(${left})`;
  }
}
