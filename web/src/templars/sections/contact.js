// 「接触 · 舰级识别」一节：纸上是舰级条目；纸分开后是六个战例，每艘圣殿舰对一个原版对手演示它的舰船系统
import { window01 } from "../../core/timeline.js";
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

// 说明栏文字：系统名、拉丁名、系统说明。以 mod 的游戏内描述（data/strings/descriptions.csv）为准，只压缩，不加修辞、不列数字
const CAPTIONS = {
  tem_martyr: { sys: "至死方休", la: "Riastrad",
    line: "舰船使自身系统超载，在短时间内大幅提高武器伤害、射程和舰船航速。产生幅能。" },
  tem_jesuit: { sys: "决裂驱动", la: "Schism Drive",
    line: "舰船撕裂空间结构，以相位状态高速穿过物体，并对路径上的目标造成可怕的伤害。产生幅能。" },
  tem_crusader: { sys: "庇护之盾", la: "Aegis Shield",
    line: "使晶格护盾矩阵超载，无视幅能水平大幅提高晶格护盾的效率，并额外抵消大多数来袭伤害。产生幅能并禁用武器系统。" },
  tem_chevalier: { sys: "神引之触", la: "Divine Reach",
    line: "舰船提高武器系统的反应堆供能，使约束场严重超载，有效射程提高至两倍。产生幅能，并从推进器抽走能量。" },
  tem_paladin: { sys: "神圣冲锋", la: "Holy Charge",
    line: "舰船将全部能量导入引擎与防御系统，发动冲锋机动，撕开敌方舰队。冲锋期间抵消大部分来袭的动能伤害和部分能量伤害。产生幅能。" },
  tem_archbishop: { sys: "拦截者无人机", la: "Interdictor Drones",
    line: "部署大量能够消除舰船速度的无人机，将目标锁定在原地。无人机可紧随母舰，或在周围自由游弋。" },
};
const NUM = ["I", "II", "III", "IV", "V", "VI"];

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
// 单位是"屏"。纸面按条数算（每条 ROW 屏）；纸分开后六个战例共用一屏（DEMO），用下方的舰船按钮切换，
// 滚动只负责纸的开合：滚过这一屏纸就合上，接下一节，不必看完每段录像
const FOCUS = HULLS.map((h) => h.id);
const ROWS = 5, ROW = 0.4, DEMO = 1.2;
const R = ROWS * ROW;                 // 纸面读完
const B0 = R + 0.6, B1 = B0 + DEMO;   // 演示屏起止
const TIMELINE = {
  paper: [[0, 0], [R, 0], [R + 0.5, 1], [B1, 1], [B1 + 0.35, 0], [B1 + 0.5, 0]],
  sheets: [["a", -1, R + 0.05, 0, R - 0.3]],
  beats: [], // 说明栏跟着当前选中的舰走，不跟滚动走，见 paintBeats()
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

  /** 说明栏：每个战例一段——舰名、系统名、一两句讲清这个系统意味着什么。不列数字 */
  buildBeats() {
    const box = this.$(".beats");
    for (const id of FOCUS) {
      const c = CAPTIONS[id], h = HULLS.find((x) => x.id === id);
      const el = document.createElement("article");
      el.className = "beat";
      el.dataset.beat = id;
      el.innerHTML = `<div class="code">${h.name}</div><h3>${c.sys}</h3><span class="la">${c.la}</span>
        <p>${c.line}</p><p class="hint">再次点击当前舰名可重播。</p>`;
      box.appendChild(el);
    }
    // 说明栏由这一节自己按选中的舰显示，不交给 Section 按滚动区间处理
    this.beatEls = [...box.querySelectorAll(".beat")];
    this.section.beats = [];
  }

  /** 只显示当前选中那艘的说明，整体随演示屏的出现程度 k 淡入淡出 */
  paintBeats() {
    for (const el of this.beatEls) {
      const v = el.dataset.beat === this.focus ? this.k : 0;
      el.style.opacity = v;
      el.style.transform = `translateY(${(1 - v) * 24}px)`;
      el.classList.toggle("on", v > 0.5);
    }
  }

  /** 切到某艘舰：按钮点击和第一次进入演示屏都走这里 */
  select(id) {
    if (id === this.focus) return;
    this.focus = id;
    this.show(id);
    this.updateCard();
    this.paintBeats();
  }

  apply(p) {
    this.section.apply(p);
    const s = this.section.s;
    // 第一次滚到演示屏时默认选第一艘；之后换舰只靠点击
    if (!this.focus && s >= B0 - 0.4) this.select(FOCUS[0]);
    this.k = window01(s, B0, B1, 0.2);
    this.paintBeats();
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
    HULLS.forEach((h, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.id = h.id;
      b.innerHTML = `<i>${NUM[i]}</i><b>${h.name}</b>`;
      b.addEventListener("click", () => {
        if (h.id === this.shown) { if (!this.reel.replay()) this.scene.trigger(h.id); }
        else this.select(h.id);
      });
      box.appendChild(b);
    });
  }

  updateCard() {
    // 只同步目录里当前舰的标记
    for (const b of this.$(".ships").children) b.setAttribute("aria-pressed", String(b.dataset.id === this.focus));
  }

  onEvent(e) {
    if (e.sound && SOUNDS[e.sound]) this.sound.play(e.sound, e.opts);
  }
}
