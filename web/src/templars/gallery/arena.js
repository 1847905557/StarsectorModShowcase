// 战例用的对手与交火：原版护盾、弹丸、命中、残骸。
// 护盾外观取原版低技术风格（data/config/hull_styles.json LOW_TECH：内层 (255,125,125,75)、外环白色），贴图 graphics/fx/shields256*.png。
import * as THREE from "three";
import { rand } from "../lattice/fx.js";

const C = (r, g, b, a = 255) => ({ r: r / 255, g: g / 255, b: b / 255, a: a / 255 });
export const LOW_TECH_SHIELD = C(255, 125, 125, 75);

const shieldVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const shieldFrag = /* glsl */ `
uniform sampler2D inner;
uniform sampler2D ring;
uniform vec4 innerColor;
uniform float halfArc;   // 弧度；π 为全向
uniform float level;     // 展开程度 0–1
uniform float flash;     // 受击闪亮
varying vec2 vUv;
void main() {
  vec2 d = vUv - 0.5;
  float a = abs(atan(d.x, d.y));             // 与护盾朝向（局部 +y）的夹角
  float arc = halfArc * level;
  float m = 1.0 - smoothstep(arc - 0.04, arc, a);
  vec4 ti = texture2D(inner, vUv), tr = texture2D(ring, vUv);
  vec3 c = innerColor.rgb * ti.a * innerColor.a * (1.0 + flash * 2.0) + vec3(1.0) * tr.a * (0.55 + flash * 0.6);
  gl_FragColor = vec4(c * m, 1.0);
}`;

export class Shield {
  constructor(engine, ship, { radius, arc, center = [0, 0], color = LOW_TECH_SHIELD }) {
    this.ship = ship;
    this.radius = radius;
    this.halfArc = Math.min(Math.PI, ((arc / 2) * Math.PI) / 180);
    this.center = center; // 舰体局部坐标
    this.level = 1;
    this.flash = 0;
    this.facing = 0; // 相对舰首的偏转（全向护盾转向来袭方向）
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.ShaderMaterial({
      vertexShader: shieldVert, fragmentShader: shieldFrag,
      uniforms: { inner: { value: engine.tex.shield }, ring: { value: engine.tex.shieldRing },
        innerColor: { value: new THREE.Vector4(color.r, color.g, color.b, color.a) }, halfArc: { value: this.halfArc },
        level: { value: 1 }, flash: { value: 0 } },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      depthTest: false, depthWrite: false, transparent: true,
    }));
    this.mesh.renderOrder = 5;
    this.mesh.position.set(center[0], center[1], 0);
    ship.group.add(this.mesh);
  }

  get up() { return this.level > 0.5; }

  /** 世界坐标的一点是否落在护盾弧内（且在半径内） */
  covers(x, y) {
    if (!this.up) return false;
    const [cx, cy] = this.ship.toWorld(...this.center);
    const dx = x - cx, dy = y - cy;
    if (dx * dx + dy * dy > this.radius * this.radius) return false;
    const dir = this.ship.facing + this.facing;
    let a = Math.atan2(dy, dx) - dir;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    return Math.abs(a) <= this.halfArc * this.level;
  }

  /** 全向护盾：转向 (x, y) 方向 */
  aim(x, y) {
    this.facing = Math.atan2(y - this.ship.y, x - this.ship.x) - this.ship.facing;
  }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt * 4);
    const u = this.mesh.material.uniforms;
    u.level.value = this.level;
    u.flash.value = this.flash;
    this.mesh.rotation.z = this.facing;
    this.mesh.visible = this.level > 0.01;
  }
}

/** 对手（原版舰）：结构、幅能、护盾、过载 */
export class Foe {
  constructor(engine, ship, { hp, flux, dissipation, shield }) {
    this.engine = engine;
    this.ship = ship;
    this.max = { hp, flux };
    this.dissipation = dissipation;
    this.shield = shield ? new Shield(engine, ship, shield) : null;
    ship.shieldOwner = this; // 弹丸判定护盾用
    this.reset();
  }

