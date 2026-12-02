// 舰级战例：每艘圣殿舰与一个原版对手各占世界里的一块场地，滚动到哪艘就演哪艘的战例。
// 镜头框住战例当前要看的对象（双方、或只看爆炸），换舰时淡出淡入，不做横向平移。
import * as THREE from "three";
import { Engine } from "../engine.js";
import { SYSTEMS } from "./systems.js";
import { buildVignettes } from "./vignettes.js";

// 数值取自 Templars/data/hulls/ship_data.csv，碰撞半径取自各舰 .ship
export const HULLS = [
  { id: "tem_martyr", name: "殉道者", title: "提灯人", size: "护卫舰", hp: 1500, armor: 350, flux: 3750, speed: 150, sys: "至死方休", collisionRadius: 84.5, mass: 150 },
  { id: "tem_jesuit", name: "耶稣士", title: "阐释者", size: "驱逐舰", hp: 2500, armor: 400, flux: 5000, speed: 90, sys: "决裂驱动", collisionRadius: 100.4, mass: 300 },
  { id: "tem_crusader", name: "十字军", title: "卫道士", size: "巡洋舰", hp: 7500, armor: 1000, flux: 10000, speed: 70, sys: "庇护之盾", collisionRadius: 109.9, mass: 800 },
  { id: "tem_chevalier", name: "枪骑士", title: "复仇者", size: "巡洋舰", hp: 12000, armor: 1200, flux: 16000, speed: 60, sys: "神引之触", collisionRadius: 184.5, mass: 2200 },
  { id: "tem_paladin", name: "帕拉丁", title: "惩戒者", size: "主力舰", hp: 16000, armor: 1400, flux: 21000, speed: 35, sys: "神圣冲锋", collisionRadius: 204.3, mass: 3000 },
  { id: "tem_archbishop", name: "大主教", title: "否决者", size: "主力舰", hp: 25000, armor: 1200, flux: 24000, speed: 50, sys: "拦截者无人机", collisionRadius: 224.7, mass: 4500 },
];
// 原版对手（starsector-core/data/hulls）
const FOE_SPEC = {
  dominator: { id: "dominator", name: "统治者", collisionRadius: 180, mass: 2250 },
  enforcer: { id: "enforcer", name: "执法者", collisionRadius: 105, mass: 500 },
};

