// 带贴图的加法精灵：对应 TEM_BoxBasedUtils.addSingleParticle（SpriteEntity）。
// 每张贴图一个 InstancedMesh；每个精灵有淡入 / 保持 / 淡出计时、尺寸增长、旋转和速度。
import * as THREE from "three";

const CAP = 512;

const vert = /* glsl */ `
attribute vec4 iRect;    // xy = 中心，zw = 宽高（游戏单位）
attribute float iRot;
attribute vec4 iColor;   // rgb × 透明度（已乘亮度）
varying vec2 vUv;
varying vec4 vColor;
void main() {
  vUv = uv;
  vColor = iColor;
  vec2 p = position.xy * iRect.zw;
  float c = cos(iRot), s = sin(iRot);
  p = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + iRect.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 0.0, 1.0);
}`;

const frag = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vColor.a;
  gl_FragColor = vec4(t.rgb * vColor.rgb * a, 1.0);
}`;

class Batch {
  constructor(texture) {
    const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    this.rect = new Float32Array(CAP * 4);
    this.rot = new Float32Array(CAP);
    this.color = new Float32Array(CAP * 4);
    geo.setAttribute("iRect", new THREE.InstancedBufferAttribute(this.rect, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("iRot", new THREE.InstancedBufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("iColor", new THREE.InstancedBufferAttribute(this.color, 4).setUsage(THREE.DynamicDrawUsage));
    geo.instanceCount = 0;
    // 原版的加法混合：GL_SRC_ALPHA, GL_ONE（透明度已在着色器里乘进颜色）
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, uniforms: { map: { value: texture } },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      depthTest: false, depthWrite: false, transparent: true,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.n = 0;
  }

  push(x, y, w, h, rot, r, g, b, a) {
    if (this.n >= CAP || a <= 0.002) return;
    const i = this.n++;
    this.rect.set([x, y, w, h], i * 4);
    this.rot[i] = rot;
    this.color.set([r, g, b, a], i * 4);
  }

  flush() {
    const g = this.mesh.geometry;
    g.instanceCount = this.n;
    for (const k of ["iRect", "iRot", "iColor"]) g.attributes[k].needsUpdate = true;
    this.n = 0;
  }
}

export class SpriteFx {
  /** @param {Record<string, THREE.Texture>} textures */
  constructor(textures, renderOrder = 12) {
    this.batches = {};
    this.group = new THREE.Group();
    this.renderOrder = renderOrder;
    for (const [k, t] of Object.entries(textures)) if (t) this.addTexture(k, t);
    this.list = [];
  }

  addTexture(name, texture) {
    const b = new Batch(texture);
    b.mesh.renderOrder = this.renderOrder;
    this.batches[name] = b;
    this.group.add(b.mesh);
  }

  /**
   * @param {string} tex 贴图名
   * @param {object} o x, y, vx, vy, size（或 w/h）, growth（每秒尺寸增量）, rot, color {r,g,b}, alpha,
   *                  brightness, in, full, out（秒）
   */
  add(tex, o) {
    this.list.push({ vx: 0, vy: 0, growth: 0, rot: 0, alpha: 1, brightness: 1, in: 0, full: 0, out: 0.5,
      w: o.size, h: o.size, ...o, tex, t: 0 });
  }

  advance(dt) {
    let w = 0;
    for (const s of this.list) {
      s.t += dt;
      if (s.t >= s.in + s.full + s.out) continue;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const k = s.w > 0 ? 1 + (s.growth * dt) / s.w : 1;
      s.w *= k; s.h *= k;
      this.list[w++] = s;
    }
    this.list.length = w;
  }

  draw() {
    for (const s of this.list) {
      const { t } = s;
      const level = t < s.in ? t / s.in : t < s.in + s.full ? 1 : 1 - (t - s.in - s.full) / s.out;
      let a = Math.max(0, level) * s.alpha * s.brightness;
      if (s.flicker) a *= 1 - s.flicker * Math.random() * 0.6; // FlareEntity.setFlickMixValue
      this.batches[s.tex].push(s.x, s.y, s.w, s.h, s.rot, s.color.r, s.color.g, s.color.b, a);
    }
    for (const b of Object.values(this.batches)) b.flush();
  }
}
