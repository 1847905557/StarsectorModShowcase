// 「包围 · 晶格护盾矩阵」一节：十字军承受炮火，亚瑟之盾激发与受击窗口
import { window01 } from "../../core/timeline.js";
import { LatticeScene } from "../lattice/scene.js";
import { LATTICE, TYPE_LABEL, WEAPONS } from "../lattice/sim.js";
import { Section } from "../section.js";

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
  ship: "ships/tem_crusader.png", lattice: "lattice/tem_all_lattice.png", outline: "lattice/tem_crusader_shield_01.png",
  bg: "bg/antioch.jpg", hitGlow: "fx/hit_glow.png", exp0: "fx/explosion0.png", exp1: "fx/explosion1.png",
  exp2: "fx/explosion2.png", ring: "fx/explosion_ring0.png", sq: "fx/particlealpha32sq.png",
};

// 每节一轮开合：
//   纸：报头与本节三个条目逐条显出 → 纸分开：晶格待机、反常的抗性、亚瑟之盾、受击窗口连续演示 → 纸合上，接下一节
// 单位是"屏"。纸面读完后纸分开，四个阶段共用一屏演示，用上方的阶段按钮切换；滚动只管纸的开合，往下滚随时能离开
const B0 = 2.9, B1 = B0 + 1.2;
const TIMELINE = {
  paper: [[0, 0], [2.4, 0], [B0, 1], [B1, 1], [B1 + 0.35, 0], [B1 + 0.5, 0]],
  sheets: [["a", -1, 2.45, 0, 2]],
  beats: [], // 说明栏跟着当前阶段走，见 paintBeats()
};
// 纸合着时的远景；各阶段的镜头 [视野高度, 中心 x] 与火力压力。亚瑟之盾进入后 PRIWEN_DELAY 秒自动激发，受击窗口进入时若窗口未开就立即激发
const FAR = [1900, 0];
const PHASES = [
  { id: "standby", name: "晶格待机", la: "Standby", cam: [600, -110], pressure: 0.25 },
  { id: "types", name: "反常的抗性", la: "Contra Naturam", cam: [500, -95], pressure: 0.4 },
  { id: "priwen", name: "亚瑟之盾", la: "Priwen", cam: [1300, -260], pressure: 0.6 },
  { id: "fenestra", name: "受击窗口", la: "Fenestra", cam: [640, -120], pressure: 0.5 },
];
const PRIWEN_DELAY = 0.8;

export class LatticeSection {
  constructor(root, images, { sound, reducedMotion }) {
    this.root = root;
    this.$ = (s) => root.querySelector(s);
    this.section = new Section(root, TIMELINE);
    // 说明栏由这一节按当前阶段显示，不交给 Section 按滚动区间处理
    this.beatEls = [...root.querySelectorAll(".beat")];
    this.section.beats = [];
    this.phase = PHASES[0];
    this.cam = [...PHASES[0].cam];
    this.k = 0;
    this.autoIn = -1;
    this.sound = sound;
    const scene = new LatticeScene(this.$(".stage canvas"), images, {
      reducedMotion, floatLayer: this.$(".float-layer"), onEvent: (e) => this.onSimEvent(e),
    });
    this.scene = scene;
    window.addEventListener("resize", () => scene.resize());
    this.setupWeapons();
    this.setupPhases();
    // 点击舞台开火（按钮、面板上的点击不算）
    this.$(".stage canvas").addEventListener("pointerdown", (e) => scene.fireOn && scene.fireAt(e.clientX, e.clientY));
    this.$("[data-act=priwen]").addEventListener("click", () => scene.sim.triggerPriwen());
    this.$("[data-act=full]").addEventListener("click", () => this.fullBurst());
  }

  get open() { return this.section.open; }

  apply(p) {
    const scene = this.scene;
    const open = this.section.apply(p);
    const s = this.section.s;
    this.k = window01(s, B0, B1, 0.2);
    this.paintBeats();
    this.updateView();
    scene.pressure = this.phase.pressure * open;
    scene.fireOn = open > 0.9;
    if (s < 0.4) { scene.sim.reset(); scene.shots = []; }
  }

  /** 镜头：纸合着时在远景，随纸分开推近到当前阶段的镜头 */
  updateView() {
    const o = this.section.open;
    this.scene.setView(FAR[0] + (this.cam[0] - FAR[0]) * o, FAR[1] + (this.cam[1] - FAR[1]) * o);
  }

