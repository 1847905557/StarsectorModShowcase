// 晶格护盾与亚瑟之盾的数值模拟：常数和公式取自 Templars 源码
//   src/data/scripts/hullmods/TEM_LatticeShield.java
//   src/data/scripts/visual/TEM_LatticeShieldCollector.java
//   src/data/scripts/shipsystems/TEM_PriwenBurstStats.java
// 舰船取十字军（巡洋舰，ship_data.csv）。装甲按原版的装甲格分摊；格子大小与结构伤害的换算是近似。

export const LATTICE = {
  FULL_REDUCTION: 0.95,
  CRITICAL_REDUCTION: 0.5,
  WARNING_THRESHOLD: 0.45,
  CRITICAL_THRESHOLD: 0.6,
  EMPTY_THRESHOLD: 0.75,
};

export const CRUSADER = {
  name: "十字军",
  hp: 7500,
  armor: 1000,
  maxFlux: 10000,
  dissipation: 350,
  fluxPerDamage: 1, // 巡洋舰
  hardDissipationRate: 0.3, // 巡洋舰
  priwenVulnerability: 5, // 巡洋舰，秒
  collisionRadius: 109.877205,
  width: 187, // 贴图尺寸
  height: 234,
  pitch: 0.825,
};

// 原版武器（starsector-core/data/weapons/weapon_data.csv）
export const WEAPONS = [
  { id: "hveldriver", type: "KINETIC", name: "Hypervelocity Driver", damage: 275, speed: 1000 },
  { id: "gauss", type: "KINETIC", name: "Gauss Cannon", damage: 700, speed: 1200 },
  { id: "heavymauler", type: "HIGH_EXPLOSIVE", name: "Heavy Mauler", damage: 200, speed: 900 },
  { id: "hellbore", type: "HIGH_EXPLOSIVE", name: "Hellbore Cannon", damage: 750, speed: 500 },
  { id: "heavyblaster", type: "ENERGY", name: "Heavy Blaster", damage: 500, speed: 1000 },
];

export const TYPE_LABEL = { KINETIC: "动能", HIGH_EXPLOSIVE: "高爆", ENERGY: "能量", FRAGMENTATION: "破片" };
const ARMOR_MULT = { KINETIC: 0.5, HIGH_EXPLOSIVE: 2, ENERGY: 1, FRAGMENTATION: 0.25 };
const VISUAL_MULT = { KINETIC: 1.25, HIGH_EXPLOSIVE: 0.9, ENERGY: 1, FRAGMENTATION: 0.63 };
const SOUND_MULT = { KINETIC: 1.5, HIGH_EXPLOSIVE: 0.67, ENERGY: 1, FRAGMENTATION: 0.4 };
const MAX_ARMOR_REDUCTION = 0.85;
const MIN_ARMOR_FRACTION = 0.05;
const ARMOR_CELL = 15; // 装甲格边长（游戏单位），近似值

export class LatticeSim {
  constructor(ship = CRUSADER) {
    this.ship = ship;
    this.events = []; // 本帧发生的事件：{type, ...}，渲染与音效读取后清空
    this.reset();
  }

  reset() {
    this.flux = 0; // 晶格吸收产生的全是硬幅能
    this.hull = this.ship.hp;
    // 装甲格：按原版做法，每格装甲 = 装甲值 / 15，命中点周围 5×5（去四角）的加权和等于完整装甲值
    const s = this.ship;
    this.gw = Math.ceil(s.width / ARMOR_CELL);
    this.gh = Math.ceil(s.height / ARMOR_CELL);
    this.grid = new Float32Array(this.gw * this.gh).fill(s.armor / 15);
    this.offlineTimer = -1;
    this.glow = 0.3;
    this.reduction = LATTICE.FULL_REDUCTION;
    this.priwen = { state: "idle", power: 0, t: 0, chargeTime: 0, sinceEnd: -1 };
    this.destroyed = false;
  }

  get fluxLevel() { return this.flux / this.ship.maxFlux; }

  /** TEM_LatticeShield.getArmorLevel()：所有装甲格的平均剩余比例 */
  get armorLevel() {
    let sum = 0;
    for (const v of this.grid) sum += v;
    return sum / (this.grid.length * (this.ship.armor / 15));
  }

