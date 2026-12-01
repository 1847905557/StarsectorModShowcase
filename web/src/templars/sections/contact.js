// 「接触 · 舰级识别」一节：纸上是舰级条目；纸分开后是六个战例，每艘圣殿舰对一个原版对手演示它的舰船系统
import { Reel } from "../gallery/reel.js";
import { GalleryScene, HULLS } from "../gallery/scene.js";
import { Section } from "../section.js";

// 实录的音效提示点（秒，从录像开头算），按逐帧画面校准到 0.1 秒
const CUES = {
  tem_martyr: [[1.1, "riastrad"], [5.2, "excalCharge"], [7.3, "excalBlast"]],
  tem_jesuit: [[2.1, "schism"]],
  tem_crusader: [[3.5, "aegis"]],
  tem_chevalier: [[2.1, "reach"], [2.2, "lance"]],
  tem_paladin: [[1.6, "holyCharge"], [3.9, "holyGo"]],
  tem_archbishop: [[1.5, "drone"]],
};

const S = (f) => [`sounds/${f}.ogg`];
export const SOUNDS = {
  riastrad: S("tem_riastrad_activate"), schism: S("tem_schismdrive_activate"),
  schismHit: ["sounds/tem_schismdrive_hit0.ogg"], aegis: S("tem_aegisshield_activate"), reach: S("tem_reach_toggle"),
  lance: S("tem_lancelot_fire"), holyCharge: S("tem_holycharge_charge"), holyGo: S("tem_holycharge_activate"),
  drone: S("tem_interdictordrone_launch"), excalCharge: S("tem_excaliburdrive_charge"), excalBlast: S("tem_excaliburdrive_blast"),
};
export const IMAGES = {
  bg: "bg/antioch.jpg", hitGlow: "fx/hit_glow.png", lattice: "lattice/tem_all_lattice.png",
  exp0: "fx/explosion0.png", exp1: "fx/explosion1.png", exp2: "fx/explosion2.png", ring: "fx/explosion_ring0.png",
  sq: "fx/particlealpha32sq.png", lanceFringe: "fx/tem_lancelotfringe.png", lanceCore: "fx/tem_lancelotcore.png",
  shield: "fx/shields256.png", shieldRing: "fx/shields256ring.png",
  dominator: "ships/dominator.png", enforcer: "ships/enforcer.png", tem_drone_interdictor: "ships/tem_drone_interdictor.png",
};
for (const h of HULLS) IMAGES[h.id] = `ships/${h.id}.png`;

// 纸：报头与舰级条目逐条显出 → 纸分开：六个战例依次上演 → 合上，接下一节
const FOCUS = HULLS.map((h) => h.id);
const B0 = 0.3, B1 = 0.95, STEP = (B1 - B0) / FOCUS.length;
const TIMELINE = {
  paper: [[0, 0], [0.24, 0], [0.29, 1], [0.95, 1], [0.985, 0], [1, 0]],
  sheets: [["a", -1, 0.245, 0, 0.21]],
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
    this.stage = this.$(".stage");
    this.reel = new Reel(this.$(".stage video"), { dir: "video/", cues: CUES, onCue: (name) => this.sound.play(name) });
    this.buildBeats();
    this.setupPicker();
    this.focus = null;
  }

  get open() { return this.section.open; }

  /** 说明栏：每个战例一段——系统名、一句话、关键数字（文字取自 vignettes.js 的 caption） */
  buildBeats() {
    const box = this.$(".beats");
    for (const id of FOCUS) {
      const c = this.scene.vignettes[id].caption, h = HULLS.find((x) => x.id === id);
      const el = document.createElement("article");
      el.className = "beat";
      el.dataset.beat = id;
      el.innerHTML = `<div class="code">${h.size} · ${h.name}</div><h3>${c.name.split(" · ")[1]}</h3><span class="la">${h.name} · ${h.title}</span>
        <p>${c.line}</p><p class="kicker nums">${c.nums}</p>`;
      box.appendChild(el);
    }
    this.section.beats = [...box.querySelectorAll(".beat")];
  }

  apply(p) {
    this.section.apply(p);
    const i = Math.floor((p - B0) / STEP);
    const id = p >= B0 - 0.04 ? FOCUS[Math.max(0, Math.min(FOCUS.length - 1, i))] : null;
    if (id && id !== this.focus) {
      this.focus = id;
      this.show(id);
      this.updateCard();
    }
    this.reel.setActive(this.open > 0.002 && p > 0 && p < 1);
  }

  /** 演示某艘舰：有实录就播录像，没有就退回模拟演示（模拟始终在后台摆好，录像缺失时直接接上） */
  show(id) {
    this.scene.setFocus(id);
    this.shown = id;
    // 换片期间保持 reel-on（录像压黑再亮起），不让底下的模拟画布在两段录像之间露出来闪一下；确认没有这段录像时才退回模拟
    if (this.reel.ok[id] === false) this.stage.classList.remove("reel-on");
    this.reel.show(id).then((good) => {
      if (this.shown === id) this.stage.classList.toggle("reel-on", good);
    });
  }

  /** 截图检查：跳过换舰黑场，直接从战例开头算起 */
  capture() {
    this.scene.resize();
    this.scene.instant = true;
  }

  /** 播放录像时不跑模拟，只检查音效提示点 */
  frame(dt) {
    if (this.stage.classList.contains("reel-on")) this.reel.tick();
    else this.scene.frame(dt);
  }

  setupPicker() {
    const box = this.$(".ships");
    for (const h of HULLS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "wpn";
      b.dataset.id = h.id;
      b.innerHTML = `<i>${h.size}</i><span>${h.sys}</span><b>${h.name}</b>`;
      b.title = "重演这个战例";
      b.addEventListener("click", () => {
        if (h.id === this.shown) { if (!this.reel.replay()) this.scene.trigger(h.id); }
        else this.show(h.id);
      });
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
    if (e.sound && SOUNDS[e.sound]) this.sound.play(e.sound, e.opts);
  }
}