function flareTexture() {
  const w = 512, h = 64, c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d"), img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = Math.abs((x / (w - 1)) * 2 - 1), v = Math.abs((y / (h - 1)) * 2 - 1);
      const a = Math.exp(-v * v * 9) * Math.pow(1 - u, 2.2) + Math.exp(-v * v * 60) * Math.pow(1 - u, 0.8) * 0.6;
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.min(255, a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const tex = (img, wrap = false) => {
  const t = new THREE.Texture(img);
  t.colorSpace = THREE.NoColorSpace;
  if (wrap) t.wrapS = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
};

export class GalleryScene extends Engine {
  constructor(canvas, images, opts) {
    super(canvas, images, opts);
    this.tex.lanceFringe = tex(images.lanceFringe, true);
    this.tex.lanceCore = tex(images.lanceCore, true);
    this.tex.shield = tex(images.shield);
    this.tex.shieldRing = tex(images.shieldRing);
    this.sprites.addTexture("flare", flareTexture());

    this.byId = {};
    for (const h of HULLS) {
      const s = this.addShip(images[h.id], h);
      s.enableLattice(this.tex.lattice);
      s.group.visible = false;
      this.byId[h.id] = s;
    }
    const foes = {};
    for (const [key, kind] of [["dominatorA", "dominator"], ["dominatorB", "dominator"], ["dominatorC", "dominator"],
      ["dominatorD", "dominator"], ["enforcerA", "enforcer"], ["enforcerB", "enforcer"], ["enforcerC", "enforcer"], ["enforcerD", "enforcer"]]) {
      foes[key] = this.addShip(images[kind], FOE_SPEC[kind]);
      foes[key].group.visible = false;
    }
    this.foes = foes;
    this.droneTex = images.tem_drone_interdictor;
    this.shots = [];
    this.ghosts = [];
    this.systems = {};
    for (const [id, Sys] of Object.entries(SYSTEMS)) this.systems[id] = new Sys(this, this.byId[id]);
    this.vignettes = buildVignettes(this, this.byId, foes);
    this.focus = null;
    this.fade = 1;     // 换舰时的黑场：0 = 全黑
    this.cam = null;   // 当前镜头（世界坐标中心与视野高度），平滑跟随目标框
    this.initRangeRing();
  }

  emit(e) { this.opts.onEvent?.(e); }

  /** 射程圈：枪骑士战例里标出 800 与 1600 */
  initRangeRing() {
    const n = 160, pos = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.ring = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0xf6ee8b, dashSize: 22, gapSize: 16, transparent: true, opacity: 0.45 }));
    this.ring.renderOrder = 4;
    this.ring.visible = false;
    this.world.add(this.ring);
    this.ringR = 0;
  }

  updateRing(dt) {
    const want = this.rangeRing?.r ?? 0;
    this.ringR += (want - this.ringR) * Math.min(1, dt * 4);
    const s = this.rangeRing?.ship;
    this.ring.visible = !!s && this.ringR > 20;
    if (!this.ring.visible) return;
    const [ox, oy] = s.toWorld(0, 44), pos = this.ring.geometry.attributes.position, n = pos.count;
    for (let i = 0; i < n; i++) {
      const a = s.facing + ((i / (n - 1)) - 0.5) * 0.7; // 炮口前方 ±20° 的一段弧
      pos.setXYZ(i, ox + Math.cos(a) * this.ringR, oy + Math.sin(a) * this.ringR, 0);
    }
    pos.needsUpdate = true;
    this.ring.computeLineDistances();
  }

  /** 换舰：先黑场，再把新战例摆好、从头开始 */
  setFocus(id) {
    if (id === this.focus) return;
    if (this.instant) { this.focus = id; this.restart(); this.fade = 1; return; }
    this.next = id;
    this.fadeDir = -1;
  }

  /** 舰船按钮：重演当前战例 */
  trigger(id) {
    if (id !== this.focus) { this.setFocus(id); return; }
    this.restart();
  }

  restart() {
    for (const sys of Object.values(this.systems)) sys.reset();
    for (const s of this.ships) s.group.visible = false;
    for (const s of this.ships) { s.hull.material.color.setRGB(1, 1, 1); s.vx = s.vy = s.spin = 0; }
    this.shots = [];
    this.rangeRing = null;
    this.hits = [];
    const v = this.vignettes[this.focus];
    if (!v) return;
    v.start();
    this.cam = null;
    this.emit({ type: "vignette", id: this.focus });
  }
  fireShot(weapon, fx, fy, tx, ty, target, onHit) {
    const d = Math.hypot(tx - fx, ty - fy) || 1;
    this.shots.push({ weapon, x: fx, y: fy, vx: ((tx - fx) / d) * weapon.speed, vy: ((ty - fy) / d) * weapon.speed, target, onHit, t: 0 });
  }

  /** ship.addAfterimage：当前舰体位置留一张加法副本，duration 秒内淡出 */
  afterimage(ship, color, duration) {
    if (this.ghosts.length > 80) return;
    const m = new THREE.Mesh(ship.geo, new THREE.MeshBasicMaterial({
      map: ship.tex, color: new THREE.Color(color.r, color.g, color.b), transparent: true, opacity: color.a * 4,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    m.position.copy(ship.group.position);
    m.rotation.z = ship.group.rotation.z;
    m.renderOrder = -1;
    this.world.add(m);
    this.ghosts.push({ m, t: 0, d: duration, a: color.a * 4 });
  }

  /** TEM_BoxBasedUtils.spawnExplosion（与 lattice/priwen.js 相同的铺法） */
  spawnExplosion(x, y, color, size, maxDuration) {
    const base = 20 + (60 * size) / 500;
    const count = Math.max(5, (((size / 2) * (size / 2)) / (base * 0.66 * (base * 0.66))) * 6);
    const names = ["exp0", "exp1", "exp2", "ring", "sq"];
    for (let i = 0; i < Math.min(count, 300); i++) {
      let idx = Math.floor(Math.random() * (names.length - 1));
      if (idx === 3) idx = Math.floor(Math.random() * (names.length - 1));
      let orig = base + base * Math.random(), end = orig * 1.25;
      if (idx === 3) { end = orig * 3; orig = end / 10; }
      const a = Math.random() * Math.PI * 2, d = idx === 3 || i < 5 ? 0 : (size / 4) * Math.random();
      this.sprites.add(names[idx], { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, size: orig, growth: (end - orig) / maxDuration,
        rot: Math.random() * Math.PI * 2, brightness: 0.2, alpha: color.a, out: maxDuration, color });
    }
  }

  addDrone(owner) {
    const t = tex(this.droneTex);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(this.droneTex.width, this.droneTex.height),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    this.world.add(mesh);
    return { mesh, owner };
  }

  removeDrone(d) {
    this.world.remove(d.mesh);
    d.mesh.geometry.dispose();
    d.mesh.material.map.dispose();
    d.mesh.material.dispose();
  }

  update(dt) {
    // 换舰黑场：0.35 秒压黑，换场，再 0.5 秒亮起
    if (this.fadeDir < 0) {
      this.fade = Math.max(0, this.fade - dt / 0.35);
      if (this.fade <= 0) { this.focus = this.next; this.restart(); this.fadeDir = 1; }
    } else if (this.fadeDir > 0) {
      this.fade = Math.min(1, this.fade + dt / 0.5);
      if (this.fade >= 1) this.fadeDir = 0;
    }
    const v = this.vignettes[this.focus];
    if (v) {
      v.advance(dt);
      if (v.done) { this.holdAfter = (this.holdAfter ?? 0) + dt; if (this.holdAfter > 0.4) { this.holdAfter = 0; this.restart(); } }
    }
    for (const sys of Object.values(this.systems)) sys.advance(dt);
    this.advanceShots(dt);
    this.updateRing(dt);
    for (const g of this.ghosts) {
      g.t += dt;
      g.m.material.opacity = g.a * Math.max(0, 1 - g.t / g.d);
    }
    this.ghosts = this.ghosts.filter((g) => {
      if (g.t < g.d) return true;
      this.world.remove(g.m);
      g.m.material.dispose();
      return false;
    });
    this.updateCamera(dt);
  }

  /** 镜头：把战例当前要看的框（加边距）放进画面右侧 62% 的区域；左侧留给说明栏 */
  updateCamera(dt) {
    const v = this.vignettes[this.focus];
    if (!v) return;
    const f = v.frame(), aspect = this.bufW / this.bufH;
    const w = f.x1 - f.x0 + f.pad * 2, h = f.y1 - f.y0 + f.pad * 2;
    const usable = 0.62;                                    // 画面右侧可用宽度比例
    const usableH = 0.7;                                    // 底部 30% 有舰船按钮与舰船卡
    const height = Math.max(h / usableH, w / (aspect * usable), 900);
    const cx = (f.x0 + f.x1) / 2, cy = (f.y0 + f.y1) / 2;
    // 让框的中心落在可用区域（画面右侧）的中心：画面中心比框中心靠左 (1 − usable) ÷ 2 个画面宽
    const viewW = height * aspect;
    // 竖直方向：框的中心放在画面上部 43% 处，避开底部的按钮与卡片
    const want = { x: cx - viewW * ((1 - usable) / 2), y: cy - height * 0.07, h: height };
    if (!this.cam) this.cam = { ...want };
    const k = Math.min(1, dt * 2.2);
    this.cam.x += (want.x - this.cam.x) * k;
    this.cam.y += (want.y - this.cam.y) * k;
    this.cam.h += (want.h - this.cam.h) * k;
    this.setView(this.cam.h, this.cam.x, this.cam.y);
    this.renderer.domElement.style.opacity = this.fade.toFixed(3);
  }

  advanceShots(dt) {
    const alive = [];
    for (const s of this.shots) {
      const steps = Math.max(1, Math.ceil((s.weapon.speed * dt) / 5));
      let hit = false;
      for (let i = 0; i < steps && !hit; i++) {
        s.x += (s.vx * dt) / steps;
        s.y += (s.vy * dt) / steps;
        if (s.target && s.target.group.visible && s.target.onHull(s.x, s.y)) { s.onHit?.(s.x, s.y); hit = true; }
        // 护盾挡下：对手的护盾覆盖了弹丸位置（onHit 自己判断护盾与船体）
        else if (s.target?.shieldOwner?.shield?.covers(s.x, s.y)) { s.onHit?.(s.x, s.y); hit = true; }
      }
      s.t += dt;
      if (!hit && s.t < 3) alive.push(s);
    }
    this.shots = alive;
  }

  drawExtra(g) {
    for (const s of this.shots) {
      const c = s.weapon.color, sz = 8 + Math.sqrt(s.weapon.damage) * 0.7;
      const v = Math.hypot(s.vx, s.vy) || 1, ux = s.vx / v, uy = s.vy / v;
      const len = 40 + s.weapon.speed * 0.05, step = Math.max(2, sz * 0.25);
      for (let d = 0; d < len; d += step) {
        const k = 1 - d / len;
        g.add(s.x - ux * d, s.y - uy * d, sz * (0.5 + 0.5 * k), c.r, c.g, c.b, 0.55 * k);
      }
      g.add(s.x, s.y, sz * 0.5, 1, 1, 1, 1);
    }
  }
}
