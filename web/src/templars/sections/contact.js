// 「接触 · 舰级识别」一节：纸上是舰级条目；纸分开后是舰船图鉴，镜头逐艘对准，就地演示舰船系统
import { sample } from "../../core/timeline.js";
import { GalleryScene, HULLS } from "../gallery/scene.js";
import { Section } from "../section.js";

export const SOUNDS = {};
export const IMAGES = {
  bg: "bg/antioch.jpg", hitGlow: "fx/hit_glow.png", lattice: "lattice/tem_all_lattice.png",
  exp0: "fx/explosion0.png", exp1: "fx/explosion1.png", exp2: "fx/explosion2.png", ring: "fx/explosion_ring0.png",
  sq: "fx/particlealpha32sq.png", lanceFringe: "fx/tem_lancelotfringe.png", lanceCore: "fx/tem_lancelotcore.png",
};
for (const h of HULLS) IMAGES[h.id] = `ships/${h.id}.png`;
IMAGES.tem_drone_interdictor = "ships/tem_drone_interdictor.png";

// 纸：报头与舰级条目逐条显出（纸面较长，停留更久）→ 纸分开：镜头逐艘对准 → 合上，接下一节
const FOCUS = ["tem_martyr", "tem_jesuit", "tem_crusader", "tem_chevalier", "tem_paladin", "tem_archbishop"];
const B0 = 0.33, B1 = 0.94, STEP = (B1 - B0) / FOCUS.length;
const TIMELINE = {
  paper: [[0, 0], [0.26, 0], [0.31, 1], [0.94, 1], [0.98, 0], [1, 0]],
  sheets: [["a", -1, 0.265, 0, 0.22]],
  beats: FOCUS.map((id, i) => [id, B0 + i * STEP, B0 + (i + 1) * STEP]),
};

export class ContactSection {
  constructor(root, images, { sound, reducedMotion }) {
    this.root = root;
    this.$ = (s) => root.querySelector(s);
    this.section = new Section(root, TIMELINE);
    this.sound = sound;
    this.scene = new GalleryScene(this.$(".stage canvas"), images, {
      reducedMotion, floatLayer: this.$(".float-layer"), onEvent: (e) => this.onEvent(e),
    });
    window.addEventListener("resize", () => this.scene.resize());
    // 镜头关键帧：开场看全队列，之后每段对准一艘（舰船放在画面右侧，左侧留给说明栏）
    const L = this.scene.lineup;
    const cam = [[0, L.height * 2.6, L.cx], [0.26, L.height * 2.6, L.cx], [0.31, L.height * 1.9, L.cx]];
    FOCUS.forEach((id, i) => {
      const s = this.scene.byId[id], hh = Math.max(s.h, s.w * 0.7) * 2.4;
      const a = B0 + i * STEP;
      cam.push([a + STEP * 0.18, hh, s.homeX - hh * 0.28], [a + STEP * 0.92, hh, s.homeX - hh * 0.28]);
    });
    cam.push([1, L.height * 2.6, L.cx]);
    this.camera = cam;
    this.focus = null;
    this.setupPicker();
  }

  get open() { return this.section.open; }

  apply(p) {
    this.section.apply(p);
    this.p = p;
    this.scene.setView(sample(this.camera, p, 1), sample(this.camera, p, 2));
    const i = Math.floor((p - B0) / STEP);
    const id = p >= B0 && i >= 0 && i < FOCUS.length ? FOCUS[i] : null;
    if (id !== this.focus) {
      this.focus = id;
      this.scene.setFocus(id);
      this.updateCard();
    }
  }

  capture() { this.scene.resize(); }

  /** 镜头跟随：对准的舰船离开原位（冲刺、冲锋）时，镜头随它移动，背景星点的视差体现速度 */
  frame(dt) {
    const sc = this.scene, s = sc.byId[this.focus];
    const want = s ? [s.x - s.homeX, s.y - s.homeY] : [0, 0];
    this.follow ??= [0, 0];
    const k = Math.min(1, dt * 6);
    this.follow[0] += (want[0] - this.follow[0]) * k;
    this.follow[1] += (want[1] - this.follow[1]) * k;
    const p = this.p ?? 0;
    sc.setView(sample(this.camera, p, 1), sample(this.camera, p, 2) + this.follow[0], this.follow[1]);
    sc.frame(dt);
  }

  setupPicker() {
    const box = this.$(".ships");
    for (const h of HULLS.filter((x) => FOCUS.includes(x.id))) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "wpn";
      b.dataset.id = h.id;
      b.innerHTML = `<i>${h.size}</i><span>${h.sys}</span><b>${h.name}</b>`;
      b.addEventListener("click", () => this.scene.trigger(h.id));
      box.appendChild(b);
    }
  }

  updateCard() {
    const $ = this.$, h = HULLS.find((x) => x.id === this.focus);
    for (const b of this.$(".ships").children) b.setAttribute("aria-pressed", String(b.dataset.id === this.focus));
    if (!h) return;
    $("[data-ui=class]").textContent = `${h.size} · ${h.title}`;
    $("[data-ui=name]").textContent = h.name;
    $("[data-ui=hp]").textContent = h.hp;
    $("[data-ui=armor]").textContent = h.armor;
    $("[data-ui=flux]").textContent = h.flux;
    $("[data-ui=speed]").textContent = h.speed;
    $("[data-ui=sys]").textContent = `系统 · ${h.sys}`;
  }

  onEvent(e) {
    if (e.sound) this.sound.play(e.sound, e.opts);
  }
}
