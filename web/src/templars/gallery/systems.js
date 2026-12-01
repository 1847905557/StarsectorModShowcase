// 各舰级的舰船系统：逐项对照 Templars 源码
//   时长：data/shipsystems/ship_systems.csv（charge up / active / down）
//   行为与特效：src/data/scripts/shipsystems/TEM_*Stats.java，及 data/shipsystems/*.system 里的 jitter / weaponGlow
// 每个系统按原版状态机走：IN（充能）→ ACTIVE → OUT（收尾）；effectLevel 在 IN 时 0→1、OUT 时 1→0。
import * as THREE from "three";
import { rand } from "../lattice/fx.js";

const C = (r, g, b, a = 255) => ({ r: r / 255, g: g / 255, b: b / 255, a: a / 255 });
const deg = (d) => (d * Math.PI) / 180;

export class ShipSystem {
  constructor(scene, ship, { in: tin = 0, active = 0, out = 0 } = {}) {
    this.scene = scene;
    this.ship = ship;
    this.timing = { in: tin, active, out };
    this.state = "idle";
    this.t = 0;
    this.rest = 1.6; // 循环演示时两轮之间的间隔
  }

  get busy() { return this.state !== "idle"; }

  get effectLevel() {
    const { in: tin, out } = this.timing;
    if (this.state === "in") return tin > 0 ? Math.min(1, this.t / tin) : 1;
    if (this.state === "active") return 1;
    if (this.state === "out") return out > 0 ? Math.max(0, 1 - this.t / out) : 0;
    return 0;
  }

  start() {
    this.state = "in";
    this.t = 0;
    this.onStart?.();
  }

  /** 战例重来或被打断时：立即收起所有特效 */
  reset() {
    if (this.state !== "idle") { this.state = "idle"; this.t = 0; }
    this.onEnd?.();
    this.back = 0;
  }

  advance(dt) {
    this.idle?.(dt);
    if (this.state === "idle") return;
    this.t += dt;
    const { in: tin, active, out } = this.timing;
    if (this.state === "in" && this.t >= tin) { this.state = "active"; this.t = 0; this.onActive?.(); }
    if (this.state === "active" && this.t >= active) { this.state = "out"; this.t = 0; this.onOut?.(); }
    if (this.state === "out" && this.t >= out) { this.state = "idle"; this.t = 0; this.onEnd?.(); }
    if (this.state !== "idle") this.apply?.(this.state, this.effectLevel, dt);
  }
}

/** .system 文件的 jitterUnder / jitter：若干张偏移的加法舰体副本，under 画在舰体后面 */
class Jitter {
  constructor(ship, color, copies, { under = false } = {}) {
    this.color = color;
    this.copies = Array.from({ length: copies }, () => {
      const m = ship.overlay(color, 0);
      if (under) m.renderOrder = -1;
      return m;
    });
  }

  set(level, range, minRange = 0) {
    for (const m of this.copies) {
      m.visible = level > 0.002;
      if (!m.visible) continue;
      const a = rand(0, Math.PI * 2), d = rand(minRange, range) * level;
      m.position.set(Math.cos(a) * d, Math.sin(a) * d, 0);
      m.material.opacity = this.color.a * level;
    }
  }
}

/** StandardLight 照在舰体上：叠一层同色的舰体剪影近似 */
class Light {
  constructor(ship, color) { this.mesh = ship.overlay(color, 0); }
  set(v) { this.mesh.material.opacity = Math.max(0, Math.min(1, v)); }
}

/** 舰船沿自身朝向前进 v（单位/秒）；返回新位置 */
function moveForward(ship, v, dt) {
  const f = ship.facing;
  ship.group.position.x += Math.cos(f) * v * dt;
  ship.group.position.y += Math.sin(f) * v * dt;
}
/** 殉道者 · 至死方休（TEM_RiastradStats）
 *  IN 0.5 / ACTIVE 5 / OUT 0.5 秒。实弹与能量武器伤害、射程 +50%，航速与机动 +50%（均乘 effectLevel）。
 *  特效：jitterUnder (246,238,139,100) 15 份、范围 15；武器辉光同色；StandardLight 尺寸 250、强度 0.75（ACTIVE 时 0.6–0.9 闪动）。 */