  setupPhases() {
    const box = this.$(".phases");
    PHASES.forEach((ph, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "wpn";
      b.dataset.id = ph.id;
      b.setAttribute("aria-pressed", String(i === 0));
      b.innerHTML = `<i>0${i + 1}</i><span>${ph.la}</span><b>${ph.name}</b>`;
      b.addEventListener("click", () => {
        // 再点一次亚瑟之盾或受击窗口：重新激发
        if (ph !== this.phase) this.select(ph);
        else if (ph.id === "priwen" || ph.id === "fenestra") this.triggerIfIdle();
      });
      box.appendChild(b);
    });
  }

  /** 切到某个阶段：换镜头目标与火力压力，说明栏跟着换 */
  select(ph) {
    if (ph === this.phase) return;
    this.phase = ph;
    for (const b of this.$(".phases").children) b.setAttribute("aria-pressed", String(b.dataset.id === ph.id));
    this.scene.pressure = ph.pressure * this.section.open;
    this.autoIn = ph.id === "priwen" ? PRIWEN_DELAY : -1;
    if (ph.id === "fenestra") this.triggerIfIdle();
    this.paintBeats();
  }

  triggerIfIdle() {
    const sim = this.scene.sim;
    if (sim.priwen.state === "charging" || sim.priwenVulnerable() || sim.destroyed) return;
    sim.triggerPriwen();
  }

  /** 只显示当前阶段的说明，整体随演示屏的出现程度 k 淡入淡出 */
  paintBeats() {
    for (const el of this.beatEls) {
      const v = el.dataset.beat === this.phase.id ? this.k : 0;
      el.style.opacity = v;
      el.style.transform = `translateY(${(1 - v) * 24}px)`;
      el.classList.toggle("on", v > 0.5);
    }
  }

  /** 截图检查：&phase=priwen 指定阶段，&flux=0.6 预设幅能，&full 满载激发 */
  capture(params) {
    const ph = PHASES.find((x) => x.id === params.get("phase"));
    if (ph) { this.select(ph); this.cam = [...ph.cam]; }
    this.scene.sim.flux = Number(params.get("flux") || 0) * this.scene.sim.ship.maxFlux;
    if (params.has("full")) this.fullBurst();
    this.scene.resize();
  }

  frame(dt) {
    // 换阶段时镜头平滑移到新位置（约 0.5 秒）
    const e = 1 - Math.exp(-dt * 5);
    this.cam[0] += (this.phase.cam[0] - this.cam[0]) * e;
    this.cam[1] += (this.phase.cam[1] - this.cam[1]) * e;
    this.updateView();
    if (this.autoIn >= 0 && this.section.open > 0.9) {
      this.autoIn -= dt;
      if (this.autoIn < 0) this.triggerIfIdle();
    }
    this.scene.frame(dt);
    this.updateHud();
  }

  /** 满载激发：幅能拉满（全为硬幅能），强度 = 1 + 0.5 = 1.5，apparentPower ≈ 184，越过电弧（150）与长衬底音（175）的门槛 */
  fullBurst() {
    const sim = this.scene.sim;
    if (sim.priwen.state === "charging" || sim.priwenVulnerable() || sim.destroyed) return;
    sim.setFlux(1);
    sim.triggerPriwen();
  }
  onSimEvent(e) {
    const sound = this.sound, sim = this.scene.sim;
    const pitch = sim.ship.pitch, vol = 1.22; // 巡洋舰 PITCH_MULT / VOLUME_MULT
    if (e.type === "hit") {
      if (e.sound === "light") sound.play("light", { volume: Math.max(Math.min((0.7 * e.weapon.damage) / 70, 1), 0.35) });
      else if (e.sound === "solid" || e.sound === "heavy") sound.play(e.sound, { volume: 0.7 });
      else sound.play("solid", { volume: 0.35, pitch: 0.7 });
      this.showLastHit(e);
    } else if (e.type === "offline") sound.play("down", { pitch, volume: vol });
    else if (e.type === "online") sound.play("up", { pitch, volume: vol });
    else if (e.type === "warning") sound.play("warning", { pitch, volume: vol });
    else if (e.type === "priwen-charge") {
      // 按充能时间选 400 / 600 / 900 / 1200 毫秒的版本，再用音高拉到正好的长度
      const ms = e.time <= 0.4 ? 400 : e.time <= 0.6 ? 600 : e.time <= 0.9 ? 900 : 1200;
      sound.play(`activate${ms}`, { pitch: Math.min(4, ms / 1000 / Math.max(e.time, 0.01)) });
    } else if (e.type === "priwen-blast") {
      const ap = e.power * Math.sqrt(sim.ship.maxFlux + 5000); // apparentPower
      const [k, kp] = ap < 50 ? ["weak", pitch] : ap < 100 ? ["mid", (pitch + 0.5) / 1.5] : ap < 150 ? ["strong", (pitch + 1) / 2]
        : ap < 200 ? ["ultra", (pitch + 1.5) / 2.5] : ["mega", (pitch + 2) / 3];
      sound.play(`blast_${k}`, { pitch: kp });
      const u = ap >= 175 ? "long" : ap >= 125 ? "med" : ap >= 75 ? "short" : null;
      if (u) sound.play(`underlay_${u}`, { pitch, volume: e.power });
    }
  }

