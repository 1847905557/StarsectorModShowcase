// 六个战例：每艘圣殿舰配一个原版对手，按「对峙 → 发动 → 结果」演一遍。
// 系统的数值与特效仍取自 systems.js（逐项对照 TEM_*Stats.java）；这里只编排谁在哪、何时发动、镜头框住什么。
// 每个战例 = 若干段 beat：{ t: 持续秒, cam: 镜头框住的点与留白, run(dt, k) 每帧, enter() 进入时 }。
import { rand } from "../lattice/fx.js";
import { C, Debris, Foe, hullSparks } from "./arena.js";

const deg = (d) => (d * Math.PI) / 180;
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);

/** 原版对手：贴图与数值取自 starsector-core（ship_data.csv、*.ship） */
export const FOES = {
  dominator: { hp: 14000, flux: 10000, dissipation: 500, shield: { radius: 170, arc: 150, center: [0, 10] } },
  enforcer: { hp: 6000, flux: 4000, dissipation: 200, shield: { radius: 96, arc: 150 } },
};

class Vignette {
  constructor(scene, hero, foeShip, foeSpec) {
    this.scene = scene;
    this.hero = hero;
    this.foeShip = foeShip;
    this.foe = foeShip ? new Foe(scene, foeShip, foeSpec) : null;
    this.debris = new Debris(scene);
    this.beats = [];
    this.i = 0; this.t = 0;
    this.caption = "";
  }

  /** 摆位：英雄在左下，对手在右上，相对一个场地原点（各战例在世界里各占一块，互不干扰） */
  place(ship, x, y, facingDeg) {
    ship.group.position.set(this.ox + x, this.oy + y, 0);
    ship.group.rotation.z = deg(facingDeg - 90);
    ship.group.visible = true;
    ship.hull.material.opacity = 1;
  }

  start() {
    this.i = 0; this.t = 0;
    this.debris.clear();
    this.setup();
    this.beats[0].enter?.();
  }

  get beat() { return this.beats[this.i]; }
  get done() { return this.i >= this.beats.length; }

  advance(dt) {
    if (this.done) return;
    this.t += dt;
    const b = this.beat;
    b.run?.(dt, Math.min(1, this.t / b.t));
    this.foe?.update(dt);
    this.debris.update(dt);
    if (this.t >= b.t) {
      this.i++; this.t = 0;
      if (!this.done) this.beat.enter?.();
    }
  }

  /** 镜头：beat 给出要框住的点（世界坐标）与边距；没有就框住英雄与对手 */
  frame() {
    const b = this.beat ?? this.beats[this.beats.length - 1];
    const pts = (b.cam ?? (() => [this.hero, this.foeShip].filter(Boolean).map((s) => [s.x, s.y])))();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { x0, x1, y0, y1, pad: b.pad ?? 260 };
  }
}
/** 殉道者 vs 统治者：至死方休冲近开火 → 被击毁 → 圣剑核心过载（带 tem_deadly_explosion：电弧转红、残骸带着冲势撞向敌舰）→ 爆炸
 *  爆炸（TEM_ExcaliburDriveExplosion，powerLevel 2，护卫舰）：蓄力 √(2/2) × 2.2 = 2.2 秒；
 *    作用半径 √2 × √84.5 × 90 ≈ 1170；对敌 动能 2 × 3 × √3750 ≈ 367、EMP ≈ 980、硬幅能 2 × 12 × √3750 ≈ 1470；碎成 5 块。 */
