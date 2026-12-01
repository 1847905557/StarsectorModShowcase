// 晶格护盾演示场景：three.js 正交相机，世界单位 = 游戏单位（舰船贴图 1 像素 = 1 单位）
import * as THREE from "three";
import { Arcs, GlowLayer, Particles, rand } from "./fx.js";
import { compositeFrag, compositeVert, maskFrag, maskVert, MAX_HITS, starFrag, starVert } from "./shaders.js";
import { LATTICE, LatticeSim, WEAPONS } from "./sim.js";

const C = (r, g, b) => ({ r: r / 255, g: g / 255, b: b / 255 });
const VISUAL_SHIELD = C(100, 200, 255); // TEM_LatticeShield.VISUAL_SHIELD_COLOR
const CRITICAL_SHIELD = C(255, 100, 100); // CRITICAL_SHIELD_COLOR
const PRIWEN_PARTICLE = C(50, 200, 255); // TEM_PriwenBurstStats.COLOR2
const PRIWEN_ARC = C(100, 200, 255);
const HULL_SPARK = C(255, 170, 90);
const SHOT_COLOR = {
  KINETIC: C(255, 235, 190), HIGH_EXPLOSIVE: C(255, 140, 80), ENERGY: C(120, 200, 255), FRAGMENTATION: C(255, 220, 140),
};
const FIRE_RANGE = 1500; // 敌方开火距离