class Riastrad extends ShipSystem {
  constructor(scene, ship) {
    super(scene, ship, { in: 0.5, active: 5, out: 0.5 });
    this.jitter = new Jitter(ship, C(246, 238, 139, 100), 15, { under: true });
    this.light = new Light(ship, C(246, 238, 139));
    this.label = "伤害、射程、航速 +50%";
    this.rest = 2.2;
  }

  apply(state, e) {
    this.jitter.set(e, 15);
    this.light.set((state === "active" ? rand(0.6, 0.9) : 0.75 * e) * 0.45);
    this.boost = e * 0.5;
  }

  onEnd() { this.jitter.set(0, 0); this.light.set(0); this.boost = 0; }
}

/** 耶稣士 · 决裂驱动（TEM_SchismDriveStats）
 *  IN 0.3 / ACTIVE 1 / OUT 0.3 秒，冷却 10 秒。期间相位化、不可碰撞，舰体透明度 0.25（shipAlpha）。
 *  IN 与 ACTIVE：速度每秒 +3600，上限 1200；OUT：每秒 −3600，降回最高航速 90。
 *  ACTIVE 每 0.033 秒：舰体两侧 (−4, ±21) 各一道电弧，向速度反方向拖出 70（±10°），宽 20–30，外缘 (0,255,255,100)、芯 (50,255,255,150)。
 *  StandardLight (50,255,255) 尺寸 350、强度 2。jitter (150,255,255,50) 10 份、范围 50。 */
class SchismDrive extends ShipSystem {
  constructor(scene, ship) {
    super(scene, ship, { in: 0.3, active: 1, out: 0.3 });
    this.jitter = new Jitter(ship, C(150, 255, 255, 50), 10);
    this.light = new Light(ship, C(50, 255, 255));
    this.acc = 0;
    this.label = "相位冲刺，最高 1200";
    this.rest = 1.4;
  }

  onStart() { this.v = 90; this.drives = true; this.acc = 0; }

  apply(state, e, dt) {
    const s = this.ship;
    if (state === "out") this.v = Math.max(90, this.v - 3600 * dt);
    else this.v = Math.min(1200, this.v + 3600 * dt);
    moveForward(s, this.v, dt);
    s.hull.material.opacity = 1 - 0.75 * e;
    this.jitter.set(e, 50, 50 * 0.4);
    this.light.set(e * 0.6);
    if (state !== "active") return;
    this.acc += dt;
    while (this.acc >= 0.033) {
      this.acc -= 0.033;
      const back = s.facing + Math.PI;
      for (const side of [21, -21]) {
        const [ax, ay] = s.toWorld(side, -4); // 贴图局部坐标：x 向右，y 向舰首
        const a = back + deg(rand(-10, 10));
        this.scene.arcs.add(ax, ay, ax + Math.cos(a) * 70, ay + Math.sin(a) * 70, rand(20, 30), 0.1,
          C(0, 255, 255, 100), C(50, 255, 255, 150));
      }
    }
  }

  /** 冲刺结束后舰船停在终点（与游戏一致），镜头跟着它；稍停后 1.4 秒飞回原位，下一轮再演示 */
  onEnd() {
    const s = this.ship;
    this.jitter.set(0, 0);
    this.light.set(0);
    s.hull.material.opacity = 1;
    this.back = 1;
    this.hold = 0.5;
    this.from = [s.x, s.y];
  }

  idle(dt) {
    const s = this.ship;
    if (this.noReturn || !this.back || this.busy) return;
    if ((this.hold -= dt) > 0) return;
    this.back = Math.max(0, this.back - dt / 1.4);
    const k = 1 - this.back, ease = k * k * (3 - 2 * k);
    s.group.position.set(this.from[0] + (s.homeX - this.from[0]) * ease, this.from[1] + (s.homeY - this.from[1]) * ease, 0);
    if (this.back <= 0) this.drives = false;
  }
}
/** 十字军 · 庇护之盾（TEM_AegisShieldStats，配合 TEM_LatticeShield / TEM_LatticeShieldCollector）
 *  IN 0.25 / ACTIVE 3 / OUT 0.25 秒，2 次充能。期间透过晶格的伤害再 × (1 − 0.9 × effectLevel)，只剩 10%；
 *  晶格吸收下限抬到 0.95 × effectLevel（幅能再高也保持 95%）。
 *  外观：晶格整片亮成 (50,255,255)，不透明度 = effectLevel × 0.65–0.75，不需要命中。
 *  演示：对准时持续受到原版武器射击，命中光斑按 TEM_LatticeShieldCollector 的公式。 */