  reset() {
    this.hp = this.max.hp;
    this.flux = 0;
    this.overload = 0;
    if (this.shield) { this.shield.level = 1; this.shield.facing = 0; }
  }

  get fluxLevel() { return this.flux / this.max.flux; }

  /** 护盾受击：幅能 += 伤害 × 护盾效率（1），满了就过载 */
  shieldHit(dmg) {
    this.flux = Math.min(this.max.flux, this.flux + dmg);
    this.shield.flash = Math.min(1, this.shield.flash + 0.35);
    if (this.flux >= this.max.flux && this.overload <= 0) {
      this.overload = 4;
      this.engine.emit?.({ type: "overload", foe: this });
    }
  }

  update(dt) {
    if (this.overload > 0) {
      this.overload -= dt;
      if (this.shield) this.shield.level = Math.max(0, this.shield.level - dt * 6);
      if (Math.random() < dt * 18) {
        const [ax, ay] = this.ship.randomPoint(), [bx, by] = this.ship.randomPoint();
        this.engine.arcs.add(ax, ay, bx, by, 14, 0.1, C(255, 255, 255, 180), C(200, 230, 255));
      }
      if (this.overload <= 0) this.flux = this.max.flux * 0.5;
    } else {
      this.flux = Math.max(0, this.flux - this.dissipation * dt * (this.shield?.up ? 0.6 : 1));
      if (this.shield) this.shield.level = Math.min(1, this.shield.level + dt * 3);
    }
    this.shield?.update(dt);
  }
}

/** 一次命中的反馈：结构上的火花与飘字 */
export function hullSparks(engine, x, y, dmg, color = C(255, 170, 90)) {
  engine.particles.add(x, y, 0, 0, 30 + Math.sqrt(dmg) * 2, 0.22, C(255, 230, 190), 1);
  for (let i = 0; i < 8; i++) {
    const a = rand(0, Math.PI * 2), sp = rand(60, 260);
    engine.particles.add(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(4, 8), rand(0.3, 0.7), color, 1);
  }
}

/** 舰体碎成若干块（ship.splitShip 的近似）：从贴图上切下的方块，带转动飞散、淡出 */
export class Debris {
  constructor(engine) { this.engine = engine; this.list = []; }

  burst(ship, n, speed = 160) {
    for (let i = 0; i < n; i++) {
      const w = ship.w / 2.2, h = ship.h / 2.2;
      const u0 = Math.random() * (1 - w / ship.w), v0 = Math.random() * (1 - h / ship.h);
      const g = new THREE.PlaneGeometry(w, h);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * (w / ship.w), v0 + uv.getY(k) * (h / ship.h));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: ship.tex, transparent: true, depthWrite: false,
        color: new THREE.Color(0.55, 0.5, 0.48) }));
      const [px, py] = ship.toWorld((u0 + w / ship.w / 2 - 0.5) * ship.w, (v0 + h / ship.h / 2 - 0.5) * ship.h);
      m.position.set(px, py, 0);
      m.rotation.z = ship.group.rotation.z;
      this.engine.world.add(m);
      const a = Math.atan2(py - ship.y, px - ship.x) + rand(-0.5, 0.5), sp = rand(0.5, 1) * speed;
      this.list.push({ m, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, spin: rand(-2, 2), t: 0 });
    }
  }

  update(dt) {
    for (const d of this.list) {
      d.t += dt;
      d.m.position.x += d.vx * dt;
      d.m.position.y += d.vy * dt;
      d.m.rotation.z += d.spin * dt;
      d.vx *= 1 - dt * 0.3; d.vy *= 1 - dt * 0.3;
      d.m.material.opacity = Math.max(0, 1 - d.t / 6);
    }
  }

  clear() {
    for (const d of this.list) {
      this.engine.world.remove(d.m);
      d.m.geometry.dispose();
      d.m.material.dispose();
    }
    this.list = [];
  }
}

export { C };