class MartyrVignette extends Vignette {
  constructor(scene, hero, foeShip) {
    super(scene, hero, foeShip, FOES.dominator);
    this.caption = { name: "殉道者 · 至死方休", line: "伤害、射程、航速 +50%。被摧毁时圣剑核心过载爆炸", nums: "爆炸半径 1170 · 硬幅能 1470 · 动能 367" };
    this.sys = scene.systems.tem_martyr;
    const sc = scene, H = hero;
    const merced = { damage: 60, speed: 800, color: C(246, 238, 139) }; // tem_merced：能量 60 × 4 连发
    const fireAt = (mult) => {
      const [tx, ty] = this.foeShip.randomPoint();
      const [mx, my] = H.toWorld(0, H.h * 0.4);
      sc.fireShot({ ...merced, damage: merced.damage * mult }, mx, my, tx, ty, this.foeShip, (x, y) => this.onShot(x, y, merced.damage * mult));
    };
    this.beats = [
      { t: 1.4, enter: () => {}, run: () => {} },
      { t: 3.2, enter: () => { this.sys.start(); this.burst = 0; sc.emit({ sound: "riastrad" }); },
        run: (dt) => {
          // 鲁莽 AI：贴近敌舰并持续开火；航速 150 × 1.5
          const [fx, fy] = [this.foeShip.x, this.foeShip.y], d = Math.hypot(fx - H.x, fy - H.y);
          if (d > 380) { H.group.position.x += ((fx - H.x) / d) * 225 * dt; H.group.position.y += ((fy - H.y) / d) * 225 * dt; }
          this.burst += dt;
          if (this.burst > 0.12) { this.burst = 0; fireAt(1.5); }
        } },
      { t: 0.8, enter: () => this.kill(), run: (dt) => this.drift(dt) },
      { t: 2.2, enter: () => { sc.emit({ sound: "excalCharge", opts: { volume: 1.2 } }); this.charge = 0; },
        run: (dt, k) => { this.drift(dt); this.charging(dt, k); }, pad: 380 },
      { t: 0.1, enter: () => this.explode(), run: () => {}, pad: 520 },
      { t: 2.6, run: () => {}, pad: 520 },
    ];
  }

  setup() {
    this.ox = 0; this.oy = 0;
    this.place(this.hero, -560, -260, 25);
    this.place(this.foeShip, 420, 160, 205);
    this.hero.hull.material.color.setRGB(1, 1, 1);
    this.foe.reset();
    this.v = [0, 0];
  }

  onShot(x, y, dmg) {
    if (this.foe.shield.covers(x, y)) { this.foe.shieldHit(dmg); this.scene.particles.add(x, y, 0, 0, 26, 0.18, C(255, 200, 200), 0.8); }
    else hullSparks(this.scene, x, y, dmg);
  }

  /** 统治者一轮齐射，殉道者被击毁：舰体压暗成残骸，保留冲势 */
  kill() {
    const sc = this.scene, H = this.hero;
    for (let i = 0; i < 5; i++) {
      const [tx, ty] = H.randomPoint();
      sc.fireShot({ damage: 400, speed: 1400, color: C(255, 140, 80) }, this.foeShip.x, this.foeShip.y, tx, ty, H, (x, y) => hullSparks(sc, x, y, 400));
    }
    const d = Math.hypot(this.foeShip.x - H.x, this.foeShip.y - H.y);
    this.v = [((this.foeShip.x - H.x) / d) * 150, ((this.foeShip.y - H.y) / d) * 150];
    setTimeout(() => H.hull.material.color.setRGB(0.42, 0.38, 0.36), 250);
  }

  drift(dt) {
    const H = this.hero;
    H.group.position.x += this.v[0] * dt;
    H.group.position.y += this.v[1] * dt;
    H.group.rotation.z += dt * 0.6;
  }

  /** 蓄力：粒子向外甩出 (50,200,255)；电弧 (255,75,50,100)/(255,100,75,150)——致命爆炸的红色 */
  charging(dt, k) {
    const sc = this.scene, H = this.hero, sr = H.effectiveRadius, R = H.spec.collisionRadius;
    for (let i = 0; i <= Math.floor(2 * dt * R * 0.5 * 8); i++) {
      const a = rand(0, Math.PI * 2), r = 0.5 * sr * rand(0.6, 1.2), sp = sr * 3;
      sc.particles.add(H.x + Math.cos(a) * r, H.y + Math.sin(a) * r, Math.cos(a) * sp + this.v[0], Math.sin(a) * sp + this.v[1],
        10 * Math.SQRT2, 2.2 / 3, C(50, 200, 255), 1);
    }
    if (Math.random() < dt * 30) {
      const a = rand(0, Math.PI * 2), r = sr * rand(1, 2) * 1.5 * k;
      const [bx, by] = H.randomPoint();
      sc.arcs.add(bx, by, H.x + Math.cos(a) * r, H.y + Math.sin(a) * r, 2 * (k * 20 + 10), 0.12, C(255, 75, 50, 100), C(255, 100, 75, 150));
    }
    H.hull.material.color.setRGB(0.42 + k * 0.5, 0.38 + k * 0.5, 0.36 + k * 0.6);
  }