const AEGIS = C(50, 255, 255);
const VISUAL_SHIELD = C(100, 200, 255);
const FIRE = [
  { type: "KINETIC", damage: 275, speed: 1000, color: C(255, 235, 190) },     // Hypervelocity Driver
  { type: "HIGH_EXPLOSIVE", damage: 200, speed: 900, color: C(255, 140, 80) }, // Heavy Mauler
  { type: "ENERGY", damage: 500, speed: 1000, color: C(120, 200, 255) },       // Heavy Blaster
];
const VISUAL_MULT = { KINETIC: 1.25, HIGH_EXPLOSIVE: 0.9, ENERGY: 1 };

class AegisShield extends ShipSystem {
  constructor(scene, ship) {
    super(scene, ship, { in: 0.25, active: 3, out: 0.25 });
    this.fireAcc = 0;
    this.label = "透过晶格的伤害 −90%";
    this.rest = 2.4;
  }

  apply(state, e) { this.level = e; }
  onEnd() { this.level = 0; }

  idle(dt) {
    const s = this.ship, sc = this.scene, e = this.level ?? 0;
    const mc = s.mask.material.uniforms.maskColor.value;
    if (e > 0) mc.set(AEGIS.r, AEGIS.g, AEGIS.b, e * rand(0.65, 0.75));
    else mc.set(VISUAL_SHIELD.r, VISUAL_SHIELD.g, VISUAL_SHIELD.b, 0);
    s.mask.visible = true;
    if (!this.firing) return;
    // 战例里由两艘对手开火（this.sources），弹丸从它们的舰首射出
    this.fireAcc += dt;
    while (this.fireAcc >= 0.16) {
      this.fireAcc -= 0.16;
      const w = FIRE[Math.floor(Math.random() * FIRE.length)];
      const [tx, ty] = s.randomPoint();
      const src = this.sources?.[Math.floor(Math.random() * this.sources.length)];
      const [fx, fy] = src ? src.toWorld(rand(-30, 30), src.h * 0.4) : [tx + 1400, ty];
      sc.fireShot(w, fx, fy, tx, ty, s, (x, y) => this.onHit(w, x, y));
    }
  }

  onHit(w, x, y) {
    const s = this.ship, sc = this.scene, e = this.level ?? 0;
    const r = Math.max(0.95 * e, 0.92); // 演示里幅能保持在低位：吸收 92%–95%
    const vis = w.damage * VISUAL_MULT[w.type] * 0.25;
    const [lx, ly] = s.toLocal(x, y);
    sc.hits.push({ ship: s, lx, ly, life: 0, lifetime: vis ** 0.25 * 0.3 * r, size: vis ** 0.33 * 35, intensity: vis ** 0.33 * 0.35 * r });
    const base = Math.atan2(y - s.y, x - s.x);
    for (let i = 0; i < Math.floor((vis ** 0.33 * 35) / 20); i++) {
      const sp = vis ** 0.33 * 0.35 * r * 50 * rand(1, 2), a = base + rand(-1.9635, 1.9635);
      sc.particles.add(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 10, 0.3, e > 0 ? AEGIS : VISUAL_SHIELD, 1);
    }
    // 透过晶格的伤害：getBaseDamageMult（满装甲时高爆 × 0.111、动能 × 6.25）再乘 shieldDamageTakenMult（庇护之盾时 0.1）
    const TYPE = { HIGH_EXPLOSIVE: 0.333 / 3, KINETIC: 2.5 * 2.5, ENERGY: 1 };
    const passed = w.damage * (1 - r) * TYPE[w.type] * (1 - 0.9 * e);
    if (passed >= 1) sc.floatText(Math.round(passed), x, y, "hull");
  }
}
/** 光束：沿长度平铺并滚动的两层贴图（外缘 fringe + 芯 core），对应 .wpn 的 textureType / textureScrollSpeed / pixelsPerTexel */
const beamVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const beamFrag = /* glsl */ `
uniform sampler2D map;
uniform vec4 color;
uniform float len;     // 光束长度（单位）
uniform float scroll;  // 已滚动的像素
uniform float texW;    // 贴图一格的长度（像素）
varying vec2 vUv;
void main() {
  vec2 uv = vec2((vUv.x * len - scroll) / texW, vUv.y);
  float a = texture2D(map, uv).a * color.a;
  float ends = smoothstep(0.0, 18.0 / len, vUv.x) * smoothstep(0.0, 30.0 / len, 1.0 - vUv.x); // 两端收口
  gl_FragColor = vec4(color.rgb * a * ends, 1.0);
}`;

