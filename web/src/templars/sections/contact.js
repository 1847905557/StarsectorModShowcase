// 「接触 · 舰级识别」一节：
//   · 上半部分（.dossier）：自然滚动的纸面档案，条目触发即完成入场（见 reveal.js）
//   · 下半部分（.aperture-wrap）：从精致画框无缝撑开至全屏的战术实录舞台，稳定驻留，目录切换带错拍编排与播放进度发丝线
import gsap from "gsap";
import { clamp01, window01 } from "../../core/timeline.js";
import { Reel } from "../../core/reel.js";
import { HULLS } from "../gallery/hulls.js";

// 实录的音效提示点（秒，从录像开头算），按 2K 实录逐帧画面校准到 0.05–0.1 秒
const CUES = {
  tem_martyr: [[2.0, "riastrad"], [5.2, "excalCharge"], [7.35, "excalBlast"]],
  tem_jesuit: [[2.0, "schism"], [2.8, "schismHit"]],
  tem_crusader: [[3.5, "aegis"]],
  tem_chevalier: [[2.0, "reach"], [2.2, "lance"]],
  tem_paladin: [[1.6, "holyCharge"], [3.9, "holyGo"]],
  tem_archbishop: [[2.1, "drone"]],
};

// 说明栏文字：冷峻的现代情报书面语（与上方纸面通报错开角度，去除游戏数值提示尾缀）
const CAPTIONS = {
  tem_martyr: { sys: "至死方休", la: "Riastrad",
    line: "短时间内使全舰系统进入极限超载，航速、射程与火力同步跃升；即便战沉，灼燃残骸仍会直扑目标。" },
  tem_jesuit: { sys: "决裂驱动", la: "Schism Drive",
    line: "撕裂空间结构，以相位状态高速穿行敌阵；沿途任何遭其贯穿的舰体都会瞬间蒙受重创。" },
  tem_crusader: { sys: "庇护之盾", la: "Aegis Shield",
    line: "主动关闭武器以换取晶格矩阵超载。无论当前幅能高低，绝大多数来袭火力都会被护盾尽数阻隔。" },
  tem_chevalier: { sys: "神引之触", la: "Divine Reach",
    line: "从推进器抽调能源灌注武器约束场，有效射程立即翻倍，可在常规交火距离之外压制战线。" },
  tem_paladin: { sys: "神圣冲锋", la: "Holy Charge",
    line: "将全舰能源集中于引擎与正面防护发动突击，冲锋期间可大幅抵消动能与能量火力，用以强行突破防线。" },
  tem_archbishop: { sys: "拦截者无人机", la: "Interdictor Drones",
    line: "部署成群抑速无人机封锁周边空域，被其锁定的目标会迅速丧失机动能力，难以脱身。" },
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
  bg: "bg/antioch.webp", hitGlow: "fx/hit_glow.webp", lattice: "lattice/tem_all_lattice.webp",
  exp0: "fx/explosion0.webp", exp1: "fx/explosion1.webp", exp2: "fx/explosion2.webp", ring: "fx/explosion_ring0.webp",
  sq: "fx/particlealpha32sq.webp", lanceFringe: "fx/tem_lancelotfringe.webp", lanceCore: "fx/tem_lancelotcore.webp",
  shield: "fx/shields256.webp", shieldRing: "fx/shields256ring.webp",
  dominator: "ships/dominator.webp", enforcer: "ships/enforcer.webp", tem_drone_interdictor: "ships/tem_drone_interdictor.webp",
};
for (const h of HULLS) IMAGES[h.id] = `ships/${h.id}.webp`;

const FOCUS = HULLS.map((h) => h.id);

const REPLAY_SVG = `<svg class="re-ico" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2.2 6a3.8 3.8 0 1 1 1.1 2.7M2.2 3.1V6h2.9" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="square"/></svg>`;

export class ContactSection {
  constructor(root, images, { sound, reducedMotion }) {
    this.root = root;
    this.$ = (s) => root.querySelector(s);
    this.scrollTarget = this.$(".aperture-wrap");
    this.stage = this.$(".aperture-stage");
    this.frameEl = this.$(".aperture-frame");
    this.reelBar = this.$("[data-ui=reel-bar]");
    this.sound = sound;
    this.reducedMotion = reducedMotion;

    this.scene = null;
    window.addEventListener("resize", () => this.scene?.resize());
    this.reel = new Reel(this.$(".aperture-frame video"), {
      dir: "video/", cues: CUES, order: FOCUS, onCue: (name) => this.sound.play(name),
    });

    this.focus = null;
    this.shown = null;
    this.exp = 0;
    this.ui = 0;
    this.inView = false;
    this.instant = false;

    this.buildBeats();
    this.setupPicker();
    if (images) this.attachImages(images);
    this.select(FOCUS[0], { immediate: true });
  }

