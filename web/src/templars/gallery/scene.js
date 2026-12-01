// 舰船图鉴：圣殿骑士团各舰级按同一比例排成一列（1 贴图像素 = 1 游戏单位），镜头对准哪艘，哪艘就循环演示自己的舰船系统
import * as THREE from "three";
import { Engine } from "../engine.js";
import { rand } from "../lattice/fx.js";
import { SYSTEMS } from "./systems.js";

// 数值取自 Templars/data/hulls/ship_data.csv，碰撞半径取自各舰 .ship
export const HULLS = [
  { id: "tem_martyr", name: "殉道者", title: "提灯人", size: "护卫舰", hp: 1500, armor: 350, flux: 3750, speed: 150, sys: "至死方休", collisionRadius: 84.5 },
  { id: "tem_jesuit", name: "耶稣士", title: "阐释者", size: "驱逐舰", hp: 2500, armor: 400, flux: 5000, speed: 90, sys: "决裂驱动", collisionRadius: 100.4 },
  { id: "tem_crusader", name: "十字军", title: "卫道士", size: "巡洋舰", hp: 7500, armor: 1000, flux: 10000, speed: 70, sys: "庇护之盾", collisionRadius: 109.9 },
  { id: "tem_chevalier", name: "枪骑士", title: "复仇者", size: "巡洋舰", hp: 12000, armor: 1200, flux: 16000, speed: 60, sys: "神引之触", collisionRadius: 184.5 },
  { id: "tem_paladin", name: "帕拉丁", title: "惩戒者", size: "主力舰", hp: 16000, armor: 1400, flux: 21000, speed: 35, sys: "神圣冲锋", collisionRadius: 204.3 },
  { id: "tem_archbishop", name: "大主教", title: "否决者", size: "主力舰", hp: 25000, armor: 1200, flux: 24000, speed: 50, sys: "拦截者无人机", collisionRadius: 224.7 },
  { id: "tem_teuton", name: "条顿", title: "", size: "战机", hp: 1000, armor: 100, flux: 800, speed: 150, sys: "", collisionRadius: 40 },
];
const GAP = 520; // 舰与舰之间留出系统演示的空间

export class GalleryScene extends Engine {
  constructor(canvas, images, opts) {
    super(canvas, images, opts);
    for (const k of ["lanceFringe", "lanceCore"]) {
      const t = new THREE.Texture(images[k]);
      t.colorSpace = THREE.NoColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.needsUpdate = true;
      this.tex[k] = t;
    }
    this.flareTex();
    this.byId = {};
    let x = 0, maxH = 0;
    for (const h of HULLS) {
      if (h.id === "tem_teuton") continue;
      const s = this.addShip(images[h.id], h);
      s.enableLattice(this.tex.lattice);
      x += s.w / 2;
      s.homeX = x; s.homeY = 0;
      x += s.w / 2 + GAP;
      maxH = Math.max(maxH, s.h);
      this.byId[h.id] = s;
    }
    // 条顿：大主教的随从，停在它右后方
    const arch = this.byId.tem_archbishop;
    const teuton = this.addShip(images.tem_teuton, HULLS.find((h) => h.id === "tem_teuton"));
    teuton.homeX = arch.homeX + arch.w / 2 + 70; teuton.homeY = -arch.h * 0.3;
    this.byId.tem_teuton = teuton;
    const first = this.ships[0];
    this.lineup = { cx: (first.homeX + arch.homeX) / 2, height: maxH, width: arch.homeX - first.homeX };
    for (const s of this.ships) {
      s.group.position.set(s.homeX, s.homeY, 0);
      s.seed = Math.random() * 100;
      s.offsetY = 0;
    }
    this.droneTex = images.tem_drone_interdictor;
    this.shots = [];
    this.ghosts = [];
    this.focus = null;
    this.systems = {};
    for (const [id, Sys] of Object.entries(SYSTEMS)) if (this.byId[id]) this.systems[id] = new Sys(this, this.byId[id]);
    this.loopAt = 0;
  }

  /** 光斑贴图（与 lattice/scene.js 的 makeFlareTexture 相同），给 sprites 加一张 flare */
  flareTex() {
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
    this.sprites.addTexture("flare", t);
  }

  emit(e) { this.opts.onEvent?.(e); }

  setFocus(id) {
    this.focus = id;
    this.loopAt = this.time + 0.6; // 对准后稍等再演示
  }

  trigger(id) {
    const sys = this.systems[id];
    if (sys && !sys.busy) sys.start();
  }

  /** 弹丸：onHit 在命中 target 舰体时调用；target 为空则一直飞到射程外 */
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
    const tex = ["exp0", "exp1", "exp2", "ring", "sq"];
    for (let i = 0; i < Math.min(count, 300); i++) {
      let idx = Math.floor(Math.random() * (tex.length - 1));
      if (idx === 3) idx = Math.floor(Math.random() * (tex.length - 1));
      let orig = base + base * Math.random(), end = orig * 1.25;
      if (idx === 3) { end = orig * 3; orig = end / 10; }
      const a = Math.random() * Math.PI * 2, d = idx === 3 || i < 5 ? 0 : (size / 4) * Math.random();
      this.sprites.add(tex[idx], { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, size: orig, growth: (end - orig) / maxDuration,
        rot: Math.random() * Math.PI * 2, brightness: 0.2, alpha: color.a, out: maxDuration, color });
    }
  }

  addDrone(owner) {
    const t = new THREE.Texture(this.droneTex);
    t.colorSpace = THREE.NoColorSpace;
    t.needsUpdate = true;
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
    const still = this.opts.reducedMotion;
    for (const s of this.ships) {
      const sys = this.systems[s.spec.id];
      if (sys?.drives) continue; // 系统接管了位置（冲锋、闪进）
      const t = this.time + s.seed;
      s.group.position.set(s.homeX + (still ? 0 : Math.sin(t * 0.21) * 6),
        s.homeY + s.offsetY + (still ? 0 : Math.sin(t * 0.17) * 5), 0);
      s.group.rotation.z = still ? 0 : Math.sin(t * 0.13) * 0.02;
    }
    for (const sys of Object.values(this.systems)) sys.advance(dt);
    // 对准的那艘循环演示：上一轮结束后隔一段时间再来一次
    const sys = this.systems[this.focus];
    if (sys && sys.busy) this.loopAt = this.time + sys.rest;
    else if (sys && !sys.drives && this.time >= this.loopAt) sys.start();

    this.advanceShots(dt);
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
  }

  advanceShots(dt) {
    const alive = [];
    for (const s of this.shots) {
      const steps = Math.max(1, Math.ceil((s.weapon.speed * dt) / 5));
      let hit = false;
      for (let i = 0; i < steps && !hit; i++) {
        s.x += (s.vx * dt) / steps;
        s.y += (s.vy * dt) / steps;
        if (s.target && s.target.onHull(s.x, s.y)) {
          s.onHit?.(s.x, s.y);
          hit = true;
        }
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

  frame(dt) {
    this.lastDt = dt;
    super.frame(dt);
  }
}

export { rand };