export class Beam {
  constructor(scene, fringeTex, coreTex, renderOrder = 13) {
    this.layers = [fringeTex, coreTex].map((map) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        vertexShader: beamVert, fragmentShader: beamFrag,
        uniforms: { map: { value: map }, color: { value: new THREE.Vector4() }, len: { value: 1 }, scroll: { value: 0 },
          texW: { value: map.image.width } },
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        depthTest: false, depthWrite: false, transparent: true,
      }));
      m.renderOrder = renderOrder;
      m.frustumCulled = false;
      m.visible = false;
      scene.world.add(m);
      return m;
    });
  }

  /** 从 (x, y) 沿 angle 发射，长 len、宽 width；fringe / core 为 {r,g,b,a}；scroll 为滚动像素 */
  set(x, y, angle, len, width, fringe, core, brightness, scroll) {
    const cx = x + (Math.cos(angle) * len) / 2, cy = y + (Math.sin(angle) * len) / 2;
    [fringe, core].forEach((c, i) => {
      const m = this.layers[i], u = m.material.uniforms;
      m.visible = brightness > 0.002;
      m.position.set(cx, cy, 0);
      m.rotation.z = angle;
      m.scale.set(len, width, 1);
      u.color.value.set(c.r, c.g, c.b, c.a * brightness);
      u.len.value = len;
      u.scroll.value = scroll;
    });
  }

  hide() { for (const m of this.layers) m.visible = false; }
}

/** 枪骑士 · 神引之触（TEM_DivineReachStats）+ 舰艏内置武器 兰斯洛特之矛（tem_lancelot，TEM_LancelotBeamEffect）
 *  神引之触：IN 0.25 / OUT 1 秒，开关式。实弹与能量武器射程 +100%；加速度与转向加速度 × 0.5、航速 × 0.75、转向速度 × 0.25。
 *    jitterUnder (246,238,139,50) 10 份、范围 20；武器辉光 (246,238,139)。
 *  兰斯洛特之矛：射程 800（神引之触下 1600），37000 伤害/秒，充能 0.05、收束 0.3 秒；外缘 (255,0,0)，芯白色。
 *    持续开火 2 秒内「汇聚」到 1：伤害 × (1 + 汇聚)，主光束宽 48 × (1 + 汇聚) × 0.8–1（汇聚 > 0.9 后再加宽），外缘不透明度 180–280×汇聚。
 *    6 道副光束（宽 6）以 40° × (1 − 汇聚) 的幅度绕主光束旋转，每秒 120° × (1 + 汇聚)，汇聚完成时并入主光束。
 *    炮口每 0.015 秒一团光，尺寸 250 × 汇聚；汇聚后沿光束随机迸出「欢乐颂」分裂弹，伴一道 550 × 100 的光斑。
 *  武器挂点：.ship 里 WS0001 在舰体中心前方 40，炮口再前 14；舰体中心在贴图中心下方 10。 */
const REACH = C(246, 238, 139, 50);
const LANCE_FRINGE = C(255, 0, 0, 255);
const LANCE_CORE = C(255, 255, 255, 255);
const LANCE_GLOW = C(255, 25, 25);

