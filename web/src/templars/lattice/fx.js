// 发光点：粒子、弹丸拖尾、电弧都画成柔边圆点，一个 Points 对象一次画完
import * as THREE from "three";
import { glowFrag, glowVert } from "./shaders.js";

const CAP = 6000;

export class GlowLayer {
  constructor() {
    this.pos = new Float32Array(CAP * 3);
    this.size = new Float32Array(CAP);
    this.color = new Float32Array(CAP * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aColor", new THREE.BufferAttribute(this.color, 4).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      vertexShader: glowVert, fragmentShader: glowFrag,
      uniforms: { pxScale: { value: 1 } },
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    this.n = 0;
  }

  begin(pxPerUnit) {
    this.n = 0;
    this.material.uniforms.pxScale.value = pxPerUnit;
  }

  /** size 为游戏单位下的直径 */
  add(x, y, size, r, g, b, a) {
    if (this.n >= CAP || a <= 0.003) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = 0;
    this.size[i] = size;
    this.color[i * 4] = r; this.color[i * 4 + 1] = g; this.color[i * 4 + 2] = b; this.color[i * 4 + 3] = a;
  }

  end() {
    const g = this.points.geometry;
    g.setDrawRange(0, this.n);
    for (const k of ["position", "aSize", "aColor"]) g.attributes[k].needsUpdate = true;
  }
}

/** 粒子：TEM_BoxBasedUtils.addSmoothParticle 的简化版，线性运动、线性淡出 */
export class Particles {
  constructor() { this.list = []; }

  add(x, y, vx, vy, size, life, color, brightness = 1) {
    if (this.list.length > 4000) return;
    this.list.push({ x, y, vx, vy, size, life, max: life, color, brightness });
  }

  advance(dt) {
    let w = 0;
    for (const p of this.list) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this.list[w++] = p;
    }
    this.list.length = w;
  }

  draw(layer) {
    for (const p of this.list) {
      const k = p.life / p.max;
      layer.add(p.x, p.y, p.size * (0.6 + 0.4 * k), p.color.r, p.color.g, p.color.b, k * p.brightness);
    }
  }
}

/** 电弧：两点之间的折线，每帧重新抖动，画成一串发光点 */
export class Arcs {
  constructor() { this.list = []; }

  add(ax, ay, bx, by, width, life, color) {
    this.list.push({ ax, ay, bx, by, width, life, max: life, color });
  }

  advance(dt) {
    this.list = this.list.filter((a) => (a.life -= dt) > 0);
  }

  draw(layer) {
    for (const a of this.list) {
      const dx = a.bx - a.ax, dy = a.by - a.ay;
      const len = Math.hypot(dx, dy);
      const nx = -dy / len, ny = dx / len;
      const steps = Math.max(4, Math.floor(len / 6));
      const k = a.life / a.max;
      let off = 0;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        off += (Math.random() - 0.5) * a.width * 0.9;
        off *= 1 - t * t; // 两端收拢
        const x = a.ax + dx * t + nx * off, y = a.ay + dy * t + ny * off;
        layer.add(x, y, a.width * 0.55, a.color.r, a.color.g, a.color.b, 0.75 * k);
        layer.add(x, y, a.width * 0.18, 1, 1, 1, 0.9 * k);
      }
    }
  }
}

export function rand(a, b) { return a + Math.random() * (b - a); }