  /** 命中点所在的装甲格与周围格（权重：内圈 3×3 为 1，外圈为 0.5，去掉四角） */
  armorCells(point) {
    const cx = Math.floor((point.x + this.ship.width / 2) / ARMOR_CELL);
    const cy = Math.floor((this.ship.height / 2 - point.y) / ARMOR_CELL);
    const cells = [];
    for (let x = -2; x <= 2; x++) {
      for (let y = -2; y <= 2; y++) {
        if ((x === -2 || x === 2) && (y === -2 || y === 2)) continue;
        const gx = cx + x, gy = cy + y;
        if (gx < 0 || gy < 0 || gx >= this.gw || gy >= this.gh) continue;
        cells.push([gy * this.gw + gx, x >= -1 && x <= 1 && y >= -1 && y <= 1 ? 1 : 0.5]);
      }
    }
    return cells;
  }

  localArmor(point) {
    let armor = 0;
    for (const [i, w] of this.armorCells(point)) armor += this.grid[i] * w;
    return Math.max(armor, this.ship.armor * MIN_ARMOR_FRACTION);
  }

  priwenVulnerable() {
    const p = this.priwen;
    if (p.state === "charging") return false;
    return p.sinceEnd >= 0 && p.sinceEnd <= this.vulnerabilityTime(p.power);
  }

  vulnerabilityTime(power) { return (this.ship.priwenVulnerability * (power + 0.5)) / 1.5; }

  /** TEM_LatticeShield.getCurrentDamageReduction() */
  currentReduction() {
    const fl = this.fluxLevel;
    if (fl >= LATTICE.EMPTY_THRESHOLD || this.priwenVulnerable() || this.offlineTimer >= 0) return 0;
    const { FULL_REDUCTION: full, CRITICAL_REDUCTION: crit, EMPTY_THRESHOLD: empty } = LATTICE;
    return full - (fl * (full - crit)) / empty;
  }

  /** 状态：standby / warning / critical / offline */
  status() {
    if (this.reduction <= 0) return "offline";
    const fl = this.fluxLevel;
    if (fl > LATTICE.CRITICAL_THRESHOLD) return "critical";
    if (fl > LATTICE.WARNING_THRESHOLD) return "warning";
    return "standby";
  }

  armorReduction(type, damage, point) {
    const armor = this.localArmor(point);
    const hitStrength = Math.max(damage * ARMOR_MULT[type], 1);
    return Math.min(armor / (armor + hitStrength), MAX_ARMOR_REDUCTION);
  }

  /** 打到船体上的伤害：按装甲格分摊，装甲不足的部分落到结构上（原版伤害模型的简化） */
  applyHullDamage(type, damage, point) {
    if (damage <= 0 || this.destroyed) return 0;
    const mult = ARMOR_MULT[type];
    const dealt = damage * (1 - this.armorReduction(type, damage, point));
    let toArmor = 0, overflow = 0;
    for (const [i, w] of this.armorCells(point)) {
      const share = (dealt * mult * w) / 15;
      const take = Math.min(this.grid[i], share);
      this.grid[i] -= take;
      toArmor += take;
      overflow += (share - take) / mult;
    }
    const toHull = Math.min(this.hull, overflow);
    this.hull -= toHull;
    if (this.hull <= 0 && !this.destroyed) {
      this.destroyed = true;
      this.events.push({ type: "destroyed" });
    }
    return toArmor + toHull;
  }

  /** 一发命中。point 为舰体局部坐标（游戏单位）。返回本发的结算结果 */
  hit(weapon, point) {
    const { type, damage } = weapon;
    if (this.destroyed) return null;
    const r = this.currentReduction();
    this.reduction = r;
    const out = { weapon, point, reduction: r, absorbed: 0, flux: 0, passed: damage, hullDamage: 0 };

    if (r > 0) {
      // getBaseDamageMult()
      let mult = 1 - r;
      const armor = this.armorLevel;
      if (type === "HIGH_EXPLOSIVE") mult *= 0.333 / (1 + armor * 2);
      else if (type === "KINETIC") mult *= 2.5 * (1 + armor * 1.5);
      const absorbed = damage * (1 - mult);
      out.passed = damage * mult;
      if (absorbed > 0) {
        const flux = absorbed * this.ship.fluxPerDamage * (1 - this.armorReduction(type, damage, point));
        this.flux = Math.min(this.ship.maxFlux, this.flux + flux);
        this.glow += Math.sqrt(absorbed / 10) / (this.ship.maxFlux * 0.001);
        out.absorbed = absorbed;
        out.flux = flux;
      }
    }
    out.hullDamage = this.applyHullDamage(type, out.passed, point);

    // TEM_LatticeShieldCollector：视觉与音效
    const vis = damage * VISUAL_MULT[type] * 0.25;
    if (r > 0 && vis > 25) {
      out.visual = {
        lifetime: Math.pow(vis, 0.25) * 0.3 * r,
        size: Math.pow(vis, 0.33) * 35,
        intensity: Math.pow(vis, 0.33) * 0.35 * r,
      };
    }
    const sd = damage * SOUND_MULT[type];
    out.sound = r <= 0 ? "hull" : sd >= 200 ? "heavy" : sd >= 70 ? "solid" : "light";
    this.events.push({ type: "hit", ...out });
    return out;
  }