  explode() {
    const sc = this.scene, H = this.hero, x = H.x, y = H.y, area = 1170, pitch = 1;
    for (let i = 0; i <= 2 * Math.sqrt(84.5) * 2; i++) {
      const a = rand(0, Math.PI * 2), d = rand(area * 0.3, area * 0.6);
      const pts = [0, 1, 2, 3].map((j) => { const aj = a + deg(rand(0, 45)) * (j / 3); return [x + Math.cos(aj) * d, y + Math.sin(aj) * d]; });
      sc.arcs.addPath(pts, 2 * 20, 0.2, C(65, 205, 255), C(200, 255, 255));
    }
    for (let i = 0; i <= 2 * 84.5; i++) {
      const a = rand(0, Math.PI * 2), r = rand(0, H.effectiveRadius), sp = H.effectiveRadius * rand(1, 5) * 3;
      sc.particles.add(x + Math.cos(a) * r, y + Math.sin(a) * r, Math.cos(a) * sp, Math.sin(a) * sp, 15 * Math.SQRT2, Math.SQRT2, C(65, 205, 255), 1);
    }
    sc.spawnExplosion(x, y, C(50, 150, 255, 150), area / 1.5, 2.2 * 1.5);
    sc.sprites.add("glow", { x, y, size: area * 2, out: Math.sqrt(2.2), color: C(65, 205, 255), alpha: 150 / 255 });
    sc.sprites.add("flare", { x, y, w: 80 * 15, h: 80 * 2.5, full: 0.4, out: 0.2, color: C(50, 200, 255), flicker: 0.5 });
    sc.sprites.add("flare", { x, y, w: 80 * 12, h: 80 * 0.8, full: 0.4, out: 0.2, color: C(255, 255, 255), flicker: 0.5 });
    sc.addDistortion(x, y, area * 0.5, area * 0.0005, 0.5, 0.45, 0, 0.45);
    if (!sc.opts.reducedMotion) sc.shake = 0.8;
    sc.emit({ sound: "excalBlast", opts: { pitch } });
    H.group.visible = false;
    this.debris.burst(H, 5, 260);
    // 对统治者：动能 367 落在面向的护盾上；硬幅能 1470；推力 2 × 5 × √3750 ≈ 612
    const F = this.foeShip;
    if (this.foe.shield.covers(x + (F.x - x) * 0.5, y + (F.y - y) * 0.5)) this.foe.shieldHit(367);
    this.foe.flux = Math.min(this.foe.max.flux, this.foe.flux + 1470);
    sc.floatText("+1470 硬幅能", F.x, F.y + 120, "flux");
    sc.floatText("367", F.x - 60, F.y, "hull");
  }
}

/** 耶稣士 vs 执法者：决裂驱动相位冲刺，从执法者中间穿过
 *  冲刺中每 0.033 秒，对碰撞半径（100）内的舰船造成 0.033 × 5000 ≈ 165 能量伤害与 330 EMP，并在舰身处闪一团 (150,255,255) 光。 */
class JesuitVignette extends Vignette {
  constructor(scene, hero, foeShip) {
    super(scene, hero, foeShip, FOES.enforcer);
    this.caption = { name: "耶稣士 · 决裂驱动", line: "相位化冲刺，穿过敌舰时持续造成能量伤害", nums: "最高 1200 · 每 0.033 秒 165 能量 + 330 EMP" };
    this.sys = scene.systems.tem_jesuit;
    this.sys.noReturn = true;
    this.beats = [
      { t: 1.4 },
      { t: 1.9, enter: () => { this.sys.start(); this.tick = 0; this.total = 0; scene.emit({ sound: "schism" }); },
        run: (dt) => this.contact(dt), cam: () => [[this.hero.x, this.hero.y], [this.foeShip.x, this.foeShip.y]] },
      { t: 2.4, enter: () => scene.floatText(`${Math.round(this.total)} 能量`, this.foeShip.x, this.foeShip.y + 90, "hull") },
    ];
  }

  setup() {
    this.ox = 6000; this.oy = 0;
    this.place(this.hero, -760, 0, 0);
    this.place(this.foeShip, 20, 10, 180);
    this.foe.reset();
    this.foe.shield.level = 1;
  }