class DivineReach extends ShipSystem {
  constructor(scene, ship) {
    super(scene, ship, { in: 0.25, active: 3.8, out: 1 });
    this.jitter = new Jitter(ship, REACH, 10, { under: true });
    this.glow = new Light(ship, C(246, 238, 139));
    this.main = new Beam(scene, scene.tex.lanceFringe, scene.tex.lanceCore);
    this.subs = Array.from({ length: 6 }, () => new Beam(scene, scene.tex.lanceFringe, scene.tex.lanceCore, 12));
    this.label = "射程 +100%，兰斯洛特之矛 1600";
    this.rest = 2;
    this.fire = 0; // 光束亮度
  }

  onStart() { this.conv = 0; this.spin = 0; this.scroll = 0; this.acc = 0; this.split = rand(0.3, 0.6); }

  apply(state, e, dt) {
    this.jitter.set(e, 20);
    this.glow.set(e * 0.3);
    // 开火窗口：ACTIVE 的 0.2–3.4 秒；充能 0.05 秒、收束 0.3 秒
    const firing = state === "active" && this.t > 0.2 && this.t < 3.4;
    this.fire = firing ? Math.min(1, this.fire + dt / 0.05) : Math.max(0, this.fire - dt / 0.3);
    if (firing) this.conv = Math.min(1, this.conv + dt / 2);
    this.drawBeams(dt, e);
  }

  onEnd() { this.jitter.set(0, 0); this.glow.set(0); this.fire = 0; this.main.hide(); for (const b of this.subs) b.hide(); }