export class LatticeScene {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ship: HTMLImageElement, lattice: HTMLImageElement, outline: HTMLImageElement, bg: HTMLImageElement}} images
   * @param {{reducedMotion?: boolean, floatLayer?: HTMLElement, onEvent?: (e: object) => void}} opts
   */
  constructor(canvas, images, opts = {}) {
    this.canvas = canvas;
    this.opts = opts;
    this.sim = new LatticeSim();
    this.time = 0;
    this.view = { height: 900, x: 0, y: 0 };
    this.pressure = 0; // 敌方火力密度 0–1
    this.fireOn = false;
    this.weapon = WEAPONS[0];
    this.shake = 0;
    this.fireAcc = 0;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.setClearColor(0x010304, 1);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // 与游戏一致：不做色彩空间转换
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
    this.world = new THREE.Scene();
    this.maskScene = new THREE.Scene();

    this.initTextures(images);
    this.initBackground();
    this.initShip();
    this.initComposite();
    this.glow = new GlowLayer();
    this.world.add(this.glow.points);
    this.particles = new Particles();
    this.arcs = new Arcs();
    this.shots = [];
    this.hits = []; // 晶格上的命中光斑
    this.ringFx = null;
    this.resize();
  }
  initTextures(images) {
    const tex = (img) => {
      const t = new THREE.Texture(img);
      t.colorSpace = THREE.NoColorSpace;
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.needsUpdate = true;
      return t;
    };
    this.tex = { ship: tex(images.ship), lattice: tex(images.lattice), outline: tex(images.outline), bg: tex(images.bg) };
    const { width: w, height: h } = images.ship;
    this.shipSize = { w, h };
    // CPU 侧的舰体不透明度，用于弹丸命中判定与随机选取命中点
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(images.ship, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    this.hullAlpha = new Uint8Array(w * h);
    this.hullPoints = [];
    for (let i = 0; i < w * h; i++) {
      this.hullAlpha[i] = data[i * 4 + 3];
      if (data[i * 4 + 3] > 200 && i % 3 === 0) this.hullPoints.push([(i % w) - w / 2, h / 2 - Math.floor(i / w)]);
    }
  }

  initBackground() {
    // 安条克星云（Mod 任务背景），压暗后放在远处，随相机慢速移动
    const bgMat = new THREE.MeshBasicMaterial({ map: this.tex.bg, color: new THREE.Color(0.32, 0.36, 0.38), depthWrite: false });
    this.bg = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200), bgMat);
    this.bg.renderOrder = -10;
    this.world.add(this.bg);

    this.starLayers = [];
    for (const [n, spread, size, parallax] of [[900, 6000, 1.6, 0.55], [500, 5000, 2.2, 0.75], [160, 4200, 3.2, 0.9]]) {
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
      const m = new THREE.ShaderMaterial({
        vertexShader: starVert, fragmentShader: starFrag,
        uniforms: { time: { value: 0 }, pxRatio: { value: 1 } },
        blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
      });
      const pts = new THREE.Points(g, m);
      pts.renderOrder = -9;
      pts.frustumCulled = false;
      pts.userData.parallax = parallax;
      this.world.add(pts);
      this.starLayers.push(pts);
    }
  }
  initShip() {
    const { w, h } = this.shipSize;
    const geo = new THREE.PlaneGeometry(w, h);
    this.ship = new THREE.Group();
    this.world.add(this.ship);

    this.hullMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.tex.ship, transparent: true, depthWrite: false }));
    this.ship.add(this.hullMesh);

    // 亚瑟之盾充能时的残影（ship.setJitter）
    this.jitter = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        map: this.tex.ship, color: new THREE.Color(50 / 255, 200 / 255, 1), transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      this.ship.add(m);
      this.jitter.push(m);
    }

    // 轮廓光（tem_crusader_shield_01，加法混合，透明度 = glow）
    this.outline = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: this.tex.outline, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      color: new THREE.Color(VISUAL_SHIELD.r, VISUAL_SHIELD.g, VISUAL_SHIELD.b),
    }));
    this.ship.add(this.outline);

    // 遮罩：与舰船同位置，画进单独的缓冲
    this.maskMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: maskVert, fragmentShader: maskFrag,
      uniforms: {
        latticeMask: { value: this.tex.lattice }, shipMask: { value: this.tex.ship },
        maskColor: { value: new THREE.Vector4(0, 0, 0, 0) },
        latticeAspect: { value: this.tex.lattice.image.width / this.tex.lattice.image.height },
        quadAspect: { value: w / h },
      },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      depthTest: false, depthWrite: false, transparent: true,
    });
    this.maskMesh = new THREE.Mesh(geo, this.maskMat);
    this.maskScene.add(this.maskMesh);
  }

  initComposite() {
    const opts = { type: THREE.HalfFloatType, depthBuffer: false };
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, opts);
    this.maskRT = new THREE.WebGLRenderTarget(1, 1, opts);
    this.compMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: compositeVert, fragmentShader: compositeFrag,
      uniforms: {
        tex: { value: this.sceneRT.texture }, buf: { value: this.maskRT.texture },
        resolution: { value: new THREE.Vector2(1, 1) }, size: { value: 0 },
        hits: { value: Array.from({ length: MAX_HITS }, () => new THREE.Vector4()) },
        ring: { value: new THREE.Vector4() }, ringWidth: { value: 60 },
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

  /** 由滚动驱动：视野高度（游戏单位）与视野中心 */
  setView(height, x = 0, y = 0) {
    this.view.height = height; this.view.x = x; this.view.y = y;
  }

  get pxPerUnit() { return this.bufH / this.view.height; }

  /** 世界坐标 → 缓冲像素（左下为原点） */
  toPx(x, y) {
    const cam = this.camera;
    return [((x - cam.left) / (cam.right - cam.left)) * this.bufW, ((y - cam.bottom) / (cam.top - cam.bottom)) * this.bufH];
  }

  /** 页面坐标（CSS 像素，相对 canvas）→ 世界坐标 */
  fromClient(cx, cy) {
    const cam = this.camera, r = this.canvas.getBoundingClientRect();
    return [cam.left + ((cx - r.left) / r.width) * (cam.right - cam.left), cam.top - ((cy - r.top) / r.height) * (cam.top - cam.bottom)];
  }

  toLocal(x, y) {
    const dx = x - this.ship.position.x, dy = y - this.ship.position.y, a = -this.ship.rotation.z;
    return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
  }

  toWorld(lx, ly) {
    const a = this.ship.rotation.z;
    return [this.ship.position.x + lx * Math.cos(a) - ly * Math.sin(a), this.ship.position.y + lx * Math.sin(a) + ly * Math.cos(a)];
  }

  onHull(lx, ly) {
    const { w, h } = this.shipSize;
    const ix = Math.floor(lx + w / 2), iy = Math.floor(h / 2 - ly);
    if (ix < 0 || iy < 0 || ix >= w || iy >= h) return false;
    return this.hullAlpha[iy * w + ix] > 128;
  }

  /** 从 from 朝 target 发射一发 */
  spawnShot(weapon, fx, fy, tx, ty) {
    const d = Math.hypot(tx - fx, ty - fy) || 1;
    this.shots.push({ weapon, x: fx, y: fy, vx: ((tx - fx) / d) * weapon.speed, vy: ((ty - fy) / d) * weapon.speed, travelled: 0 });
  }

  /** 点击：弹丸从点击方向的远处射来，命中点击位置（点在舰体外时打向舰体中心） */
  fireAt(clientX, clientY, weapon = this.weapon) {
    const [wx, wy] = this.fromClient(clientX, clientY);
    const [lx, ly] = this.toLocal(wx, wy);
    const cx = this.ship.position.x, cy = this.ship.position.y;
    let dx = wx - cx, dy = wy - cy;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d; dy /= d;
    const [tx, ty] = this.onHull(lx, ly) ? [wx, wy] : [cx, cy];
    this.spawnShot(weapon, cx + dx * FIRE_RANGE, cy + dy * FIRE_RANGE, tx, ty);
  }

  /** 敌方自动开火：从左右两侧的扇区射来，瞄准随机的舰体点 */
  autoFire(dt) {
    if (!this.fireOn || this.pressure <= 0) return;
    this.fireAcc += dt * this.pressure * 7;
    while (this.fireAcc >= 1) {
      this.fireAcc -= 1;
      const w = WEAPONS[Math.floor(Math.random() * WEAPONS.length)];
      const side = Math.random() < 0.5 ? 0 : Math.PI;
      const ang = side + rand(-0.9, 0.9);
      const [lx, ly] = this.hullPoints[Math.floor(Math.random() * this.hullPoints.length)];
      const [tx, ty] = this.toWorld(lx, ly);
      this.spawnShot(w, this.ship.position.x + Math.cos(ang) * FIRE_RANGE, this.ship.position.y + Math.sin(ang) * FIRE_RANGE, tx, ty);
    }
  }
  advanceShots(dt) {
    const alive = [];
    for (const s of this.shots) {
      const steps = Math.max(1, Math.ceil((s.weapon.speed * dt) / 4));
      let hit = false;
      for (let i = 0; i < steps && !hit; i++) {
        s.x += (s.vx * dt) / steps;
        s.y += (s.vy * dt) / steps;
        const [lx, ly] = this.toLocal(s.x, s.y);
        if (this.ship.visible && this.onHull(lx, ly)) {
          this.sim.hit(s.weapon, { x: lx, y: ly });
          hit = true;
        }
      }
      s.travelled += s.weapon.speed * dt;
      if (!hit && s.travelled < FIRE_RANGE * 2.2) alive.push(s);
    }
    this.shots = alive;
  }

  handleEvents() {
    for (const e of this.sim.drainEvents()) {
      if (e.type === "hit") this.onHit(e);
      else if (e.type === "offline") this.onOffline();
      else if (e.type === "priwen-blast") this.onBlast(e);
      else if (e.type === "destroyed") this.onDestroyed();
      this.opts.onEvent?.(e);
    }
  }

  onHit(e) {
    const [wx, wy] = this.toWorld(e.point.x, e.point.y);
    const base = Math.atan2(wy - this.ship.position.y, wx - this.ship.position.x);
    if (e.visual) {
      const v = e.visual;
      this.hits.push({ x: e.point.x, y: e.point.y, ...v, life: 0 });
      // addProjectileParticle：沿命中方向两侧 ±112.5° 甩出
      const n = Math.floor(v.size / 20);
      for (let i = 0; i < n; i++) {
        const sp = v.intensity * 50 * rand(1, 2), a = base + rand(-1.9635, 1.9635);
        this.particles.add(wx, wy, Math.cos(a) * sp, Math.sin(a) * sp, 10, (v.lifetime * rand(1, 2)) / 4 + 0.15,
          VISUAL_SHIELD, Math.min(v.intensity, 1));
      }
    } else {
      // 护盾离线：直接打在装甲上
      const c = SHOT_COLOR[e.weapon.type];
      this.particles.add(wx, wy, 0, 0, 40 + e.weapon.damage * 0.08, 0.25, c, 1);
      for (let i = 0; i < 10; i++) {
        const sp = rand(60, 260), a = base + rand(-1.4, 1.4);
        this.particles.add(wx, wy, Math.cos(a) * sp, Math.sin(a) * sp, rand(4, 8), rand(0.3, 0.7), HULL_SPARK, 1);
      }
    }
    if (e.flux > 0) {
      // addFloatingDamageText：数字出现在舰首前方
      const a = this.ship.rotation.z + Math.PI / 2, R = this.sim.ship.collisionRadius;
      this.floatText(Math.round(e.flux), this.ship.position.x + Math.cos(a) * R, this.ship.position.y + Math.sin(a) * R, "flux");
    }
    if (e.hullDamage >= 1) this.floatText(Math.round(e.hullDamage), wx, wy, "hull");
  }

  /** TEM_LatticeShield.playOfflineEffect() */
  onOffline() {
    const R = this.sim.ship.collisionRadius, cx = this.ship.position.x, cy = this.ship.position.y;
    for (let i = 0; i <= Math.floor(R * 0.03) + 2; i++) {
      const [lx, ly] = this.hullPoints[Math.floor(Math.random() * this.hullPoints.length)];
      const [ax, ay] = this.toWorld(lx, ly);
      const a = rand(0, Math.PI * 2), r = R * rand(1, 2);
      this.arcs.add(ax, ay, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 30, 0.35, VISUAL_SHIELD);
    }
    for (let i = 0; i <= R; i++) {
      const a = rand(0, Math.PI * 2), r = 0.5 * R * rand(0.5, 1), sp = R * rand(0.5, 1.5);
      this.particles.add(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a) * sp, Math.sin(a) * sp, 10,
        1 / this.sim.ship.pitch, VISUAL_SHIELD, 1);
    }
  }
  /** 充能：粒子向内收拢、残影抖动、电弧（TEM_PriwenBurstStats，State.IN） */
  advancePriwen(dt) {
    const p = this.sim.priwen, R = this.sim.ship.collisionRadius;
    const cx = this.ship.position.x, cy = this.ship.position.y;
    let charge = 0;
    if (p.state === "charging") {
      charge = p.chargeTime > 0 ? Math.min(1, p.t / p.chargeTime) : 1;
      const apparent = p.power * Math.sqrt(this.sim.ship.maxFlux + 5000);
      if (apparent >= 50) {
        const n = Math.round(p.power * R * 3 * dt * 10);
        for (let i = 0; i < n; i++) {
          const a = rand(0, Math.PI * 2), r = 2 * R * (1 + p.power) * rand(0.5, 1), sp = R * (1 + p.power) * 1.25;
          this.particles.add(cx + Math.cos(a) * r, cy + Math.sin(a) * r, -Math.cos(a) * sp, -Math.sin(a) * sp,
            10 * Math.sqrt(p.power), Math.max(0.2, p.chargeTime - p.t), PRIWEN_PARTICLE, 1);
        }
      }
      if (apparent >= 150 && Math.random() < dt * 12) {
        const [lx, ly] = this.hullPoints[Math.floor(Math.random() * this.hullPoints.length)];
        const [ax, ay] = this.toWorld(lx, ly);
        const a = rand(0, Math.PI * 2), r = charge * R * rand(0.6, 1.4);
        this.arcs.add(ax, ay, cx + Math.cos(a) * r, cy + Math.sin(a) * r, p.power * (charge * 20 + 10), 0.15, PRIWEN_ARC);
      }
    }
    const jitterLevel = p.state === "charging" ? charge : 0;
    for (const m of this.jitter) {
      const range = p.power * jitterLevel * 4 + (jitterLevel > 0 ? 2 : 0);
      m.position.set(rand(-range, range), rand(-range, range), 0);
      m.material.opacity = jitterLevel * 0.14 * p.power;
      m.visible = m.material.opacity > 0.001;
    }
    this.chargeLight = p.state === "charging" ? { size: p.power * R * 4, a: charge * Math.min(1, p.power) } : null;

    if (this.ringFx) {
      const f = this.ringFx;
      f.t += dt;
      if (f.t > f.dur) this.ringFx = null;
    }
  }

  /** 爆发：冲击环扩散到作用半径，范围内的弹丸被摧毁 */
  onBlast(e) {
    this.ringFx = { t: 0, dur: 0.9, area: e.area, power: e.power };
    if (!this.opts.reducedMotion) this.shake = Math.min(1, 0.25 + e.power * 0.6);
    const cx = this.ship.position.x, cy = this.ship.position.y;
    this.shots = this.shots.filter((s) => {
      if (Math.hypot(s.x - cx, s.y - cy) > e.area) return true;
      for (let i = 0; i < 6; i++) {
        const a = rand(0, Math.PI * 2), sp = rand(40, 160);
        this.particles.add(s.x, s.y, Math.cos(a) * sp, Math.sin(a) * sp, 8, rand(0.3, 0.6), PRIWEN_PARTICLE, 1);
      }
      return false;
    });
    for (let i = 0; i < 260; i++) {
      const a = rand(0, Math.PI * 2), sp = e.area * rand(0.5, 1.1);
      this.particles.add(cx, cy, Math.cos(a) * sp, Math.sin(a) * sp, rand(8, 16), rand(0.5, 1.1), PRIWEN_PARTICLE, 0.9);
    }
    this.particles.add(cx, cy, 0, 0, e.area * 0.9, 0.5, C(150, 200, 255), 0.9); // COLOR1 闪光
  }

  /** 结构归零：爆炸，2.5 秒后重新出现一艘满状态的十字军 */
  onDestroyed() {
    const cx = this.ship.position.x, cy = this.ship.position.y, R = this.sim.ship.collisionRadius;
    this.particles.add(cx, cy, 0, 0, R * 5, 0.8, C(255, 210, 150), 1);
    for (let i = 0; i < 300; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(40, 420);
      this.particles.add(cx + rand(-R, R) * 0.5, cy + rand(-R, R) * 0.6, Math.cos(a) * sp, Math.sin(a) * sp,
        rand(6, 22), rand(0.6, 1.8), Math.random() < 0.7 ? HULL_SPARK : C(255, 240, 210), 1);
    }
    if (!this.opts.reducedMotion) this.shake = 1;
    this.ship.visible = false;
    this.respawnAt = this.time + 2.5;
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
  /** 当前护盾颜色：TEM_LatticeShieldCollector.maskColor() 与 updateShieldVisuals() */
  shieldColor() {
    const fl = this.sim.fluxLevel;
    if (fl > LATTICE.CRITICAL_THRESHOLD) return CRITICAL_SHIELD;
    if (fl > LATTICE.WARNING_THRESHOLD) return Math.sin(this.time * 4 * Math.PI) > 0 ? CRITICAL_SHIELD : VISUAL_SHIELD;
    return VISUAL_SHIELD;
  }

  frame(dt) {
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    const sim = this.sim;

    // 舰船缓慢漂移
    const still = this.opts.reducedMotion;
    this.ship.position.set(still ? 0 : Math.sin(this.time * 0.21) * 12, still ? 0 : Math.sin(this.time * 0.17) * 9, 0);
    this.ship.rotation.z = still ? 0 : Math.sin(this.time * 0.13) * 0.035;

    if (this.respawnAt && this.time >= this.respawnAt) {
      this.respawnAt = 0;
      this.sim.reset();
      this.ship.visible = true;
      this.opts.onEvent?.({ type: "online" });
    }
    if (this.ship.visible) this.autoFire(dt);
    this.advanceShots(dt);
    sim.advance(dt);
    this.handleEvents();
    this.advancePriwen(dt);
    this.particles.advance(dt);
    this.arcs.advance(dt);
    this.hits = this.hits.filter((h) => (h.life += dt) < h.lifetime);

    // 相机
    const aspect = this.bufW / this.bufH, vh = this.view.height;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const sx = this.shake * rand(-14, 14), sy = this.shake * rand(-14, 14);
    const cam = this.camera;
    cam.left = this.view.x - (vh * aspect) / 2 + sx; cam.right = this.view.x + (vh * aspect) / 2 + sx;
    cam.top = this.view.y + vh / 2 + sy; cam.bottom = this.view.y - vh / 2 + sy;
    cam.updateProjectionMatrix();
    const camX = this.view.x, camY = this.view.y;
    this.bg.position.set(camX * 0.4, camY * 0.4, 0);
    for (const s of this.starLayers) {
      s.position.set(camX * s.userData.parallax, camY * s.userData.parallax, 0);
      s.material.uniforms.time.value = this.time;
    }

    // 护盾外观
    const col = this.shieldColor();
    const online = sim.reduction > 0;
    this.outline.material.color.setRGB(col.r, col.g, col.b);
    this.outline.material.opacity = Math.min(sim.glow, 1);
    this.outline.visible = sim.glow > 0.001;
    this.maskMat.uniforms.maskColor.value.set(col.r, col.g, col.b, 0);
    this.maskMesh.visible = online && this.ship.visible;
    this.maskMesh.position.copy(this.ship.position);
    this.maskMesh.rotation.z = this.ship.rotation.z;

    this.drawGlow();
    this.render();
  }
  drawGlow() {
    const g = this.glow;
    g.begin(this.pxPerUnit);
    for (const s of this.shots) {
      // 弹丸画成一道连续的光迹：头部白芯，尾部沿速度方向渐隐
      const c = SHOT_COLOR[s.weapon.type], sz = 8 + Math.sqrt(s.weapon.damage) * 0.7;
      const v = Math.hypot(s.vx, s.vy) || 1, ux = s.vx / v, uy = s.vy / v;
      const len = 40 + s.weapon.speed * 0.05, step = Math.max(2, sz * 0.25);
      for (let d = 0; d < len; d += step) {
        const k = 1 - d / len;
        g.add(s.x - ux * d, s.y - uy * d, sz * (0.5 + 0.5 * k), c.r, c.g, c.b, 0.55 * k);
      }
      g.add(s.x, s.y, sz * 0.5, 1, 1, 1, 1);
    }
    this.particles.draw(g);
    this.arcs.draw(g);
    if (this.chargeLight) {
      const { size, a } = this.chargeLight;
      g.add(this.ship.position.x, this.ship.position.y, size, 150 / 255, 200 / 255, 1, a * 0.8);
    }
    g.end();
  }

  render() {
    const r = this.renderer, u = this.compMat.uniforms;
    r.setRenderTarget(this.sceneRT);
    r.render(this.world, this.camera);
    r.setRenderTarget(this.maskRT);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.maskScene, this.camera);
    r.setClearColor(0x010304, 1);

    // 命中光斑：LatticeHit.getCurrentSize() / getCurrentIntensity()
    const ppu = this.pxPerUnit;
    let n = 0;
    for (const h of this.hits) {
      if (n >= MAX_HITS) break;
      const [wx, wy] = this.toWorld(h.x, h.y);
      const [px, py] = this.toPx(wx, wy);
      const size = Math.max((h.size * (h.lifetime - h.life * 0.5)) / h.lifetime, 0);
      const intensity = Math.max((h.intensity * (h.lifetime - h.life)) / h.lifetime, 0);
      u.hits.value[n++].set(px, py, size * ppu, intensity);
    }
    u.size.value = n;

    if (this.ringFx) {
      const f = this.ringFx, k = f.t / f.dur;
      const [px, py] = this.toPx(this.ship.position.x, this.ship.position.y);
      const ease = 1 - Math.pow(1 - Math.min(1, k * 1.6), 3);
      u.ring.value.set(px, py, f.area * ease * ppu, (1 - k) * Math.min(1.2, 0.5 + f.power));
      u.ringWidth.value = 70 * ppu;
    } else {
      u.ring.value.w = 0;
    }
    r.setRenderTarget(null);
    r.render(this.compScene, this.compCam);
  }

  dispose() {
    this.renderer.dispose();
    this.sceneRT.dispose();
    this.maskRT.dispose();
  }
}
