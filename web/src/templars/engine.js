// 多舰场景的公共底座（舰船图鉴等用）：正交相机，世界单位 = 游戏单位（舰船贴图 1 像素 = 1 单位）。
// 背景（安条克星云 + 三层星点）、粒子、电弧、贴图精灵、晶格遮罩、命中照明、画面扭曲都在这里；
// 子类只管舰船与系统的行为（update），见 gallery/scene.js。
import * as THREE from "three";
import { Arcs, GlowLayer, Particles, rand } from "./lattice/fx.js";
import { compositeVert, makeCompositeFrag, maskFrag, maskVert, MAX_HITS, starFrag, starVert } from "./lattice/shaders.js";
import { SpriteFx } from "./lattice/sprites.js";

const MAX_DIST = 4;

function texture(img) {
  const t = new THREE.Texture(img);
  t.colorSpace = THREE.NoColorSpace;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** 舰船贴图的 CPU 侧不透明度，用于命中判定与随机取舰体上的点 */
function alphaMap(img) {
  const { width: w, height: h } = img;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8Array(w * h), points = [];
  for (let i = 0; i < w * h; i++) {
    alpha[i] = d[i * 4 + 3];
    if (alpha[i] > 200 && i % 3 === 0) points.push([(i % w) - w / 2, h / 2 - Math.floor(i / w)]);
  }
  return { alpha, points };
}

export class Ship {
  constructor(engine, img, spec) {
    this.engine = engine;
    this.spec = spec;
    this.w = img.width; this.h = img.height;
    this.tex = texture(img);
    Object.assign(this, alphaMap(img));
    this.effectiveRadius = (this.w / 2 + this.h / 2) * 0.5 * 1.5; // TEM_Util.effectiveRadius()
    const geo = new THREE.PlaneGeometry(this.w, this.h);
    this.geo = geo;
    this.group = new THREE.Group();
    this.hull = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false }));
    this.group.add(this.hull);
    engine.world.add(this.group);
    this.mask = null;
    this.vx = 0; this.vy = 0;
  }

  get x() { return this.group.position.x; }
  get y() { return this.group.position.y; }
  get facing() { return this.group.rotation.z + Math.PI / 2; } // 贴图舰首朝上

  /** 叠在舰体上的一层加法副本（受光、残影） */
  overlay(color, opacity = 0) {
    const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({
      map: this.tex, color: new THREE.Color(color.r, color.g, color.b), transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.group.add(m);
    return m;
  }

  /** 晶格遮罩：与 lattice/scene.js 同一套着色 */
  enableLattice(latticeTex) {
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: maskVert, fragmentShader: maskFrag,
      uniforms: {
        latticeMask: { value: latticeTex }, shipMask: { value: this.tex },
        maskColor: { value: new THREE.Vector4(0, 0, 0, 0) },
        latticeAspect: { value: latticeTex.image.width / latticeTex.image.height }, quadAspect: { value: this.w / this.h },
      },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      depthTest: false, depthWrite: false, transparent: true,
    });
    this.mask = new THREE.Mesh(this.geo, mat);
    this.mask.visible = false;
    this.engine.maskScene.add(this.mask);
  }

  toLocal(x, y) {
    const dx = x - this.x, dy = y - this.y, a = -this.group.rotation.z;
    return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
  }

  toWorld(lx, ly) {
    const a = this.group.rotation.z;
    return [this.x + lx * Math.cos(a) - ly * Math.sin(a), this.y + lx * Math.sin(a) + ly * Math.cos(a)];
  }

  onHull(wx, wy) {
    const [lx, ly] = this.toLocal(wx, wy);
    const ix = Math.floor(lx + this.w / 2), iy = Math.floor(this.h / 2 - ly);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return false;
    return this.alpha[iy * this.w + ix] > 128;
  }

  randomPoint() {
    const [lx, ly] = this.points[Math.floor(Math.random() * this.points.length)];
    return this.toWorld(lx, ly);
  }

  sync() {
    if (this.mask) {
      this.mask.position.copy(this.group.position);
      this.mask.rotation.z = this.group.rotation.z;
    }
  }
}
export class Engine {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Record<string, HTMLImageElement>} images 至少含 bg、hitGlow、lattice、exp0/exp1/exp2/ring/sq
   */
  constructor(canvas, images, opts = {}) {
    this.canvas = canvas;
    this.opts = opts;
    this.time = 0;
    this.view = { height: 900, x: 0, y: 0 };
    this.shake = 0;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.setClearColor(0x010304, 1);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // 与游戏一致：不做色彩空间转换
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
    this.world = new THREE.Scene();
    this.maskScene = new THREE.Scene();
    this.images = images;
    this.tex = {};
    for (const k of ["bg", "hitGlow", "lattice", "exp0", "exp1", "exp2", "ring", "sq"]) if (images[k]) this.tex[k] = texture(images[k]);

    this.initBackground();
    this.glow = new GlowLayer(this.tex.hitGlow);
    this.world.add(this.glow.points);
    this.particles = new Particles();
    this.arcs = new Arcs();
    this.world.add(this.arcs.mesh);
    this.sprites = new SpriteFx({ glow: this.tex.hitGlow, exp0: this.tex.exp0, exp1: this.tex.exp1, exp2: this.tex.exp2,
      ring: this.tex.ring, sq: this.tex.sq });
    this.world.add(this.sprites.group);
    this.hits = [];      // 晶格命中光斑：{ship, lx, ly, size, intensity, lifetime, life}
    this.distort = [];   // 画面扭曲：{x, y, radius, power, hardness, in, full, out, t}
    this.ships = [];
    this.initComposite();
    this.resize();
  }

  addShip(img, spec) {
    const s = new Ship(this, img, spec);
    this.ships.push(s);
    return s;
  }

  initBackground() {
    // 安条克星云（Mod 任务背景），压暗后放在远处，随相机慢速移动
    this.bg = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000),
      new THREE.MeshBasicMaterial({ map: this.tex.bg, color: new THREE.Color(0.32, 0.36, 0.38), depthWrite: false }));
    this.bg.renderOrder = -10;
    this.world.add(this.bg);
    this.starLayers = [];
    for (const [n, spread, size, parallax] of [[1600, 9000, 1.6, 0.55], [900, 8000, 2.2, 0.75], [300, 7000, 3.2, 0.9]]) {
      const pos = new Float32Array(n * 3), sz = new Float32Array(n), seed = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = rand(-spread / 2, spread / 2);
        pos[i * 3 + 1] = rand(-spread / 2, spread / 2);
        sz[i] = size * rand(0.5, 1.2);
        seed[i] = Math.random();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("aSize", new THREE.BufferAttribute(sz, 1));
      g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
      const pts = new THREE.Points(g, new THREE.ShaderMaterial({
        vertexShader: starVert, fragmentShader: starFrag, uniforms: { time: { value: 0 }, pxRatio: { value: 1 } },
        blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
      }));
      pts.renderOrder = -9;
      pts.frustumCulled = false;
      pts.userData.parallax = parallax;
      this.world.add(pts);
      this.starLayers.push(pts);
    }
  }

  initComposite() {
    const opts = { type: THREE.HalfFloatType, depthBuffer: false };
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, opts);
    this.maskRT = new THREE.WebGLRenderTarget(1, 1, opts);
    this.compMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: compositeVert, fragmentShader: makeCompositeFrag(MAX_DIST),
      uniforms: {
        tex: { value: this.sceneRT.texture }, buf: { value: this.maskRT.texture },
        resolution: { value: new THREE.Vector2(1, 1) }, size: { value: 0 },
        hits: { value: Array.from({ length: MAX_HITS }, () => new THREE.Vector4()) },
        dist: { value: Array.from({ length: MAX_DIST }, () => new THREE.Vector4()) },
        distHardness: { value: new Array(MAX_DIST).fill(0) },
      },
      depthTest: false, depthWrite: false,
    });
    this.compScene = new THREE.Scene();
    this.compScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compMat));
    this.compCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.bufW = Math.floor(w * dpr);
    this.bufH = Math.floor(h * dpr);
    this.dpr = dpr;
    this.sceneRT.setSize(this.bufW, this.bufH);
    this.maskRT.setSize(this.bufW, this.bufH);
    this.compMat.uniforms.resolution.value.set(this.bufW, this.bufH);
    for (const s of this.starLayers) s.material.uniforms.pxRatio.value = dpr;
  }

  setView(height, x = 0, y = 0) { Object.assign(this.view, { height, x, y }); }
  get pxPerUnit() { return this.bufH / this.view.height; }

  /** 世界坐标 → 缓冲像素（左下为原点） */
  toPx(x, y) {
    const c = this.camera;
    return [((x - c.left) / (c.right - c.left)) * this.bufW, ((y - c.bottom) / (c.top - c.bottom)) * this.bufH];
  }

  /** 页面坐标（CSS 像素）→ 世界坐标 */
  fromClient(cx, cy) {
    const c = this.camera, r = this.canvas.getBoundingClientRect();
    return [c.left + ((cx - r.left) / r.width) * (c.right - c.left), c.top - ((cy - r.top) / r.height) * (c.top - c.bottom)];
  }

  /** GraphicsLib DistortionEntity（TEM_BoxBasedUtils.addDistortion 的参数） */
  addDistortion(x, y, radius, power, hardness, tin, full, out) {
    this.distort.push({ x, y, radius, power, hardness, in: tin, full, out, t: 0 });
  }

  floatText(value, x, y, kind) {
    const layer = this.opts.floatLayer;
    if (!layer) return;
    const [px, py] = this.toPx(x, y);
    const el = document.createElement("span");
    el.className = `float-num ${kind}`;
    el.textContent = value;
    el.style.left = `${px / this.dpr + rand(-14, 14)}px`;
    el.style.top = `${(this.bufH - py) / this.dpr}px`;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  /** 子类实现：舰船、系统、弹丸的行为 */
  update() {}

  frame(dt) {
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    this.update(dt);
    this.particles.advance(dt);
    this.arcs.advance(dt);
    this.sprites.advance(dt);
    this.hits = this.hits.filter((h) => (h.life += dt) < h.lifetime);
    for (const d of this.distort) d.t += dt;
    this.distort = this.distort.filter((d) => d.t < d.in + d.full + d.out);
    for (const s of this.ships) s.sync();

    const aspect = this.bufW / this.bufH, vh = this.view.height, c = this.camera;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const sx = this.shake * rand(-14, 14), sy = this.shake * rand(-14, 14);
    c.left = this.view.x - (vh * aspect) / 2 + sx; c.right = this.view.x + (vh * aspect) / 2 + sx;
    c.top = this.view.y + vh / 2 + sy; c.bottom = this.view.y - vh / 2 + sy;
    c.updateProjectionMatrix();
    this.bg.position.set(this.view.x * 0.4, this.view.y * 0.4, 0);
    for (const s of this.starLayers) {
      s.position.set(this.view.x * s.userData.parallax, this.view.y * s.userData.parallax, 0);
      s.material.uniforms.time.value = this.time;
    }

    this.glow.begin(this.pxPerUnit);
    this.drawExtra?.(this.glow);
    this.particles.draw(this.glow);
    this.glow.end();
    this.arcs.draw();
    this.sprites.draw();
    this.render();
  }

  render() {
    const r = this.renderer, u = this.compMat.uniforms, ppu = this.pxPerUnit;
    r.setRenderTarget(this.sceneRT);
    r.render(this.world, this.camera);
    r.setRenderTarget(this.maskRT);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.maskScene, this.camera);
    r.setClearColor(0x010304, 1);

    let n = 0;
    for (const h of this.hits) {
      if (n >= MAX_HITS) break;
      const [wx, wy] = h.ship.toWorld(h.lx, h.ly);
      const [px, py] = this.toPx(wx, wy);
      const size = Math.max((h.size * (h.lifetime - h.life * 0.5)) / h.lifetime, 0);
      const intensity = Math.max((h.intensity * (h.lifetime - h.life)) / h.lifetime, 0);
      u.hits.value[n++].set(px, py, size * ppu, intensity);
    }
    u.size.value = n;

    // DistortionEntity：尺寸 0 → radius（淡入）→ 2×radius（淡出），强度 0 → power → 0
    for (let i = 0; i < MAX_DIST; i++) {
      const d = this.distort[i];
      if (!d) { u.dist.value[i].set(0, 0, 0, 0); continue; }
      let size, power;
      if (d.t < d.in) { const k = d.t / d.in; size = d.radius * k; power = d.power * k; }
      else if (d.t < d.in + d.full) { size = d.radius; power = d.power; }
      else { const k = (d.t - d.in - d.full) / d.out; size = d.radius * (1 + k); power = d.power * (1 - k); }
      const [px, py] = this.toPx(d.x, d.y);
      u.dist.value[i].set(px, py, size * ppu, power);
      u.distHardness.value[i] = d.hardness;
    }
    r.setRenderTarget(null);
    r.render(this.compScene, this.compCam);
  }
}