  drawBeams(dt, e) {
    const s = this.ship, sc = this.scene, conv = this.conv, b = this.fire;
    if (b <= 0.002) { this.main.hide(); for (const x of this.subs) x.hide(); return; }
    const [ox, oy] = s.toWorld(0, -10 + 40 + 14);
    const ang = s.facing, maxRange = 800 * (1 + e); // 神引之触：射程 +100% × effectLevel
    // 光束停在第一个挡住它的东西上：战例里的对手护盾或船体（逐段步进检测）
    let range = maxRange, hitAt = null;
    const tgt = this.target;
    if (tgt) {
      for (let d = 60; d <= maxRange; d += 6) {
        const x = ox + Math.cos(ang) * d, y = oy + Math.sin(ang) * d;
        if (tgt.foe.shield.covers(x, y) || tgt.foeShip.onHull(x, y)) { range = d; hitAt = [x, y]; break; }
      }
    }
    if (hitAt && b > 0.9) {
      const dps = 37000 * (1 + conv) * b;
      const where = tgt.beamHit(dps, dt, ...hitAt);
      // 每 0.1 秒在落点炸一下：爆炸尺寸 80 × 汇聚，碎屑 15 × 汇聚
      this.hitAcc = (this.hitAcc ?? 0) + dt;
      if (this.hitAcc >= 0.1) {
        this.hitAcc = 0;
        const col = C(255, rand(50, 100), rand(50, 75), 100);
        sc.spawnExplosion(hitAt[0], hitAt[1], col, Math.max(20, conv * 80), 0.2);
        for (let i = 0; i < Math.round(15 * conv) + 2; i++) {
          const a = ang + Math.PI + deg(rand(-105, 105)), sp = rand(250, 750) * Math.max(conv, 0.3);
          sc.particles.add(hitAt[0], hitAt[1], Math.cos(a) * sp, Math.sin(a) * sp, rand(10, 15) * Math.max(conv, 0.4),
            rand(0.4 * conv, 0.4 * conv + 0.4), C(255, rand(50, 100), rand(50, 75)), 1);
        }
        sc.hitInfo = { where, dps };
      }
    }
    this.scroll += 1000 * dt;
    let wMult = (1 + conv) * rand(0.8, 1);
    if (conv > 0.9) wMult += (conv - 0.9) * 3;
    const fringe = { ...LANCE_FRINGE, a: Math.min(255, rand(180, 180 + 100 * conv)) / 255 };
    this.main.set(ox, oy, ang, range, 48 * wMult, fringe, LANCE_CORE, b, this.scroll);
    this.spin += 120 * (1 + conv) * dt;
    this.subs.forEach((sub, i) => {
      const a = ang + deg(40 * (1 - conv) * Math.sin(deg(this.spin + i * 60)));
      sub.set(ox, oy, a, maxRange, 6 * wMult, fringe, LANCE_CORE, b * (1 - conv * 0.7), this.scroll);
    });
    // 炮口光团
    this.acc += dt;
    while (this.acc >= 0.015) {
      this.acc -= 0.015;
      sc.sprites.add("glow", { x: ox, y: oy, size: conv * 250, brightness: 0.3, out: 5 * 0.015 * Math.random() + 0.01, color: LANCE_GLOW });
    }
    // 欢乐颂分裂：间隔 0.3–0.6 秒，按 汇聚² 推进
    this.split -= dt * conv * conv;
    if (this.split <= 0 && range > 190) {
      this.split = rand(0.3, 0.6);
      const t = rand(140 / range, 1 - 50 / range), px = ox + Math.cos(ang) * range * t, py = oy + Math.sin(ang) * range * t;
      const sa = ang + deg(rand(5, 100)) * (Math.random() < 0.5 ? 1 : -1);
      sc.sprites.add("flare", { x: px, y: py, w: 550, h: 100, rot: sa, in: 0, full: 0, out: 0.5, color: { r: 1, g: 15 / 255, b: 15 / 255 } });
      sc.sprites.add("flare", { x: px, y: py, w: 330, h: 26, rot: sa, in: 0, full: 0, out: 0.5, color: { r: 1, g: 1, b: 1 } });
      sc.fireShot({ damage: 400, speed: 900, color: C(255, 80, 80) }, px, py, px + Math.cos(sa) * 1400, py + Math.sin(sa) * 1400, null);
    }
  }
}
/** 帕拉丁 · 神圣冲锋（TEM_HolyChargeStats）
 *  IN 2 秒：加速、减速、转向加速 × (1 − min(2 × effectLevel, 1))，舰船定住蓄力；
 *    每 0.015 秒在半径 (375 × effectLevel + 125) 的 0.25–0.5 处画一段 45° 的弧形电弧，宽 20–30，(246,238,139)。
 *    StandardLight 尺寸 600、强度 0.2，2 秒淡入。
 *  ACTIVE 起点：爆炸 (246,238,139,100) 尺寸 750、0.2 秒；光晕 1500、亮度 0.75、0.5 秒；速度直接设为前方 150。
 *  ACTIVE：最高航速 + 150 且 +150%（35 → 237.5），不减速；动能伤害 −75%、能量伤害 −25%；
 *    每 0.035 秒从舰体上一点向后斜拖一道电弧（偏 10–40°，长 速度 ÷ 7.5 × 1–2），宽 10–20；每帧留一道残影 (246,238,139,15)、0.5 秒淡出。
 *    半径 500 内的舰船按 1000 × 0.035 的力被推开（越靠侧后越弱）。
 *  OUT 1 秒：减速度 + 150。
 *  演示里 ACTIVE 缩短为 2.5 秒（原版 7 秒，会冲出画面），之后舰船退回原位。 */
const HOLY = C(246, 238, 139);
const HOLY_ARC = C(246, 238, 139, 150);

class HolyCharge extends ShipSystem {
  constructor(scene, ship) {
    super(scene, ship, { in: 2, active: 2.5, out: 1 });
    this.light = new Light(ship, HOLY);
    this.label = "冲锋：航速 237.5，动能伤害 −75%";
    this.rest = 1.5;
  }

  onStart() { this.acc = 0; this.facc = 0; this.drives = true; this.v = 0; this.back = 0; }

  onActive() {
    const s = this.ship, sc = this.scene;
    sc.spawnExplosion(s.x, s.y, C(246, 238, 139, 100), 750, 0.2);
    sc.sprites.add("glow", { x: s.x, y: s.y, size: 1500, brightness: 0.75, out: 0.5, color: HOLY });
    this.v = 150;
    if (!sc.opts.reducedMotion) sc.shake = 0.35;
  }

