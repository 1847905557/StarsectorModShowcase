// 发光点：粒子、弹丸拖尾、电弧都画成柔边圆点，一个 Points 对象一次画完
import * as THREE from "three";
import { glowFrag, glowVert } from "./shaders.js";

const CAP = 6000;

export class GlowLayer {
  /** @param {THREE.Texture} map 原版 hit_glow.webp */
  constructor(map) {
    this.pos = new Float32Array(CAP * 3);
    this.size = new Float32Array(CAP);
    this.color = new Float32Array(CAP * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aColor", new THREE.BufferAttribute(this.color, 4).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      vertexShader: glowVert, fragmentShader: glowFrag,
      uniforms: { pxScale: { value: 1 }, map: { value: map } },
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

/** 电弧（spawnEmpArcVisual 的近似）：中点位移生成的折线，画成连续的带状网格，外缘色在两侧、芯色在中间 */
const ARC_CAP = 24000; // 顶点数

const arcVert = /* glsl */ `
attribute vec4 aColor;
attribute float aSide;   // -1 … 1，横跨带宽
varying vec4 vColor;
varying float vSide;
void main() {
  vColor = aColor;
  vSide = aSide;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const arcFrag = /* glsl */ `
uniform vec3 coreColor;
varying vec4 vColor;   // rgb = 外缘色，a = 整体透明度
varying float vSide;
void main() {
  float d = abs(vSide);
  float fringe = exp(-d * d * 3.5) * 0.85;
  float core = exp(-d * d * 60.0);
  vec3 c = vColor.rgb * fringe + mix(vColor.rgb, vec3(1.0), 0.75) * core * 1.4;
  gl_FragColor = vec4(c * vColor.a, 1.0);
}`;

function bolt(ax, ay, bx, by, rough) {
  // 中点位移：每层把每段从中间按法线方向推开，幅度逐层减半
  let pts = [[ax, ay], [bx, by]];
  let amp = Math.hypot(bx - ax, by - ay) * rough;
  const minSeg = 10;
  while (pts.length < 65 && Math.hypot(bx - ax, by - ay) / (pts.length - 1) > minSeg * 2) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
      const o = (Math.random() - 0.5) * 2 * amp;
      next.push([(x0 + x1) / 2 - (dy / l) * o, (y0 + y1) / 2 + (dx / l) * o], pts[i]);
    }
    pts = next;
    amp *= 0.5;
  }
  return pts;
}

export class Arcs {
  constructor() {
    this.list = [];
    this.pos = new Float32Array(ARC_CAP * 3);
    this.col = new Float32Array(ARC_CAP * 4);
    this.side = new Float32Array(ARC_CAP);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aColor", new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSide", new THREE.BufferAttribute(this.side, 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: arcVert, fragmentShader: arcFrag, uniforms: { coreColor: { value: new THREE.Color(1, 1, 1) } },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
  }

  add(ax, ay, bx, by, width, life, fringe, core = { r: 1, g: 1, b: 1, a: 1 }) {
    this.list.push({ pts: bolt(ax, ay, bx, by, 0.18), width, life, max: life, fringe, core });
  }

  /** 沿给定折线（如一段圆弧）的电弧：每段各自做中点位移，再首尾相接 */
  addPath(path, width, life, fringe, core = { r: 1, g: 1, b: 1, a: 1 }) {
    const pts = [];
    for (let i = 0; i < path.length - 1; i++) {
      const seg = bolt(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1], 0.22);
      pts.push(...(i ? seg.slice(1) : seg));
    }
    this.list.push({ pts, width, life, max: life, fringe, core });
  }

  advance(dt) {
    this.list = this.list.filter((a) => (a.life -= dt) > 0);
  }

  draw() {
    let n = 0;
    const put = (x, y, s, f, a) => {
      if (n >= ARC_CAP) return;
      this.pos[n * 3] = x; this.pos[n * 3 + 1] = y; this.pos[n * 3 + 2] = 0;
      this.col[n * 4] = f.r; this.col[n * 4 + 1] = f.g; this.col[n * 4 + 2] = f.b; this.col[n * 4 + 3] = a;
      this.side[n++] = s;
    };
    for (const arc of this.list) {
      const k = arc.life / arc.max;
      const a = Math.min(1, (arc.fringe.a ?? 1) + 0.3) * (0.55 + 0.45 * k) * (0.8 + 0.2 * Math.random());
      const hw = arc.width * 0.5, pts = arc.pts, m = pts.length;
      // 每个顶点取前后两段法线的平均，相邻段共用顶点，转角处不会出现毛刺
      const nrm = pts.map((_, i) => {
        const [xa, ya] = pts[Math.max(0, i - 1)], [xb, yb] = pts[Math.min(m - 1, i + 1)];
        const dx = xb - xa, dy = yb - ya, l = Math.hypot(dx, dy) || 1;
        const taper = Math.min(1, (i / (m - 1)) * 5, (1 - i / (m - 1)) * 5) * 0.8 + 0.2; // 两端收细
        return [(-dy / l) * hw * taper, (dx / l) * hw * taper];
      });
      for (let i = 0; i < m - 1; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], [n0x, n0y] = nrm[i], [n1x, n1y] = nrm[i + 1];
        put(x0 - n0x, y0 - n0y, -1, arc.fringe, a); put(x0 + n0x, y0 + n0y, 1, arc.fringe, a); put(x1 + n1x, y1 + n1y, 1, arc.fringe, a);
        put(x0 - n0x, y0 - n0y, -1, arc.fringe, a); put(x1 + n1x, y1 + n1y, 1, arc.fringe, a); put(x1 - n1x, y1 - n1y, -1, arc.fringe, a);
      }
    }
    const g = this.mesh.geometry;
    g.setDrawRange(0, n);
    for (const k of ["position", "aColor", "aSide"]) g.attributes[k].needsUpdate = true;
  }
}

export function rand(a, b) { return a + Math.random() * (b - a); }