  /** 延迟挂载 WebGL 备用推演舞台（动态拆包 Three.js），避免首屏阻塞下载 570 KB JS + 20 张贴图 */
  async attachImages(images) {
    if (this.scene || this._attaching || !images) return;
    this._attaching = true;
    const { GalleryScene } = await import("../gallery/scene.js");
    if (this.scene) return;
    this.scene = new GalleryScene(this.$(".aperture-frame canvas"), images, {
      reducedMotion: this.reducedMotion, floatLayer: this.$(".float-layer"), onEvent: (e) => this.onEvent(e),
    });
    if (this.instant) {
      this.scene.resize();
      this.scene.instant = true;
    }
    if (this.focus) this.scene.setFocus(this.focus);
  }

  /** 视口出现即保持运行，使画框在扩张前就有鲜活的实录画面 */
  get open() { return 1; }

  buildBeats() {
    const box = this.$(".beats");
    for (const id of FOCUS) {
      const c = CAPTIONS[id], h = HULLS.find((x) => x.id === id);
      const el = document.createElement("article");
      el.className = "beat";
      el.dataset.beat = id;
      el.innerHTML = `<div class="code b-line">${h.name} · ${h.title}</div>
        <div class="b-line b-head"><h3>${c.sys}</h3><span class="la">${c.la}</span></div>
        <p class="b-line">${c.line}</p>`;
      box.appendChild(el);
    }
    this.beatEls = [...box.querySelectorAll(".beat")];
  }

  /** 切换舰船：左侧说明栏执行错拍交叉过渡（旧段轻收 → 新段错拍落位），不再瞬闪 */
  select(id, { immediate = false } = {}) {
    if (id === this.focus) return;
    const prevEl = this.beatEls.find((el) => el.dataset.beat === this.focus);
    const nextEl = this.beatEls.find((el) => el.dataset.beat === id);
    this.focus = id;
    this.show(id);
    this.updateCard();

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

  /** p：.aperture-wrap 的 0–1 滚动进度（0–0.22 画框扩张，0.22–0.84 稳定全屏驻留，0.84–1.00 温和收束） */
  apply(p) {
    const pIn = clamp01(p / 0.22);
    const eIn = 1 - Math.pow(1 - pIn, 3);
    const pOut = clamp01((p - 0.84) / 0.16);
    const eOut = pOut * pOut * (3 - 2 * pOut);

    const exp = eIn * (1 - eOut * 0.55);
    const ui = window01(p, 0.13, 0.88, 0.09);
    this.exp = exp;
    this.ui = ui;

    // 画框裁剪与光学推近（收缩态上沿留出顶栏呼吸空间，避免四角框角贴到顶栏发丝线）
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

    this.inView = p >= 0 && p <= 1;
    this.reel.setActive(this.inView);
  }

  show(id) {
    this.scene?.setFocus(id);
    this.shown = id;
    if (this.reel.ok[id] === false) this.stage.classList.remove("reel-on");
    this.reel.show(id).then((good) => {
      if (this.shown === id) this.stage.classList.toggle("reel-on", good);
    });
  }

  capture(params) {
    this.instant = true;
    this.reel.arm();
    this.scene?.resize();
    if (this.scene) this.scene.instant = true;
    const ship = params?.get("ship");
    if (ship && FOCUS.includes(ship)) this.select(ship, { immediate: true });
    else {
      // 确保默认项立刻处于完全可见态
      const cur = this.beatEls.find((el) => el.dataset.beat === this.focus);
      if (cur) {
        cur.classList.add("on");
        gsap.set(cur, { opacity: 1, y: 0 });
        gsap.set(cur.querySelectorAll(".b-line"), { opacity: 1, y: 0 });
      }
    }
  }

  frame(dt) {
    if (this.stage.classList.contains("reel-on")) {
      this.reel.tick();
      if (this.reelBar) {
        const d = this.reel.el.duration || 0;
        const prog = d > 0 ? clamp01(this.reel.el.currentTime / d) : 0;
        this.reelBar.style.transform = `scaleX(${prog.toFixed(4)})`;
      }
    } else {
      this.scene?.frame(dt);
      if (this.reelBar) this.reelBar.style.transform = "scaleX(0)";
    }
  }

  setupPicker() {
    const box = this.$(".ships");
    HULLS.forEach((h, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.id = h.id;
      b.innerHTML = `<i class="idx-badge"><span class="num">${NUM[i]}</span>${REPLAY_SVG}</i><b>${h.name}</b>`;
      b.addEventListener("click", () => {
        if (h.id === this.shown) { if (!this.reel.replay()) this.scene?.trigger(h.id); }
        else this.select(h.id);
      });
      box.appendChild(b);
    });
  }

  updateCard() {
    for (const b of this.$(".ships").children) {
      const on = b.dataset.id === this.focus;
      b.setAttribute("aria-pressed", String(on));
      b.title = on ? "重播实录" : "";
    }
  }

  onEvent(e) {
    if (e.sound && SOUNDS[e.sound]) this.sound.play(e.sound, e.opts);
  }
}