  contact(dt) {
    const sc = this.scene, H = this.hero, F = this.foeShip;
    if (this.sys.state !== "active") return;
    this.tick += dt;
    while (this.tick >= 0.033) {
      this.tick -= 0.033;
      if (Math.hypot(F.x - H.x, F.y - H.y) > H.spec.collisionRadius + 60) continue;
      this.total += 165;
      const [px, py] = F.randomPoint();
      hullSparks(sc, px, py, 165, C(150, 255, 255));
      sc.sprites.add("glow", { x: H.x, y: H.y, size: H.effectiveRadius * 3, brightness: 0.2, out: 0.5, color: C(150, 255, 255) });
      sc.emit({ sound: "schismHit", opts: { pitch: 1 + Math.random(), minGap: 0.06 } });
    }
  }
}

/** 十字军：被一艘统治者、一艘执法者集火。先硬吃，再开庇护之盾，对比透过晶格的伤害 */
class CrusaderVignette extends Vignette {
  constructor(scene, hero, foeShips) {
    super(scene, hero, null);
    this.foes = foeShips;
    this.caption = { name: "十字军 · 庇护之盾", line: "晶格整片亮起；透过晶格的伤害再降 90%", nums: "持续 3 秒 · 2 次充能" };
    this.sys = scene.systems.tem_crusader;
    const all = () => [[hero.x, hero.y], ...this.foes.map((f) => [f.x, f.y])];
    this.beats = [
      { t: 3, cam: all, enter: () => { this.sys.firing = true; } },
      { t: 3.6, cam: all, enter: () => { this.sys.start(); scene.emit({ sound: "aegis" }); } },
      { t: 1.4, cam: all, enter: () => { this.sys.firing = false; } },
    ];
  }

  setup() {
    this.ox = 12000; this.oy = 0;
    this.place(this.hero, -300, 0, 0);
    this.place(this.foes[0], 620, 260, 200);
    this.place(this.foes[1], 560, -300, 160);
    this.sys.sources = this.foes;
  }
}
/** 枪骑士 vs 统治者：统治者停在 1400 外（兰斯洛特之矛本来射程 800 够不着）。开神引之触，射程翻倍到 1600，熔穿护盾。
 *  37000 伤害/秒 × (1 + 汇聚)：统治者 10000 幅能的护盾在 0.3 秒内过载，之后打在船体上。 */
class ChevalierVignette extends Vignette {
  constructor(scene, hero, foeShip) {
    super(scene, hero, foeShip, FOES.dominator);
    this.caption = { name: "枪骑士 · 神引之触", line: "武器射程 +100%；舰艏的兰斯洛特之矛持续开火 2 秒汇聚，伤害翻倍", nums: "射程 800 → 1600 · 37000 伤害/秒" };
    this.sys = scene.systems.tem_chevalier;
    this.beats = [
      { t: 1.6, enter: () => { this.showRange(800); } },
      { t: 4.6, enter: () => { this.showRange(1600); this.sys.start(); this.sys.target = this; scene.emit({ sound: "reach" }); } },
      { t: 1.8, enter: () => { this.sys.target = null; this.showRange(0); } },
    ];
  }

  setup() {
    this.ox = 18000; this.oy = 0;
    this.place(this.hero, -700, 0, 0 + 90 - 90);
    this.hero.group.rotation.z = deg(-90); // 舰首朝右
    this.place(this.foeShip, 700, 0, 180);
    this.foe.reset();
  }

  /** 射程圈：从炮口画一道弧，标出射程 */
  showRange(r) { this.scene.rangeRing = r ? { ship: this.hero, r } : null; }

  /** 光束打到统治者：先打护盾，过载后打船体 */
  beamHit(dps, dt, x, y) {
    if (this.foe.shield.covers(x, y)) { this.foe.shieldHit(dps * dt); return "shield"; }
    this.foe.hp = Math.max(0, this.foe.hp - dps * dt * 0.15); // 装甲与结构的折算从简
    return "hull";
  }
}