  apply(state, e, dt) {
    const s = this.ship, sc = this.scene;
    if (state === "in") {
      this.light.set(0.2 * e * 1.4);
      this.acc += dt;
      while (this.acc >= 0.015) {
        this.acc -= 0.015;
        const area = 375 * e + 125, a = rand(0, Math.PI * 2), d = rand(area * 0.25, area * 0.5);
        const pts = [], n = 6;
        for (let i = 0; i <= n; i++) {
          const ai = a + (deg(45) * i) / n;
          pts.push([s.x + Math.cos(ai) * d, s.y + Math.sin(ai) * d]);
        }
        sc.arcs.addPath(pts, rand(20, 30), 0.06, HOLY, HOLY);
      }
      return;
    }
    if (state === "active") {
      this.v = Math.min(237.5, this.v + 400 * dt);
      this.light.set(rand(0.15, 0.2) * 1.4);
    } else {
      this.v = Math.max(0, this.v - 150 * 2.5 * dt);
      this.light.set(0.2 * e);
    }
    moveForward(s, this.v, dt);
    if (state !== "active") return;
    sc.afterimage(s, C(246, 238, 139, 15), 0.5);
    this.facc += dt;
    while (this.facc >= 0.035) {
      this.facc -= 0.035;
      const [px, py] = s.randomPoint();
      const side = Math.atan2(py - s.y, px - s.x) - s.facing;
      const off = deg(rand(10, 40)) * (Math.sin(side) > 0 ? 1 : -1);
      const a = s.facing + off, len = rand(1, 2) * (this.v / 7.5);
      sc.arcs.add(px, py, px - Math.cos(a) * len, py - Math.sin(a) * len, rand(10, 20), 0.12, HOLY_ARC, HOLY);
      // 推开：半径 500 内的舰船，力 = 1000 × 0.035 × (1 − 距离 ÷ 500) × 偏离舰首的夹角 ÷ 180°；速度变化 = 力 ÷ 质量（演示放大 60 倍才看得出）
      for (const t of this.pushTargets ?? []) {
        const dx = t.x - s.x, dy = t.y - s.y, dist = Math.hypot(dx, dy);
        if (dist > 500) continue;
        let off = Math.atan2(dy, dx) - s.facing;
        off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
        const f = 1000 * 0.035 * (1 - dist / 500) * (off / Math.PI) * 60 / (t.spec.mass ?? 500);
        t.vx = (t.vx ?? 0) + (dx / dist) * f * 60;
        t.vy = (t.vy ?? 0) + (dy / dist) * f * 60;
        t.spin = (t.spin ?? 0) + rand(-0.4, 0.4) * f;
      }
    }
  }

  onEnd() { this.light.set(0); this.back = this.noReturn ? 0 : 1; if (this.noReturn) this.drives = false; }

  /** 被推开的舰船按速度漂移、逐渐减速 */
  idle(dt) {
    for (const t of this.pushTargets ?? []) {
      if (!t.vx && !t.vy) continue;
      t.group.position.x += t.vx * dt; t.group.position.y += t.vy * dt;
      t.group.rotation.z += (t.spin ?? 0) * dt;
      const k = Math.max(0, 1 - dt * 0.8);
      t.vx *= k; t.vy *= k; t.spin = (t.spin ?? 0) * k;
    }
    this.idleReturn(dt);
  }

  /** 冲锋结束后，1.2 秒退回原位 */
  idleReturn(dt) {
    const s = this.ship;
    if (!this.back) return;
    this.back = Math.max(0, this.back - dt / 1.2);
    const k = 1 - this.back, ease = k * k * (3 - 2 * k);
    if (this.from === undefined) this.from = [s.x, s.y];
    s.group.position.set(this.from[0] + (s.homeX - this.from[0]) * ease, this.from[1] + (s.homeY - this.from[1]) * ease, 0);
    if (this.back <= 0) { this.from = undefined; this.drives = false; }
  }
}