  /** 满载激发用：把幅能直接设到 level（全为硬幅能）。超过离线阈值时晶格视为已离线，不再播放离线特效 */
  setFlux(level) {
    this.flux = Math.min(1, Math.max(0, level)) * this.ship.maxFlux;
    if (this.fluxLevel >= LATTICE.EMPTY_THRESHOLD) this.reduction = 0;
  }

  /** 激发亚瑟之盾。返回 false 表示正在充能或仍在受击窗口内 */
  triggerPriwen() {
    const p = this.priwen;
    if (p.state === "charging" || this.priwenVulnerable()) return false;
    const fl = this.fluxLevel;
    p.power = fl + (0.5 * this.flux) / this.ship.maxFlux; // 全部是硬幅能
    p.chargeTime = Math.sqrt(p.power / 2) / this.ship.pitch;
    p.state = "charging";
    p.t = 0;
    p.sinceEnd = -1;
    this.events.push({ type: "priwen-charge", power: p.power, time: p.chargeTime });
    return true;
  }

  priwenArea(power) { return Math.sqrt(power) * Math.sqrt(this.ship.collisionRadius) * 70; }

  advance(dt) {
    const p = this.priwen;
    if (p.state === "charging") {
      p.t += dt;
      if (p.t >= p.chargeTime) {
        p.state = "done";
        p.sinceEnd = 0;
        this.events.push({ type: "priwen-blast", power: p.power, area: this.priwenArea(p.power),
          window: this.vulnerabilityTime(p.power) });
      }
    } else if (p.sinceEnd >= 0) {
      p.sinceEnd += dt;
      if (p.sinceEnd > this.vulnerabilityTime(p.power) + 0.5) p.sinceEnd = -1;
    }

    const prevReduction = this.reduction;
    const prevFlux = this.fluxLevel;
    let r = this.currentReduction();
    const wentOffline = this.fluxLevel >= LATTICE.EMPTY_THRESHOLD && prevReduction > 0;
    if (this.offlineTimer >= 0) {
      r = 0;
      this.offlineTimer -= dt;
    }
    if (wentOffline && this.offlineTimer < 0) {
      this.offlineTimer = this.ship.priwenVulnerability + 1;
      this.events.push({ type: "offline" });
    }
    if (prevReduction <= 0 && r > 0) this.events.push({ type: "online" });

    // 幅能耗散：晶格在线且幅能全为硬幅能时，耗散率乘以硬幅能耗散比例
    const rate = r > 0 ? this.ship.dissipation * this.ship.hardDissipationRate : this.ship.dissipation;
    this.flux = Math.max(0, this.flux - rate * dt);
    if (p.state === "charging") this.flux = Math.max(this.flux, 1);

    const fl = this.fluxLevel;
    if (r > 0 && fl >= LATTICE.CRITICAL_THRESHOLD && prevFlux < LATTICE.CRITICAL_THRESHOLD) {
      this.events.push({ type: "warning" });
    }

    // 轮廓光：在线时回落到 0.3，离线时迅速熄灭
    if (r > 0) {
      this.glow = this.glow < 0.3 ? Math.min(this.glow + dt * 2, 0.3)
        : Math.max(this.glow - dt * Math.max(this.glow, 1) * 0.75, 0.3);
    } else {
      this.glow = Math.max(this.glow - dt * 100, 0);
    }
    this.reduction = r;
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}