  showLastHit(e) {
    const fmt = (v) => (v >= 10 ? Math.round(v) : v.toFixed(1));
    const dl = this.$("[data-ui=last-hit]");
    const set = (k, v) => { dl.querySelector(`[data-k="${k}"]`).textContent = v; };
    const w = e.weapon;
    set("name", `${TYPE_LABEL[w.type]} · ${w.name} · ${w.damage}`);
    set("passed", `${fmt(e.passed)}（${Math.round((e.passed / w.damage) * 100)}%）`);
    if (e.reduction <= 0) {
      set("absorbed", "晶格离线");
      set("flux", "—");
      return;
    }
    set("absorbed", fmt(Math.max(0, e.absorbed)));
    set("flux", fmt(e.flux));
    dl.classList.toggle("over", e.passed > w.damage);
  }

  setupWeapons() {
    const box = this.$(".weapons");
    WEAPONS.forEach((w, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `wpn ${w.type.toLowerCase()}`;
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", i === 0 ? "true" : "false");
      b.innerHTML = `<i>${TYPE_LABEL[w.type]}</i><span>${w.name}</span><b>${w.damage}</b>`;
      b.addEventListener("click", () => {
        this.scene.weapon = w;
        for (const o of box.children) o.setAttribute("aria-checked", o === b ? "true" : "false");
      });
      box.appendChild(b);
    });
  }

  updateHud() {
    const $ = this.$, sim = this.scene.sim, s = sim.ship;
    const status = () => {
      if (sim.reduction <= 0) return "护盾已离线";
      const fl = sim.fluxLevel;
      if (fl > LATTICE.WARNING_THRESHOLD) return `${Math.round((1 - fl / LATTICE.EMPTY_THRESHOLD) * 100)}% 护盾完整度`;
      return `${Math.round(sim.reduction * 100)}% 伤害吸收`;
    };
    $(".hud").dataset.status = sim.status();
    $("[data-ui=status]").textContent = status();
    $("[data-ui=bar-flux]").style.transform = `scaleX(${sim.fluxLevel})`;
    $("[data-ui=bar-armor]").style.transform = `scaleX(${sim.armorLevel})`;
    $("[data-ui=bar-hull]").style.transform = `scaleX(${sim.hull / s.hp})`;
    $("[data-ui=val-flux]").textContent = Math.round(sim.flux);
    $("[data-ui=val-armor]").textContent = `${Math.round(sim.armorLevel * 100)}%`;
    $("[data-ui=val-hull]").textContent = Math.round(sim.hull);

    const power = sim.fluxLevel + (0.5 * sim.flux) / s.maxFlux;
    const p = sim.priwen;
    const shown = p.state === "charging" || p.sinceEnd >= 0 ? p.power : power;
    $("[data-ui=priwen-power]").textContent = shown.toFixed(2);
    $("[data-ui=priwen-area]").textContent = `${Math.round(sim.priwenArea(shown))}`;
    $("[data-act=priwen]").disabled = $("[data-act=full]").disabled = p.state === "charging" || sim.priwenVulnerable();

    const win = $("[data-ui=window]");
    if (sim.priwenVulnerable()) {
      win.classList.add("open");
      $("[data-ui=window-t]").textContent = `${Math.max(0, sim.vulnerabilityTime(p.power) - p.sinceEnd).toFixed(1)} 秒`;
    } else {
      win.classList.remove("open");
      $("[data-ui=window-t]").textContent = p.state === "charging" ? "充能中" : "未开启";
    }
  }
}