/** 大主教 · 拦截者无人机（tem_interdictor_drones.system，DRONE_LAUNCHER）
 *  最多 9 架，每 0.5 秒放出一架，放出速度 300。三组轨道：
 *    0/3/6 号半径 400、初始角 0°、轨道速度 150；1/4/7 号半径 650、120°、100；2/5/8 号半径 800、240°、50。
 *  轨道速度按「单位/秒」理解（原版字段未注明单位）；三架同组无人机在同一轨道上等距分布。 */
const ORBITS = [[400, 0, 150], [650, 120, 100], [800, 240, 50]];

class InterdictorDrones extends ShipSystem {
  constructor(scene, ship) {
    super(scene, ship, { in: 0, active: 9 * 0.5 + 6, out: 0.4 });
    this.drones = [];
    this.label = "9 架拦截者无人机";
    this.rest = 1.2;
  }

  onStart() { this.launched = 0; this.next = 0; }

  apply(state, e, dt) {
    const s = this.ship, sc = this.scene;
    if (state === "active") {
      this.next -= dt;
      while (this.launched < 9 && this.next <= 0) {
        this.next += 0.5;
        const i = this.launched++, [r, a0, sp] = ORBITS[i % 3];
        const slot = deg(a0) + Math.floor(i / 3) * ((Math.PI * 2) / 3);
        const d = sc.addDrone(s);
        Object.assign(d, { r, sp, ang: slot, x: s.x, y: s.y, vx: 0, vy: 0, launched: 0 });
        const la = s.facing + rand(-0.6, 0.6);
        d.vx = Math.cos(la) * 300; d.vy = Math.sin(la) * 300;
        this.drones.push(d);
      }
    }
    for (const d of this.drones) {
      d.ang += (d.sp / d.r) * dt;
      const tx = s.x + Math.cos(d.ang) * d.r, ty = s.y + Math.sin(d.ang) * d.r;
      // 先按放出速度飞出，再收向轨道上的位置
      d.launched = Math.min(1, d.launched + dt / 1.6);
      const k = d.launched * d.launched;
      d.x += d.vx * dt * (1 - k) + (tx - d.x) * Math.min(1, dt * 3) * k;
      d.y += d.vy * dt * (1 - k) + (ty - d.y) * Math.min(1, dt * 3) * k;
      d.mesh.position.set(d.x, d.y, 0);
      d.mesh.material.opacity = state === "out" ? e : 1;
      // 拦截者光束：目标在 800 内且无人机已就位时开火，机首对准目标（faceEnemy）
      const T = this.target;
      const inRange = T && d.launched > 0.6 && Math.hypot(T.x - d.x, T.y - d.y) < 800 + T.spec.collisionRadius && state !== "out";
      d.beamLevel = Math.max(0, Math.min(1, (d.beamLevel ?? 0) + (inRange ? dt / 0.1 : -dt / 0.1)));
      d.mesh.rotation.z = inRange ? Math.atan2(T.y - d.y, T.x - d.x) - Math.PI / 2 : d.ang;
      if (!d.beam) d.beam = new Beam(sc, sc.tex.lanceFringe, sc.tex.lanceCore, 12);
      if (d.beamLevel > 0.01) {
        const len = Math.hypot(T.x - d.x, T.y - d.y) - T.spec.collisionRadius * 0.45;
        d.beam.set(d.x, d.y, Math.atan2(T.y - d.y, T.x - d.x), Math.max(10, len), 10,
          C(100, 125, 150, 150), C(75, 150, 175), d.beamLevel, (this.t * 1250) % 1e6);
      } else d.beam.hide();
    }
  }

  /** 正在照射目标的光束数（战例里用来抵消对手速度） */
  beamsOn() { return this.drones.reduce((n, d) => n + ((d.beamLevel ?? 0) >= 1 ? 1 : 0), 0); }

  onEnd() {
    for (const d of this.drones) { d.beam?.hide(); this.scene.removeDrone(d); }
    this.drones = [];
  }
}

export const SYSTEMS = {
  tem_martyr: Riastrad,
  tem_jesuit: SchismDrive,
  tem_crusader: AegisShield,
  tem_chevalier: DivineReach,
  tem_paladin: HolyCharge,
  tem_archbishop: InterdictorDrones,
};
