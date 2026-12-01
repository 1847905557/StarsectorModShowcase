// 亚瑟之盾激发器的画面：逐项对照 TEM_PriwenBurstStats.apply()
//   充能（State.IN）：舰体透明度起伏、残影抖动、粒子向内收拢、电弧、舰体受光
//   爆发（State.ACTIVE 第一帧）：爆炸、覆盖作用半径的大光晕、横向镜头光斑、高速粒子、
//     范围内的敌方弹丸被反弹、强光、画面扭曲；之后 chargeLevel 在 unchargingTime 内回落
import * as THREE from "three";
import { rand } from "./fx.js";

const C = (r, g, b, a = 255) => ({ r: r / 255, g: g / 255, b: b / 255, a: a / 255 });
const COLOR1 = C(150, 200, 255);
const COLOR2 = C(50, 200, 255);
const COLOR3 = C(50, 200, 255, 100);
const COLOR4 = C(100, 200, 255, 150);
const COLOR5 = C(65, 205, 255);
const COLOR6 = C(100, 200, 255);
const COLOR7 = C(100, 255, 255);
const COLOR_JITTER = C(50, 200, 255, 35);
const INTERVAL = 0.015; // IntervalUtil(0.015f, 0.015f)
const MAX_JITTER = 14;

export class PriwenFx {
  constructor(scene) {
    this.s = scene;
    const geo = scene.hullMesh.geometry;
    const additive = (color, opacity = 0) => new THREE.MeshBasicMaterial({
      map: scene.tex.ship, color: new THREE.Color(color.r, color.g, color.b), transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    // ship.setJitter：若干张偏移的舰体副本
    this.jitter = Array.from({ length: MAX_JITTER }, () => {
      const m = new THREE.Mesh(geo, additive(COLOR_JITTER));
      m.visible = false;
      scene.ship.add(m);
      return m;
    });
    // StandardLight 照在舰体上：用加法叠一层舰体剪影近似
    this.chargeLit = new THREE.Mesh(geo, additive(COLOR1));
    this.blastLit = new THREE.Mesh(geo, additive(COLOR7));
    scene.ship.add(this.chargeLit, this.blastLit);
    this.acc = 0;
    this.charge = 0; // chargeLevel
    this.active = null; // 爆发后的回落阶段
    this.distort = [];
  }

  get shipRadius() { return this.s.effectiveRadius; } // TEM_Util.effectiveRadius()
  get R() { return this.s.sim.ship.collisionRadius; }
  apparent(power) { return power * Math.sqrt(this.s.sim.ship.maxFlux + 5000); }

  onCharge(e) {
    this.charge = 0;
    this.active = null;
    this.acc = 0;
    if (this.apparent(e.power) >= 200) {
      this.addDistortion(this.shipRadius * (0.4 + e.power), (0.4 + e.power) * -0.3, 0.25, e.time * 0.5, 0, e.time * 0.5);
    }
  }

  addDistortion(radius, power, hardness, tin, full, out) {
    this.distort.push({ radius, power, hardness, in: tin, full, out, t: 0 });
  }

  advance(dt) {
    const s = this.s, p = s.sim.priwen, sr = this.shipRadius, R = this.R;
    const cx = s.ship.position.x, cy = s.ship.position.y;
    this.acc += dt;
    const ticks = Math.floor(this.acc / INTERVAL);
    this.acc -= ticks * INTERVAL;

    let alphaMult = 1;
    if (p.state === "charging") {
      const chargingTime = p.chargeTime;
      this.charge = chargingTime > 0 ? Math.min(1, p.t / chargingTime) : 1;
      const c = this.charge, power = p.power, apparent = this.apparent(power);
      for (let k = 0; k < ticks; k++) {
        if (apparent >= 50) {
          const n = Math.floor(power * INTERVAL * R * 3);
          for (let i = 0; i <= n; i++) {
            const a = rand(0, Math.PI * 2), r = 2 * sr * (1 + power) * rand(0.5, 1), sp = 1.25 * sr * (1 + power);
            s.particles.add(cx + Math.cos(a) * r, cy + Math.sin(a) * r, -Math.cos(a) * sp, -Math.sin(a) * sp,
              10 * Math.sqrt(power), chargingTime, COLOR2, 1);
          }
        }
        if (apparent >= 150) {
          for (let i = 0; i <= power * R * 0.01; i++) {
            if (Math.random() <= 0.5) continue;
            const [ax, ay] = s.randomHullPoint();
            const a = rand(0, Math.PI * 2), r = rand(0, c * sr) * (0.4 + power) * 3 * Math.sqrt(Math.random());
            s.arcs.add(ax, ay, cx + Math.cos(a) * r, cy + Math.sin(a) * r, power * (c * 20 + 10), 0.12, COLOR3, COLOR4);
          }
        }
      }
      alphaMult = c < 0.3 ? 1 - c * 2 : c < 0.7 ? 0.4 : 0.4 + (c - 0.7) * 2;
      const jl = 1.25 / alphaMult;
      const copies = Math.min(MAX_JITTER, Math.max(2, Math.round(power * jl * 4)));
      const minR = Math.sqrt(jl) * sr * 0.02, maxR = jl * sr * 0.04;
      const a = Math.min(1, COLOR_JITTER.a * power * jl);
      this.jitter.forEach((m, i) => {
        m.visible = i < copies && a > 0.002;
        if (!m.visible) return;
        const ang = rand(0, Math.PI * 2), d = rand(minR, maxR);
        m.position.set(Math.cos(ang) * d, Math.sin(ang) * d, 0);
        m.material.opacity = a;
      });
      // 充能光：fadeIn(chargingTime)，强度 = 强度
      this.chargeLit.material.opacity = Math.min(1, power) * c * 0.55;
    } else {
      for (const m of this.jitter) m.visible = false;
      this.chargeLit.material.opacity = 0;
    }
    s.hullMesh.material.opacity = alphaMult;
    s.outline.userData.alphaMult = alphaMult;

    // 爆发后的回落：chargeLevel 在 unchargingTime 内从 1 降到 0；前一半时间电弧随环扩散
    const f = this.active;
    if (f) {
      f.t += dt;
      const c = Math.max(0, 1 - f.t / f.uncharging);
      if (this.apparent(f.power) >= 150) {
        const expansion = 1 - (1 - c) * 2;
        for (let k = 0; k < ticks && expansion > 0; k++) {
          for (let i = 0; i <= f.power * Math.sqrt(R) * 0.2; i++) {
            const ang = rand(0, Math.PI * 2), dist = rand(0.85, 1.15) * f.area * (1 - expansion);
            const ang2 = ang + rand(0, Math.PI / 4);
            s.arcs.add(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, cx + Math.cos(ang2) * dist,
              cy + Math.sin(ang2) * dist, f.power * (c * 20 + 20), 0.12, COLOR5, COLOR6);
          }
          for (let i = 0; i <= f.power * R * 0.01; i++) {
            if (Math.random() <= 0.5) continue;
            const [ax, ay] = s.randomHullPoint();
            const ang = rand(0, Math.PI * 2), dist = rand(0.85, 1.15) * f.area * (1 - expansion) * Math.sqrt(Math.random());
            s.arcs.add(ax, ay, cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, f.power * (c * 20 + 20), 0.12, COLOR5, COLOR6);
          }
        }
      }
      // 爆发光：fadeOut(unchargingTime)
      this.blastLit.material.opacity = Math.min(1, f.power) * c * 0.8;
      if (c <= 0) this.active = null;
    } else {
      this.blastLit.material.opacity = 0;
    }

    for (const d of this.distort) d.t += dt;
    this.distort = this.distort.filter((d) => d.t < d.in + d.full + d.out);
  }
  /** State.ACTIVE 的第一帧（!done） */
  onBlast(e) {
    const s = this.s, power = e.power, area = e.area, sr = this.shipRadius, R = this.R;
    const cx = s.ship.position.x, cy = s.ship.position.y;
    const uncharging = Math.sqrt(Math.sqrt(power / 2)) / s.sim.ship.pitch;
    const apparent = this.apparent(power);
    this.active = { t: 0, power, area, uncharging };
    this.charge = 1;

    // spawnExplosion(loc, ZERO, Color(50,255,255, 100×强度), area, 0.15)
    this.spawnExplosion(cx, cy, C(50, 255, 255, Math.min(255, Math.round(100 * power))), area, 0.15);
    // addSmoothParticle(loc, ZERO, area×2, 1, unchargingTime, COLOR5)：覆盖整个作用半径的光晕
    s.sprites.add("glow", { x: cx, y: cy, size: area * 2, out: uncharging, color: COLOR5 });
    // addSharpFlare：宽 = 强度×40，长 25 倍、高 4.5 倍，白芯 + COLOR2 外缘，保持 0.4 秒、淡出 0.2 秒
    const width = power * 40;
    s.sprites.add("flare", { x: cx, y: cy, w: width * 25, h: width * 4.5, full: 0.4, out: 0.2, color: COLOR2, flicker: 0.5 });
    s.sprites.add("flare", { x: cx, y: cy, w: width * 25 * 0.8, h: width * 4.5 * 0.35, full: 0.4, out: 0.2,
      color: { r: 1, g: 1, b: 1 }, flicker: 0.5 });
    s.sprites.add("glow", { x: cx, y: cy, size: width * 4.5 * 0.8 * 2, full: 0.4, out: 0.2, color: { r: 1, g: 1, b: 1 }, alpha: 0.8 });

    if (apparent >= 50) {
      for (let i = 0; i <= Math.floor(power * R * 1.5); i++) {
        const a = rand(0, Math.PI * 2), r = rand(0, sr), sp = sr * rand(2, 10) * (1 + power);
        s.particles.add(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a) * sp, Math.sin(a) * sp,
          15 * Math.sqrt(power), Math.sqrt(power) * 0.5, COLOR5, 1);
      }
    }

    // 范围内的敌方弹丸被反弹：速度改为背离舰船方向，归属改为己方
    let repulse = 0;
    for (const shot of s.shots) {
      if (shot.friendly || Math.hypot(shot.x - cx, shot.y - cy) > area) continue;
      if (repulse < 20) {
        repulse++;
        const k = Math.min(Math.sqrt(shot.weapon.damage), 40);
        s.sprites.add("glow", { x: shot.x, y: shot.y, size: power * 3 * k, out: uncharging, color: COLOR5 });
      }
      const ang = Math.atan2(shot.y - cy, shot.x - cx), v = Math.hypot(shot.vx, shot.vy);
      shot.vx = Math.cos(ang) * v;
      shot.vy = Math.sin(ang) * v;
      shot.friendly = true;
      shot.travelled = 0;
    }

    if (apparent >= 100) this.addDistortion(area * 0.5, area * 0.0008, 0.65, uncharging * 0.5, 0, uncharging * 0.5);
    if (!s.opts.reducedMotion) s.shake = Math.min(1, power * 0.8);
  }

  /** TEM_BoxBasedUtils.spawnExplosion()：按尺寸铺若干张原版爆炸贴图，环形贴图从 1/10 长到 3 倍 */
  spawnExplosion(x, y, color, size, maxDuration) {
    const base = 20 + (60 * size) / 500;
    const count = Math.max(5, (((size / 2) * (size / 2)) / ((base * 0.66) * (base * 0.66))) * 6);
    const tex = ["exp0", "exp1", "exp2", "ring", "sq"];
    for (let i = 0; i < count; i++) {
      let idx = Math.floor(Math.random() * (tex.length - 1));
      if (idx === 3) idx = Math.floor(Math.random() * (tex.length - 1));
      let orig = base + base * Math.random(), end = orig * 1.25;
      if (idx === 3) { end = orig * 3; orig = end / 10; }
      const a = Math.random() * Math.PI * 2;
      const d = idx === 3 || i < 5 ? 0 : (size / 4) * Math.random();
      this.s.sprites.add(tex[idx], {
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, size: orig, growth: (end - orig) / maxDuration,
        rot: Math.random() * Math.PI * 2, brightness: 0.2, alpha: color.a, out: maxDuration, color,
      });
    }
  }

  /** DistortionEntity：尺寸 0 → radius（淡入）→ 2×radius（淡出），强度 0 → power → 0 */
  distortions() {
    return this.distort.map((d) => {
      let size, power;
      if (d.t < d.in) { const k = d.t / d.in; size = d.radius * k; power = d.power * k; }
      else if (d.t < d.in + d.full) { size = d.radius; power = d.power; }
      else { const k = (d.t - d.in - d.full) / d.out; size = d.radius * (1 + k); power = d.power * (1 - k); }
      return { size, power, hardness: d.hardness };
    });
  }
}
