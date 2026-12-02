// 「交火」一节：纸上是四件大型武器的条目；纸分开后一屏演示，左上目录切换四段帕拉丁的实机录像
import { window01 } from "../../core/timeline.js";
import { Reel } from "../gallery/reel.js";
import { Section } from "../section.js";

// 说明栏文字：武器名、拉丁名、说明。以 mod 的游戏内描述（data/strings/descriptions.csv、weapon_data.csv）为准，只压缩，不加修辞、不列数字
const ARMS = [
  { id: "tem_juger", name: "审判重炮", la: "Juger",
    line: "以效率换取纯粹威力，发射极其强大的能量球，并向附近敌对物体释放电弧。放电的总功率存在上限，附近目标越多，打击单一目标的效果就越弱。" },
  { id: "tem_joyeuse", name: "欢乐颂分形激光", la: "Joyeuse",
    line: "分形能量弹会在飞行中随机分裂，产生更多伤害相同的分形弹体。开火时存在误伤友军的危险，但输出火力足以令其他武器黯然失色。" },
  { id: "tem_roland", name: "罗兰系统", la: "Roland",
    line: "投送光辉王剑 SRM 弹包，以压倒性的远程威力令人闻风丧胆。人们几乎不了解它的工作原理，但它在战场上的毁灭效果已有充分记录。" },
  { id: "tem_arondight", name: "无毁湖光轨道加速器", la: "Arondight",
    line: "动能武器之王。巨型轨道弹贯穿舰体，并沿途摧毁反应堆与系统。它无疑是圣殿骑士团最具毁灭性的武器。" },
];
const NUM = ["I", "II", "III", "IV"];

// 录像暂不配音效提示点
const CUES = {};
export const SOUNDS = {};
export const IMAGES = {};

// 单位是"屏"。纸面按条数算（报头 + 四条，每条 ROW 屏）；纸分开后四件武器共用一屏，用左上的目录切换；滚动只管纸的开合
const ROWS = 5, ROW = 0.4, DEMO = 1.2;
const R = ROWS * ROW;
const B0 = R + 0.6, B1 = B0 + DEMO;
const TIMELINE = {
  paper: [[0, 0], [R, 0], [R + 0.5, 1], [B1, 1], [B1 + 0.35, 0], [B1 + 0.5, 0]],
  sheets: [["a", -1, R + 0.05, 0, R - 0.3]],
  beats: [], // 说明栏跟着当前选中的武器走，见 paintBeats()
};

export class EngageSection {
  constructor(root, images, { sound }) {
    this.root = root;
    this.$ = (s) => root.querySelector(s);
    this.section = new Section(root, TIMELINE);
    this.sound = sound;
    this.reel = new Reel(this.$(".stage video"), { dir: "video/", cues: CUES, onCue: (name) => this.sound.play(name) });
    this.focus = null;
    this.k = 0;
    this.buildBeats();
    this.setupPicker();
  }

  get open() { return this.section.open; }

  buildBeats() {
    const box = this.$(".beats");
    for (const a of ARMS) {
      const el = document.createElement("article");
      el.className = "beat";
      el.dataset.beat = a.id;
      el.innerHTML = `<div class="code">帕拉丁 · 大型槽位</div><h3>${a.name}</h3><span class="la">${a.la}</span>
        <p>${a.line}</p><p class="hint">再次点击当前武器名可重播。</p>`;
      box.appendChild(el);
    }
    this.beatEls = [...box.querySelectorAll(".beat")];
    this.section.beats = [];
  }

  paintBeats() {
    for (const el of this.beatEls) {
      const v = el.dataset.beat === this.focus ? this.k : 0;
      el.style.opacity = v;
      el.style.transform = `translateY(${(1 - v) * 24}px)`;
      el.classList.toggle("on", v > 0.5);
    }
  }

  setupPicker() {
    const box = this.$(".arms");
    ARMS.forEach((a, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.id = a.id;
      b.innerHTML = `<i>${NUM[i]}</i><b>${a.name}</b>`;
      b.addEventListener("click", () => { if (a.id === this.focus) this.reel.replay(); else this.select(a.id); });
      box.appendChild(b);
    });
  }

  select(id) {
    if (id === this.focus) return;
    this.focus = id;
    for (const b of this.$(".arms").children) b.setAttribute("aria-pressed", String(b.dataset.id === id));
    this.reel.show(id);
    this.paintBeats();
  }

  apply(p) {
    this.section.apply(p);
    const s = this.section.s;
    if (!this.focus && s >= B0 - 0.4) this.select(ARMS[0].id);
    this.k = window01(s, B0, B1, 0.2);
    this.paintBeats();
    this.reel.setActive(this.open > 0.002 && p > 0 && p < 1);
  }

  capture() {}

  frame() { this.reel.tick(); }
}