/** 帕拉丁 vs 两艘执法者：蓄力 2 秒，冲锋穿过它们之间，把两侧推开（500 范围内，力按侧后夹角递减） */
class PaladinVignette extends Vignette {
  constructor(scene, hero, foeShips) {
    super(scene, hero, null);
    this.foes = foeShips;
    this.caption = { name: "帕拉丁 · 神圣冲锋", line: "蓄力 2 秒后冲锋；冲锋中动能伤害 −75%、能量伤害 −25%，并推开沿途舰船", nums: "航速 35 → 237.5 · 推开半径 500" };
    this.sys = scene.systems.tem_paladin;
    this.sys.noReturn = true;
    const all = () => [[hero.x, hero.y], ...this.foes.map((f) => [f.x, f.y])];
    this.beats = [
      { t: 1.2, cam: all },
      { t: 5.2, cam: all, enter: () => { this.sys.start(); this.sys.pushTargets = this.foes; scene.emit({ sound: "holyCharge" }); } },
      { t: 1.6, cam: all },
    ];
  }

  setup() {
    this.ox = 24000; this.oy = 0;
    // 冲锋 2.5 秒约走 550：两艘执法者夹在冲锋路线两侧 400 处
    this.place(this.hero, -420, 0, 0);
    this.hero.group.rotation.z = deg(-90);
    this.place(this.foes[0], 40, 200, 180);
    this.place(this.foes[1], 120, -210, 180);
    for (const f of this.foes) f.vx = f.vy = f.spin = 0;
  }
}

/** 大主教 vs 统治者：放出 9 架拦截者无人机，用拦截者光束把正在逼近的统治者钉住
 *  拦截者光束（TEM_InterdictorBeamEffect）：每秒按 40000 ÷ 质量 抵消目标速度、3000000 ÷ (质量 × 半径) 抵消角速度；
 *    统治者质量 2250：每架每秒约 −17.8 速度。颜色 外缘 (100,125,150,150)、芯 (75,150,175)，宽 10，射程 800。 */
class ArchbishopVignette extends Vignette {
  constructor(scene, hero, foeShip) {
    super(scene, hero, foeShip, FOES.dominator);
    this.caption = { name: "大主教 · 拦截者无人机", line: "九架无人机环绕护航，以拦截者光束抵消目标的速度与转向", nums: "9 架 · 每 0.5 秒放出一架 · 射程 800" };
    this.sys = scene.systems.tem_archbishop;
    this.beats = [
      { t: 1, enter: () => { this.foeV = 60; } , run: (dt) => this.advanceFoe(dt) },
      { t: 6.5, enter: () => { this.sys.start(); this.sys.target = this.foeShip; scene.emit({ sound: "drone" }); }, run: (dt) => this.advanceFoe(dt), pad: 380 },
      { t: 1.4, enter: () => { this.sys.target = null; }, run: (dt) => this.advanceFoe(dt), pad: 380 },
    ];
  }

  setup() {
    this.ox = 30000; this.oy = 0;
    this.place(this.hero, -420, -120, 30);
    this.place(this.foeShip, 900, 380, 205);
    this.foe.reset();
  }

  /** 统治者朝大主教逼近（航速 30 原版太慢，演示里加到 60）；被光束命中时速度按公式抵消 */
  advanceFoe(dt) {
    const F = this.foeShip, beams = this.sys.beamsOn?.() ?? 0;
    this.foeV = Math.max(0, this.foeV + (beams ? -beams * (40000 / 2250) * dt : 20 * dt));
    this.foeV = Math.min(this.foeV, 60);
    const f = F.facing;
    F.group.position.x += Math.cos(f) * this.foeV * dt;
    F.group.position.y += Math.sin(f) * this.foeV * dt;
    this.scene.foeSpeed = this.foeV;
  }
}

export function buildVignettes(scene, ships, foes) {
  return {
    tem_martyr: new MartyrVignette(scene, ships.tem_martyr, foes.dominatorA),
    tem_jesuit: new JesuitVignette(scene, ships.tem_jesuit, foes.enforcerA),
    tem_crusader: new CrusaderVignette(scene, ships.tem_crusader, [foes.dominatorB, foes.enforcerB]),
    tem_chevalier: new ChevalierVignette(scene, ships.tem_chevalier, foes.dominatorC),
    tem_paladin: new PaladinVignette(scene, ships.tem_paladin, [foes.enforcerC, foes.enforcerD]),
    tem_archbishop: new ArchbishopVignette(scene, ships.tem_archbishop, foes.dominatorD),
  };
}

export { ease, lerp };
