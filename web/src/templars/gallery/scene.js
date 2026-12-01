// 舰船图鉴：圣殿骑士团各舰级按同一比例排成一列（1 贴图像素 = 1 游戏单位），镜头对准哪艘，哪艘就循环演示自己的舰船系统
import { Engine } from "../engine.js";
import { SYSTEMS } from "./systems.js";

// 数值取自 Templars/data/hulls/ship_data.csv
export const HULLS = [
  { id: "tem_martyr", name: "殉道者", title: "提灯人", size: "护卫舰", hp: 1500, armor: 350, flux: 3750, speed: 150, sys: "至死方休" },
  { id: "tem_jesuit", name: "耶稣士", title: "阐释者", size: "驱逐舰", hp: 2500, armor: 400, flux: 5000, speed: 90, sys: "决裂驱动" },
  { id: "tem_crusader", name: "十字军", title: "卫道士", size: "巡洋舰", hp: 7500, armor: 1000, flux: 10000, speed: 70, sys: "庇护之盾" },
  { id: "tem_chevalier", name: "枪骑士", title: "复仇者", size: "巡洋舰", hp: 12000, armor: 1200, flux: 16000, speed: 60, sys: "神引之触" },
  { id: "tem_paladin", name: "帕拉丁", title: "惩戒者", size: "主力舰", hp: 16000, armor: 1400, flux: 21000, speed: 35, sys: "神圣冲锋" },
  { id: "tem_archbishop", name: "大主教", title: "否决者", size: "主力舰", hp: 25000, armor: 1200, flux: 24000, speed: 50, sys: "拦截者无人机" },
  { id: "tem_teuton", name: "条顿", title: "", size: "战机", hp: 1000, armor: 100, flux: 800, speed: 150, sys: "" },
];
const GAP = 240;

export class GalleryScene extends Engine {
  constructor(canvas, images, opts) {
    super(canvas, images, opts);
    this.byId = {};
    let x = 0, maxH = 0;
    for (const h of HULLS) {
      if (h.id === "tem_teuton") continue;
      const s = this.addShip(images[h.id], h);
      s.enableLattice(this.tex.lattice);
      x += s.w / 2;
      s.homeX = x; s.homeY = 0;
      x += s.w / 2 + GAP;
      maxH = Math.max(maxH, s.h);
      this.byId[h.id] = s;
    }
    // 条顿：大主教的随从，停在它右后方
    const arch = this.byId.tem_archbishop;
    const teuton = this.addShip(images.tem_teuton, HULLS.find((h) => h.id === "tem_teuton"));
    teuton.homeX = arch.homeX + arch.w / 2 + 70; teuton.homeY = -arch.h * 0.3;
    this.byId.tem_teuton = teuton;
    const first = this.ships[0], last = arch;
    this.lineup = { cx: (first.homeX + last.homeX) / 2, height: maxH, width: last.homeX - first.homeX };
    for (const s of this.ships) {
      s.group.position.set(s.homeX, s.homeY, 0);
      s.seed = Math.random() * 100;
    }
    this.focus = null;
    this.systems = {};
    for (const [id, Sys] of Object.entries(SYSTEMS)) if (this.byId[id]) this.systems[id] = new Sys(this, this.byId[id]);
    this.loopAt = 0;
  }

  emit(e) { this.opts.onEvent?.(e); }

  setFocus(id) {
    this.focus = id;
    this.loopAt = this.time + 0.6; // 对准后稍等再演示
  }

  trigger(id) {
    const sys = this.systems[id];
    if (sys && !sys.busy) sys.start();
  }

  update(dt) {
    const still = this.opts.reducedMotion;
    for (const s of this.ships) {
      const sys = this.systems[s.spec.id];
      if (sys?.drives) continue; // 系统接管了位置（冲锋、闪进）
      const t = this.time + s.seed;
      s.group.position.set(s.homeX + (still ? 0 : Math.sin(t * 0.21) * 6), s.homeY + (still ? 0 : Math.sin(t * 0.17) * 5), 0);
      s.group.rotation.z = still ? 0 : Math.sin(t * 0.13) * 0.02;
    }
    for (const sys of Object.values(this.systems)) sys.advance(dt);
    // 对准的那艘循环演示：上一轮结束后隔一段时间再来一次
    const sys = this.systems[this.focus];
    if (sys && !sys.busy && this.time >= this.loopAt) {
      sys.start();
      this.loopAt = Infinity;
    }
    if (sys && sys.busy) this.loopAt = this.time + (sys.rest ?? 1.6);
  }

  drawExtra(g) {
    for (const sys of Object.values(this.systems)) sys.draw?.(g);
  }
}
