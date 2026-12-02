// Three.js 3D 物理墙皮碎裂剥落 + 阶段 A「露出一角（仅剥落 3~4 处局部大块，保留 ~72% 完好墙皮）+ 缓慢沉重真纵深 3D 字符深渊」
// + 阶段 A→B 1.15s 无缝平滑演进（零硬切！）+ 阶段 B「混乱密集暗红 3D 深渊 + 高频暴力切片北极星徽记」

import * as THREE from "three";
import { clamp01 } from "../core/timeline.js";

function fastHash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** 墙皮表层纹理（与北极星暗色网页质感一致，带极细星图线与暗化排版残痕） */
function buildPlasterTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 576;
  const g = c.getContext("2d");

  g.fillStyle = "#04080f";
  g.fillRect(0, 0, c.width, c.height);

  const rad = g.createRadialGradient(512, 288, 30, 512, 288, 520);
  rad.addColorStop(0, "rgba(18, 34, 48, 0.42)");
  rad.addColorStop(0.6, "rgba(7, 14, 24, 0.28)");
  rad.addColorStop(1, "rgba(2, 4, 9, 0.90)");
  g.fillStyle = rad;
  g.fillRect(0, 0, c.width, c.height);

  g.strokeStyle = "rgba(170, 214, 232, 0.14)";
  g.lineWidth = 1;
  g.beginPath(); g.arc(512, 240, 210, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(512, 240, 290, -0.8, 1.9); g.stroke();
  g.beginPath(); g.moveTo(0, 52); g.lineTo(1024, 52); g.stroke();

  g.font = '13px Consolas, "Microsoft YaHei", sans-serif';
  for (let i = 0; i < 16; i++) {
    const y = 78 + i * 29;
    g.fillStyle = i % 3 === 0 ? "rgba(6, 9, 14, 0.94)" : "rgba(130, 168, 184, 0.13)";
    if (i % 3 === 0) g.fillRect(140 + (i * 37) % 240, y - 11, 210 + (i * 53) % 260, 14);
    else g.fillText("FARER PUBLIC ARCHIVE // CELESTINE // 0x7F3A // N.00██", 110 + (i * 61) % 340, y);
  }

  let s = 51923;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = rand() > 0.5 ? "rgba(190, 224, 238, 0.045)" : "rgba(0, 0, 0, 0.18)";
    g.fillRect(rand() * c.width, rand() * c.height, 1.5 + rand() * 2, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 阶段 A 3D 纵深字符深渊的侧壁/深层高密字符贴图（可平铺滚动，呈现强收敛透视感） */
function buildCharStratumTexture(seed, redBias = false) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 512, 512);

  let s = seed;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const phrases = [
    "CELESTITE DETECTED",
    "CELESTITE DETECTED  ×47",
    "CELESTITE DETECTED  ×208",
    "04:17:21.994  REWIND",
    "0x7F3A // N.00██",
    "CELE▯TITE DET▯C",
    "ACCESS DENIED // 0x7F3A",
  ];

  g.font = 'bold 15px Consolas, "Cascadia Mono", monospace';
  for (let y = 18; y < 506; y += 20) {
    if (rand() < 0.25) {
      const x = rand() * 120;
      const w = 140 + rand() * 260;
      g.fillStyle = "rgba(2, 2, 4, 0.96)";
      g.fillRect(x, y - 13, w, 17);
      g.fillStyle = redBias ? "rgba(220, 32, 44, 0.72)" : "rgba(186, 48, 56, 0.48)";
      g.fillRect(x, y - 13, 3, 17);
      continue;
    }
    if (rand() < 0.14) continue;
    const isRed = redBias ? rand() < 0.78 : rand() < 0.30;
    const ts = isRed ? "04:17:21.994" : `04:17:22.0${16 + Math.floor(rand() * 3)}`;
    const x = 10 + rand() * 48;
    g.fillStyle = isRed ? "rgba(236, 46, 58, 0.92)" : "rgba(118, 184, 206, 0.82)";
    g.fillText(ts, x, y);
    g.fillStyle = isRed ? "rgba(255, 86, 94, 0.94)" : "rgba(170, 220, 236, 0.86)";
    g.fillText(phrases[Math.floor(rand() * phrases.length)], x + 126, y);
  }

  for (let i = 0; i < 3; i++) {
    g.fillStyle = "rgba(1, 1, 3, 0.98)";
    g.fillRect(rand() * 200, rand() * 440, 150 + rand() * 220, 22 + rand() * 24);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 阶段 B 混乱暗红深渊用的密集血红残码瀑布贴图 */
function buildCrimsonCascadeTexture(seed) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(8, 1, 3, 0.84)";
  g.fillRect(0, 0, 256, 512);

  let s = seed;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  g.font = 'bold 13px Consolas, monospace';
  for (let y = 16; y < 504; y += 16) {
    if (rand() < 0.30) {
      g.fillStyle = "#010001";
      g.fillRect(6 + rand() * 30, y - 12, 110 + rand() * 120, 14);
    } else {
      const bright = rand() < 0.36;
      g.fillStyle = bright ? "rgba(255, 52, 64, 0.92)" : "rgba(168, 22, 34, 0.62)";
      const str = rand() < 0.45
        ? `04:17:21.994  0x7F3A`
        : rand() < 0.72
          ? `CELESTITE  N.00██`
          : `ERR▯▯  ${Math.floor(rand() * 9999).toString(16).toUpperCase().padStart(4, "0")}  ██`;
      g.fillText(str, 10 + (rand() - 0.5) * 16, y);
    }
  }
  g.strokeStyle = "rgba(220, 32, 46, 0.42)";
  g.lineWidth = 1.5;
  g.strokeRect(1, 1, 254, 510);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildCrimsonCrestCanvas(img) {
  const c = document.createElement("canvas");
  const S = 256;
  c.width = S;
  c.height = S;
  const g = c.getContext("2d");
  g.drawImage(img, 20, 20, S - 40, S - 40);
  g.globalCompositeOperation = "source-in";
  const grad = g.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S * 0.48);
  grad.addColorStop(0, "#ff626c");
  grad.addColorStop(0.5, "#e01a2a");
  grad.addColorStop(1, "#7a0812");
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return c;
}

export class AbyssStage {
  constructor() {
    this.W = 1280;
    this.H = 720;
    this.mode = "idle"; // idle | shatter | abyss | overload | ruin
    this.t = 0;
    this.phaseT = 0;
    this.transitionT = 1.2;
    this.ruinT = 0; // 阶段 D 劫后余生渐醒计时（0..2.8s，示波线从彻底平直死线里缓慢起搏）
    this.mx = 0;
    this.my = 0;
    this.traceDist = 0.042;
    this.anchorNx = 0; // 按钮孤岛在墙皮坐标中的归一化中心 (-0.5..0.5)
    this.anchorNy = -0.06;

    this.compCanvas = document.createElement("canvas");
    this.compCanvas.width = this.W;
    this.compCanvas.height = this.H;
    this.compCtx = this.compCanvas.getContext("2d");

    // 阶段 A→B 无缝融合用的离屏第二缓冲
    this.blendCanvas = document.createElement("canvas");
    this.blendCanvas.width = this.W;
    this.blendCanvas.height = this.H;
    this.blendCtx = this.blendCanvas.getContext("2d");

    this.crestCanvas = null;
    const crestImg = new Image();
    crestImg.onload = () => { this.crestCanvas = buildCrimsonCrestCanvas(crestImg); };
    crestImg.src = "faction/crest.png";

    this.threeCanvas = document.createElement("canvas");
    this.threeCanvas.width = this.W;
    this.threeCanvas.height = this.H;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.threeCanvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.W, this.H, false);

    this.initCharVoidScene();
    this.initShatterScene();
    this.initAbyssScene();
  }

  /** 阶段 A 墙皮破洞背后的「真正收敛透视 + 缓慢沉重推进的 3D 字符深渊」（绝非光速糊脸广告牌） */
  initCharVoidScene() {
    this.charVoidScene = new THREE.Scene();
    this.charVoidScene.background = new THREE.Color(0x020307);
    this.charVoidScene.fog = new THREE.FogExp2(0x020307, 0.032);

    // 50° 沉稳建筑透视视角，制造望进深不见底裂隙的眩晕纵深
    this.charVoidCam = new THREE.PerspectiveCamera(50, this.W / this.H, 0.1, 130);
    this.charVoidCam.position.set(0, 0, 6.0);

    const texA = buildCharStratumTexture(1103, false);
    const texB = buildCharStratumTexture(2207, false);
    const texRed = buildCharStratumTexture(3319, true);
    texA.repeat.set(2, 2);
    texB.repeat.set(2, 2);
    texRed.repeat.set(2, 2);
    this.charTexList = [texA, texB, texRed];

    this.charPlanes = [];
    let s = 7381;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

    // 1. 左右收敛深渊字符峭壁（真正指向远方灭点的斜向 3D 纵深字符壁！）
    const wallSpecs = [
      // 左深渊峭壁（多段纵深排布）
      { x: -7.2, y: 0.4, z: -12, rx: 0, ry: 0.72, rz: 0.03, w: 22, h: 11, tex: texA, vz: 1.8 },
      { x: -7.8, y: -0.6, z: -34, rx: 0, ry: 0.68, rz: -0.02, w: 24, h: 13, tex: texB, vz: 1.8 },
      { x: -5.2, y: 1.6, z: -22, rx: 0.06, ry: 0.62, rz: 0.04, w: 18, h: 9, tex: texRed, vz: 2.2 },
      // 右深渊峭壁
      { x: 7.2, y: -0.3, z: -14, rx: 0, ry: -0.72, rz: -0.03, w: 22, h: 11, tex: texB, vz: 1.8 },
      { x: 7.8, y: 0.5, z: -36, rx: 0, ry: -0.68, rz: 0.02, w: 24, h: 13, tex: texA, vz: 1.8 },
      { x: 5.4, y: -1.4, z: -24, rx: -0.05, ry: -0.62, rz: -0.04, w: 18, h: 9, tex: texRed, vz: 2.2 },
      // 上下深渊斜顶与斜底
      { x: 0, y: 6.4, z: -24, rx: 0.66, ry: 0, rz: 0, w: 24, h: 28, tex: texA, vz: 1.6 },
      { x: 0, y: -6.4, z: -24, rx: -0.66, ry: 0, rz: 0, w: 24, h: 28, tex: texB, vz: 1.6 },
    ];
    for (const sp of wallSpecs) {
      const mat = new THREE.MeshBasicMaterial({
        map: sp.tex,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sp.w, sp.h), mat);
      mesh.position.set(sp.x, sp.y, sp.z);
      mesh.rotation.set(sp.rx, sp.ry, sp.rz);
      this.charVoidScene.add(mesh);
    }

    // 2. 纵深悬停的 24 层缓慢漂移字符断层与立体黑块（Z = -6 至 -62，缓慢沉重推进 vz = 1.6..3.0）
    const blkMat = new THREE.MeshBasicMaterial({ color: 0x010103, side: THREE.DoubleSide });
    const blkEdgeMat = new THREE.LineBasicMaterial({ color: 0x9c1c28, transparent: true, opacity: 0.55 });
    for (let i = 0; i < 24; i++) {
      const isBlk = i % 3 === 0;
      const w = isBlk ? (2.2 + rand() * 4.4) : (4.8 + rand() * 5.6);
      const h = isBlk ? (0.5 + rand() * 1.4) : (3.6 + rand() * 4.6);
      const geo = new THREE.PlaneGeometry(w, h);
      const mesh = isBlk
        ? new THREE.Mesh(geo, blkMat)
        : new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
            map: this.charTexList[i % 3],
            transparent: true,
            opacity: 0.68,
            side: THREE.DoubleSide,
            depthWrite: false,
          }));
      if (isBlk) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), blkEdgeMat));
      const z = -6 - (i / 24) * 56;
      const x = (rand() - 0.5) * 11.5;
      const y = (rand() - 0.5) * 7.5;
      mesh.position.set(x, y, z);
      mesh.rotation.set((rand() - 0.5) * 0.16, (rand() - 0.5) * 0.36, (rand() - 0.5) * 0.08);
      this.charVoidScene.add(mesh);
      this.charPlanes.push({
        mesh,
        vz: 1.6 + rand() * 1.5, // 沉重缓慢，绝非光速飞驰
        baseX: x,
        seed: i * 19.3,
      });
    }

    // 3. 强收敛纵深透视引导细线（从四周墙皮边缘直指远方灭点 Z = -70）
    const rayPts = [];
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const rx = Math.cos(ang) * (8.5 + (i % 3) * 2.4);
      const ry = Math.sin(ang) * (5.6 + (i % 2) * 2.0);
      rayPts.push(rx, ry, 2, rx * 0.14, ry * 0.14, -72);
    }
    const rayGeo = new THREE.BufferGeometry();
    rayGeo.setAttribute("position", new THREE.Float32BufferAttribute(rayPts, 3));
    this.charVoidScene.add(new THREE.LineSegments(
      rayGeo,
      new THREE.LineBasicMaterial({ color: 0x3b6878, transparent: true, opacity: 0.36 }),
    ));
  }

  /** Three.js 3D 墙皮碎裂剥落场景（48 块厚重多边形墙皮碎片） */
  initShatterScene() {
    this.shatterScene = new THREE.Scene();
    const aspect = this.W / this.H;
    this.shatterCam = new THREE.PerspectiveCamera(44, aspect, 0.1, 40);
    this.shatterCam.position.set(0, 0, 5.0);

    const hWorld = 2 * Math.tan(THREE.MathUtils.degToRad(22)) * 5.0;
    const wWorld = hWorld * aspect;
    this.wWorld = wWorld;
    this.hWorld = hWorld;

    const amb = new THREE.AmbientLight(0xa4c8d8, 0.95);
    const dir = new THREE.DirectionalLight(0xff727c, 1.45);
    dir.position.set(2.5, 4.0, 6.0);
    const rim = new THREE.DirectionalLight(0x4cb8dc, 0.75);
    rim.position.set(-4.0, -2.0, 3.0);
    this.shatterScene.add(amb, dir, rim);

    const plasterTex = buildPlasterTexture();
    this.frontMat = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.88, metalness: 0.08 });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0x16070a,
      emissive: 0x520912,
      emissiveIntensity: 0.58,
      roughness: 0.75,
    });

    const cols = 8;
    const rows = 6;
    let s = 91823;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

    const pts = [];
    for (let r = 0; r <= rows; r++) {
      const rowArr = [];
      for (let c = 0; c <= cols; c++) {
        let nx = c / cols - 0.5;
        let ny = 0.5 - r / rows;
        if (c > 0 && c < cols) nx += (rand() - 0.5) * (0.54 / cols);
        if (r > 0 && r < rows) ny += (rand() - 0.5) * (0.54 / rows);
        rowArr.push([nx * wWorld, ny * hWorld]);
      }
      pts.push(rowArr);
    }

    this.shards = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const p00 = pts[r][c], p10 = pts[r][c + 1], p11 = pts[r + 1][c + 1], p01 = pts[r + 1][c];
        const poly = [p00, p01, p11, p10];
        const cx = (p00[0] + p10[0] + p11[0] + p01[0]) * 0.25;
        const cy = (p00[1] + p10[1] + p11[1] + p01[1]) * 0.25;
        const nx = cx / wWorld, ny = cy / hWorld;

        const shape = new THREE.Shape();
        shape.moveTo(poly[0][0] - cx, poly[0][1] - cy);
        for (let i = 1; i < poly.length; i++) shape.lineTo(poly[i][0] - cx, poly[i][1] - cy);
        shape.closePath();

        const geom = new THREE.ExtrudeGeometry(shape, {
          depth: 0.055,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.006,
          bevelSegments: 1,
        });
        const pos = geom.attributes.position;
        const uv = geom.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          uv.setXY(i, (pos.getX(i) + cx) / wWorld + 0.5, (pos.getY(i) + cy) / hWorld + 0.5);
        }
        uv.needsUpdate = true;

        const mesh = new THREE.Mesh(geom, [this.frontMat, edgeMat]);
        mesh.position.set(cx, cy, -0.055);
        this.shatterScene.add(mesh);

        // 记录该多边形在 1280×720 屏幕像素空间中的精确锯齿顶点，供阶段 A 模板镂空露出背后 3D 字符深渊！
        const polyPx = poly.map(([wx, wy]) => [
          (wx / wWorld + 0.5) * this.W,
          (0.5 - wy / hWorld) * this.H,
        ]);

        this.shards.push({
          mesh, nx, ny, polyPx, tier: "hold",
          ox: cx, oy: cy, oz: -0.055,
          delayA: rand() * 0.13,
          delayB: rand() * 0.18,
          vx: (nx * 0.72 + (rand() - 0.5) * 0.45),
          vy0: -0.38 - rand() * 0.42,
          vz: 0.35 + rand() * 0.58,
          vrx: 1.5 + rand() * 2.4,
          vry: (rand() - 0.5) * 2.5,
          vrz: (rand() - 0.5) * 1.7,
          state: "intact",
          fallT: 0,
        });
      }
    }
    this.assignShardTiers(0, -0.06);
  }

  /** 实时采样当前真实视口（星海 + 涂黑正文 + 终端记录 + 致谢残影）生成 1:1 碎片正面贴图，让掉落的 3D 碎片真正带着网页原内容！ */
  captureRealPageTexture() {
    const c = document.createElement("canvas");
    c.width = this.W;
    c.height = this.H;
    const g = c.getContext("2d");
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const sx = this.W / vw;
    const sy = this.H / vh;

    // 1. 底色与实时 #sky 星海画布
    g.fillStyle = "#02050a";
    g.fillRect(0, 0, this.W, this.H);
    const skyCanvas = document.getElementById("sky");
    if (skyCanvas && skyCanvas.width > 0) {
      g.save();
      g.globalAlpha = 0.65;
      g.drawImage(skyCanvas, 0, 0, this.W, this.H);
      g.restore();
    }

    // 2. 绘制终端背景与左侧发丝线
    const probe = document.querySelector("#celestine .probe");
    if (probe) {
      const pr = probe.getBoundingClientRect();
      if (pr.bottom > 0 && pr.top < vh) {
        g.fillStyle = "rgba(2, 6, 12, 0.82)";
        g.fillRect(pr.left * sx, pr.top * sy, pr.width * sx, pr.height * sy);
        g.fillStyle = "rgba(186, 72, 78, 0.45)";
        g.fillRect(pr.left * sx, pr.top * sy, 1.5, pr.height * sy);
      }
    }

    // 3. 逐个绘制视口内可见的真实文本行与涂黑块（精确对齐屏幕坐标）
    const main = document.querySelector("main");
    if (main) {
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let node;
      let count = 0;
      while ((node = walker.nextNode()) && count < 900) {
        const txt = node.nodeValue;
        if (!txt || !txt.trim()) continue;
        const p = node.parentElement;
        if (!p || p.closest(".redzone, script, style, svg")) continue;
        if (p.classList.contains("dom-ch") && p.classList.contains("blk")) continue;
        if (p.classList.contains("rumor") && p.classList.contains("redacted-slam")) continue;
        const pr = p.getBoundingClientRect();
        if (pr.bottom < 0 || pr.top > vh || pr.width <= 0 || pr.height <= 0) continue;

        range.selectNodeContents(node);
        const rr = range.getBoundingClientRect();
        if (rr.width <= 0 || rr.height <= 0 || rr.bottom < 0 || rr.top > vh) continue;

        const cs = getComputedStyle(p);
        const fs = Math.max(8, parseFloat(cs.fontSize || "13") * sy);
        g.font = `${cs.fontWeight || 400} ${fs.toFixed(1)}px ${cs.fontFamily || "Consolas, sans-serif"}`;
        g.fillStyle = cs.color || "#c8dce4";
        g.textBaseline = "top";
        g.fillText(txt.trim(), rr.left * sx, rr.top * sy, Math.max(20, rr.width * sx + 8));
        count++;
      }

      // 绘制屏幕上所有实心漆黑涂黑块（.dom-ch.blk 与 .rumor.redacted-slam）
      const blacks = main.querySelectorAll(".dom-ch.blk, .rumor.redacted-slam");
      for (const b of blacks) {
        const br = b.getBoundingClientRect();
        if (br.bottom < 0 || br.top > vh || br.width <= 0) continue;
        g.fillStyle = "#010103";
        g.fillRect(br.left * sx - 1, br.top * sy - 1, br.width * sx + 2, br.height * sy + 2);
        g.strokeStyle = "rgba(176, 30, 42, 0.36)";
        g.lineWidth = 0.8;
        g.strokeRect(br.left * sx - 1, br.top * sy - 1, br.width * sx + 2, br.height * sy + 2);
      }
    }

    if (this.frontMat.map) this.frontMat.map.dispose();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.frontMat.map = tex;
    this.frontMat.needsUpdate = true;
  }

  /** 按按钮的真实屏幕位置动态分配碎片归属：阶段 A 仅砸掉 4 处局部破洞（~28%面积），保留 ~72% 真实网页原样！ */
  assignShardTiers(anchorNx, anchorNy) {
    this.anchorNx = anchorNx;
    this.anchorNy = anchorNy;

    // 3 处精心挑出的局部破洞中心（左上角裂口、右中侧撕裂口、左下/右下边角掉块）
    const holes = [
      { x: -0.34, y: 0.27, r: 0.17 },
      { x: 0.34, y: 0.14, r: 0.17 },
      { x: -0.32, y: -0.28, r: 0.14 },
      { x: 0.30, y: -0.30, r: 0.13 },
    ];

    for (const s of this.shards) {
      // 紧贴按钮原位的孤岛绝对保护，绝不在阶段 A 碎裂
      const nearBtn = Math.abs(s.nx - anchorNx) < 0.22 && Math.abs(s.ny - anchorNy) < 0.15;
      if (nearBtn) {
        s.tier = "island";
        s.delayB = 0.24; // 阶段 B 最后一批坍塌
        continue;
      }
      const inHole = holes.some((h) => Math.hypot((s.nx - h.x) * 1.1, s.ny - h.y) < h.r);
      s.tier = inHole ? "holeA" : "hold";
      // 阶段 B 按距离破洞从近到远向外连锁崩塌（像裂痕迅速蔓延把剩下 72% 墙皮全部扯垮）
      const minHoleDist = Math.min(...holes.map((h) => Math.hypot(s.nx - h.x, s.ny - h.y)));
      s.delayB = clamp01(minHoleDist / 0.55) * 0.22;
    }
  }

  /** 阶段 B：混乱、密集、令人窒息的深远暗红 3D 不可名状数字深渊（沉重缓慢移动，强空间感） */
  initAbyssScene() {
    this.abyssScene = new THREE.Scene();
    this.abyssScene.background = new THREE.Color(0x0b0104);
    this.abyssScene.fog = new THREE.FogExp2(0x1f0208, 0.026);

    this.abyssCam = new THREE.PerspectiveCamera(56, this.W / this.H, 0.1, 140);
    this.abyssCam.position.set(0, 0.2, 8.0);

    const amb = new THREE.AmbientLight(0x881020, 1.6);
    const coreLight = new THREE.PointLight(0xff1e34, 22.0, 74, 1.2);
    coreLight.position.set(0, 0.2, -16);
    const sideLightL = new THREE.PointLight(0xd41428, 12.0, 46, 1.4);
    sideLightL.position.set(-10, 4, -8);
    const sideLightR = new THREE.PointLight(0xa80c1c, 12.0, 46, 1.4);
    sideLightR.position.set(11, -4, -12);
    this.abyssScene.add(amb, coreLight, sideLightL, sideLightR);

    let s = 49107;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

    const slashPts = [];
    for (let i = 0; i < 42; i++) {
      const x1 = (rand() - 0.5) * 32;
      const y1 = (rand() - 0.5) * 22;
      const z1 = 6 - rand() * 14;
      const x2 = x1 * 0.38 + (rand() - 0.5) * 12;
      const y2 = y1 * 0.38 + (rand() - 0.5) * 10;
      const z2 = -46 - rand() * 28;
      slashPts.push(x1, y1, z1, x2, y2, z2);
    }
    const slashGeo = new THREE.BufferGeometry();
    slashGeo.setAttribute("position", new THREE.Float32BufferAttribute(slashPts, 3));
    this.abyssScene.add(new THREE.LineSegments(
      slashGeo,
      new THREE.LineBasicMaterial({ color: 0xe22034, transparent: true, opacity: 0.55 }),
    ));

    const casTexA = buildCrimsonCascadeTexture(8821);
    const casTexB = buildCrimsonCascadeTexture(9943);
    const casTexC = buildCharStratumTexture(7717, true);
    this.cascades = [casTexA, casTexB];
    this.abyssSlabs = [];

    for (let i = 0; i < 38; i++) {
      const isStratum = i % 3 === 0;
      const mat = isStratum
        ? new THREE.MeshBasicMaterial({ map: casTexC, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
        : new THREE.MeshStandardMaterial({
            map: i % 2 === 0 ? casTexA : casTexB,
            roughness: 0.65,
            metalness: 0.25,
            emissive: 0x3c030a,
            emissiveIntensity: 0.85,
          });
      const w = isStratum ? (4.5 + rand() * 7.5) : (1.2 + rand() * 2.6);
      const h = isStratum ? (3.6 + rand() * 5.6) : (4.2 + rand() * 8.2);
      const geom = isStratum ? new THREE.PlaneGeometry(w, h) : new THREE.BoxGeometry(w, h, 0.24 + rand() * 0.45);
      const m = new THREE.Mesh(geom, mat);

      let x = (rand() - 0.5) * 26;
      if (Math.abs(x) < 3.4 && !isStratum) x = (x < 0 ? -1 : 1) * (3.8 + rand() * 8.5);
      const y = (rand() - 0.5) * 14;
      const z = 1.5 - rand() * 62;
      m.position.set(x, y, z);
      m.rotation.set((rand() - 0.5) * 0.52, (rand() - 0.5) * 0.95, (rand() - 0.5) * 0.42);
      this.abyssScene.add(m);
      this.abyssSlabs.push({
        mesh: m,
        vz: 1.8 + rand() * 2.6, // 沉重压迫推进，告别高速飞驰
        rotSpd: (rand() - 0.5) * 0.22,
      });
    }

    this.entityGroup = new THREE.Group();
    this.entityGroup.position.set(0, -0.4, -22);

    const darkCoreMat = new THREE.MeshStandardMaterial({
      color: 0x020001,
      roughness: 0.92,
      metalness: 0.45,
      emissive: 0x220105,
      emissiveIntensity: 0.8,
    });
    this.entityCores = [];
    for (let k = 0; k < 3; k++) {
      const geo = new THREE.IcosahedronGeometry(2.6 + k * 0.85, 1);
      const p = geo.attributes.position;
      for (let vi = 0; vi < p.count; vi++) {
        const sc = 0.72 + rand() * 0.68;
        p.setXYZ(vi, p.getX(vi) * sc, p.getY(vi) * sc, p.getZ(vi) * sc);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, darkCoreMat);
      mesh.position.set((k - 1) * 1.6, (rand() - 0.5) * 1.4, (k - 1) * -1.2);
      mesh.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: 0xff2238, transparent: true, opacity: 0.85 }),
      ));
      this.entityGroup.add(mesh);
      this.entityCores.push({ mesh, sx: (rand() - 0.5) * 1.1, sy: (rand() - 0.5) * 1.3, sz: (rand() - 0.5) * 0.9 });
    }

    this.entityShards = [];
    const blkShardMat = new THREE.MeshBasicMaterial({ color: 0x030002, side: THREE.DoubleSide });
    const redShardMat = new THREE.MeshBasicMaterial({ color: 0x5c050e, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
    for (let i = 0; i < 76; i++) {
      const w = 0.6 + rand() * 3.4;
      const h = 0.10 + rand() * 0.95;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), i % 4 === 0 ? redShardMat : blkShardMat);
      const ang = rand() * Math.PI * 2;
      const rad = 2.6 + rand() * 11.5;
      const y = (rand() - 0.5) * 12.0;
      mesh.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad * 0.65);
      mesh.rotation.set(rand() * 3.14, rand() * 3.14, rand() * 3.14);
      this.entityGroup.add(mesh);
      this.entityShards.push({
        mesh, ang, rad, y,
        spd: (rand() > 0.5 ? 1 : -1) * (0.40 + rand() * 0.95),
        seed: i * 13.7,
      });
    }

    const veinPts = [];
    for (let i = 0; i < 14; i++) {
      let vx = 0, vy = 0, vz = 0;
      const dirX = (rand() - 0.5) * 4.5, dirY = (rand() - 0.5) * 3.8, dirZ = (rand() - 0.5) * 2.5;
      for (let seg = 0; seg < 6; seg++) {
        const nx = vx + dirX + (rand() - 0.5) * 1.8;
        const ny = vy + dirY + (rand() - 0.5) * 1.8;
        const nz = vz + dirZ + (rand() - 0.5) * 1.2;
        veinPts.push(vx, vy, vz, nx, ny, nz);
        vx = nx; vy = ny; vz = nz;
      }
    }
    const veinGeo = new THREE.BufferGeometry();
    veinGeo.setAttribute("position", new THREE.Float32BufferAttribute(veinPts, 3));
    this.veinMesh = new THREE.LineSegments(
      veinGeo,
      new THREE.LineBasicMaterial({ color: 0xff283c, transparent: true, opacity: 0.78 }),
    );
    this.entityGroup.add(this.veinMesh);

    this.abyssScene.add(this.entityGroup);
  }

  resetShards() {
    for (const s of this.shards) {
      s.state = "intact";
      s.fallT = 0;
      s.mesh.visible = true;
      s.mesh.position.set(s.ox, s.oy, s.oz);
      s.mesh.rotation.set(0, 0, 0);
    }
  }

  setMode(mode, { instant = false, anchorNx, anchorNy } = {}) {
    this.mode = mode;
    this.phaseT = instant ? 0.55 : 0;
    if (typeof anchorNx === "number" && typeof anchorNy === "number") {
      this.assignShardTiers(anchorNx, anchorNy);
    }

    if (mode === "shatter") {
      this.captureRealPageTexture();
      this.resetShards();
      this.transitionT = 0;
      // 阶段 A：未碎裂的 ~72% 墙皮隐藏（直接透出底下 100% 真实网页！），只显示并剥落 4 处破洞的真实贴图 3D 碎片！
      for (const s of this.shards) {
        s.mesh.visible = (s.tier === "holeA");
      }
      if (instant) this.advanceShardPhysics(0.50, "holeA");
    } else if (mode === "abyss") {
      this.traceDist = instant ? 0.008 : 0.042;
      this.transitionT = instant ? 1.2 : 0;
      if (instant) {
        for (const s of this.shards) {
          if (s.tier === "holeA") { s.state = "gone"; s.mesh.visible = false; }
          else { s.mesh.visible = true; s.state = "falling"; s.fallT = s.tier === "hold" ? 0.52 : 0.36; this.applyShardPose(s); }
        }
      } else {
        // 阶段 B：把剩下 ~72% 贴着 1:1 真实网页快照的墙皮显形并从破洞向外连锁碎裂坠落！
        for (const s of this.shards) {
          if (s.state === "intact") {
            s.mesh.visible = true;
            s.state = "falling";
            s.fallT = -s.delayB;
          }
        }
      }
    } else if (mode === "overload") {
      this.transitionT = 1.2;
    } else if (mode === "ruin") {
      this.ruinT = instant ? 3.0 : 0;
    }
  }

  applyShardPose(s) {
    const ft = s.fallT;
    if (ft <= 0) {
      s.mesh.position.set(s.ox, s.oy, s.oz);
      s.mesh.rotation.set(0, 0, 0);
      return;
    }
    const peel = clamp01(ft / 0.065);
    const dropT = Math.max(0, ft - 0.045);
    const g = 10.2;
    const x = s.ox + s.vx * dropT;
    const y = s.oy + s.vy0 * dropT - 0.5 * g * dropT * dropT;
    const z = s.oz + peel * 0.24 + s.vz * dropT;
    s.mesh.position.set(x, y, z);
    s.mesh.rotation.set(peel * 0.28 + s.vrx * dropT, s.vry * dropT, s.vrz * dropT);
    if (y < -this.hWorld * 1.45) {
      s.state = "gone";
      s.mesh.visible = false;
    }
  }

  advanceShardPhysics(dt, targetTier) {
    for (const s of this.shards) {
      if (s.state === "gone") continue;
      if (targetTier === "holeA" && s.tier === "holeA" && s.state === "intact") {
        s.state = "falling";
        s.fallT = -s.delayA;
      }
      if (s.state === "falling") {
        s.fallT += dt;
        this.applyShardPose(s);
      }
    }
  }

  /** 推进并渲染阶段 A 字符深渊（供 Stage A 与 Stage A→B 平滑融合复用） */
  renderCharVoid(dt) {
    // 字符峭壁缓慢向深处流动
    this.charTexList[0].offset.x -= dt * 0.14;
    this.charTexList[1].offset.x += dt * 0.12;
    this.charTexList[2].offset.y += dt * 0.22;

    const step = Math.floor(this.t * 20);
    for (const p of this.charPlanes) {
      p.mesh.position.z += dt * p.vz;
      if (p.mesh.position.z > 2.5) p.mesh.position.z -= 60.0;
      const snap = fastHash(step + p.seed) > 0.86 ? (fastHash(step * 2.3 + p.seed) - 0.5) * 0.24 : 0;
      p.mesh.position.x = p.baseX + snap;
    }
    this.charVoidCam.position.x = this.mx * 0.85;
    this.charVoidCam.position.y = -this.my * 0.55;
    this.charVoidCam.lookAt(0, 0, -32);

    this.renderer.setClearColor(0x020307, 1);
    this.renderer.render(this.charVoidScene, this.charVoidCam);
  }

  /** 推进并渲染阶段 B 混乱暗红深渊 */
  renderCrimsonAbyss(dt, mult = 1.0) {
    this.cascades[0].offset.y += dt * 0.85 * mult;
    this.cascades[1].offset.y -= dt * 1.05 * mult;

    for (const sl of this.abyssSlabs) {
      sl.mesh.position.z += dt * sl.vz * mult;
      sl.mesh.rotation.z += dt * sl.rotSpd * mult;
      if (sl.mesh.position.z > 6.5) sl.mesh.position.z -= 64.0;
    }

    const step = Math.floor(this.t * 22);
    for (const c of this.entityCores) {
      c.mesh.rotation.x += dt * c.sx * mult;
      c.mesh.rotation.y += dt * c.sy * mult;
      c.mesh.rotation.z += dt * c.sz * mult;
    }
    for (const sh of this.entityShards) {
      sh.ang += dt * sh.spd * mult;
      const j = fastHash(step + sh.seed) > 0.78 ? (fastHash(step * 3.1 + sh.seed) - 0.5) * 1.4 : 0;
      sh.mesh.position.set(Math.cos(sh.ang) * sh.rad + j, sh.y + j * 0.5, Math.sin(sh.ang) * sh.rad * 0.65);
      sh.mesh.rotation.x += dt * 0.9 * mult;
    }
    this.veinMesh.rotation.z = (fastHash(step * 1.7) - 0.5) * 0.65;
    this.veinMesh.rotation.y += dt * 0.8 * mult;

    const camSnap = (fastHash(step * 4.3) - 0.5) * (mult > 1.5 ? 0.55 : 0.12);
    this.abyssCam.position.x = this.mx * 1.2 + camSnap;
    this.abyssCam.position.y = 0.2 - this.my * 0.7 + camSnap * 0.5;
    this.abyssCam.lookAt(0, -0.3, -22);

    this.renderer.setClearColor(0x0b0104, 1);
    this.renderer.render(this.abyssScene, this.abyssCam);
  }

  /** 冰冷死寂钉死 + 瞬发纯水平切片平移（Slice-Shift）的血红北极星徽记：零上下乱跳、零缩放扭动！ */
  drawCrestOnly(g, t, overload = false, fade = 1.0, holdBoost = 0.0) {
    if (fade <= 0.02) return;
    const W = this.W, H = this.H;
    const cx = Math.round(W * 0.5);
    const crestY = Math.round(H * 0.21);
    const size = overload ? 160 : 150;
    const sx = Math.round(cx - size * 0.5);
    const sy = Math.round(crestY - size * 0.5);

    // 非规律信号切帧：约 72% 时间完全静止钉死，每隔 ~0.35~0.55s 突发一次 80~110ms 纯 X 轴水平切片错位
    const slot = Math.floor(t * (overload ? 6.5 : 2.6 + holdBoost * 3.0));
    const phase = (t * (overload ? 6.5 : 2.6 + holdBoost * 3.0)) % 1;
    const triggerChance = overload ? 0.92 : (0.64 + holdBoost * 0.30);
    const burstLen = overload ? 0.52 : (0.24 + holdBoost * 0.22);
    const inBurst = fastHash(slot * 3.17 + 1.4) < triggerChance && phase < burstLen;
    // 每次爆发内锁定 1~2 帧离散切片姿态（不每帧乱扭！）
    const sliceSeed = slot * 11.3 + (phase > burstLen * 0.55 ? 1 : 0);

    // 暗红背景光晕死死钉在原地，仅在爆发瞬间轻微明暗呼吸
    const baseAlpha = (inBurst && fastHash(sliceSeed + 9.2) < 0.18 ? 0.58 : 0.90) * fade;
    const halo = g.createRadialGradient(cx, crestY, 8, cx, crestY, size * 1.25);
    halo.addColorStop(0, `rgba(224, 16, 30, ${(0.34 * baseAlpha).toFixed(3)})`);
    halo.addColorStop(0.55, `rgba(116, 6, 14, ${(0.16 * baseAlpha).toFixed(3)})`);
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = halo;
    g.beginPath(); g.arc(cx, crestY, size * 1.25, 0, Math.PI * 2); g.fill();

    if (this.crestCanvas) {
      // 构造纯水平切片区间（覆盖 0..256 整高），静止时仅留 1 道极细微 3px 坏死错缝，爆发时仅切出 2~3 条水平平移条带
      const slices = [];
      if (!inBurst && !overload) {
        // 死寂态：90% 以上完全对齐不动，仅偶发 1 道 14px 细缝轻微错开 3~4px（坏死显像管质感）
        const seamY = 64 + Math.floor(fastHash(Math.floor(t * 0.9) * 5.7) * 128);
        const seamH = 14;
        const microDx = fastHash(Math.floor(t * 0.9) * 8.3) > 0.45
          ? ((fastHash(Math.floor(t * 0.9) * 2.1) > 0.5 ? 1 : -1) * 4)
          : 0;
        slices.push({ y0: 0, h: seamY, dx: 0 });
        slices.push({ y0: seamY, h: seamH, dx: microDx });
        slices.push({ y0: seamY + seamH, h: 256 - (seamY + seamH), dx: 0 });
      } else {
        // 瞬发纯水平切片平移：把徽记切为 6 条不等高横带，只让其中 2~3 条沿纯 X 轴干脆平移，其余纹丝不动
        const cuts = [0, 38, 86, 134, 178, 218, 256];
        const amp = overload ? 56 : (26 + holdBoost * 22);
        for (let i = 0; i < cuts.length - 1; i++) {
          const y0 = cuts[i];
          const h = cuts[i + 1] - y0;
          const pick = fastHash(sliceSeed * 2.9 + i * 17.1);
          const thresh = overload ? 0.35 : (0.56 - holdBoost * 0.16);
          let dx = 0;
          if (pick > thresh) {
            const dir = fastHash(sliceSeed * 5.3 + i * 7.7) > 0.5 ? 1 : -1;
            const mag = 0.42 + fastHash(sliceSeed * 9.1 + i * 3.3) * 0.58;
            dx = Math.round(dir * amp * mag);
          }
          slices.push({ y0, h, dx });
        }
      }

      // 1) 爆发瞬间仅对发生平移的切片补一道极克制的冷青/暗红水平色差残影
      if (inBurst || overload) {
        g.save();
        g.globalAlpha = 0.28 * baseAlpha;
        for (const sl of slices) {
          if (sl.dx === 0) continue;
          const dy = sy + size * (sl.y0 / 256);
          const dh = size * (sl.h / 256);
          g.drawImage(this.crestCanvas, 0, sl.y0, 256, sl.h, sx - sl.dx * 0.45, dy, size, dh);
        }
        g.restore();
      }

      // 2) 绘制徽记本体切片（严格零 Y 轴偏移、零缩放）
      g.save();
      g.globalAlpha = baseAlpha;
      for (const sl of slices) {
        const dy = sy + size * (sl.y0 / 256);
        const dh = size * (sl.h / 256);
        g.drawImage(this.crestCanvas, 0, sl.y0, 256, sl.h, sx + sl.dx, dy, size, dh);

        // 切口处极细 1px 冰冷扫描切线，强调“被利刃切开平移”而非扭曲
        if (Math.abs(sl.dx) >= 8) {
          g.fillStyle = "rgba(255, 76, 86, 0.52)";
          g.fillRect(sx - 18 + sl.dx * 0.4, Math.round(dy), size + 36, 1);
        }
      }
      g.restore();
    }

    if (overload) {
      const tStep = Math.floor(t * 24);
      const txJ = (fastHash(tStep * 3.1) - 0.5) * 20;
      const ty = H * 0.37;
      g.save();
      g.textAlign = "center";
      g.shadowColor = "rgba(255, 28, 42, 0.92)";
      g.shadowBlur = 20;
      g.font = '700 23px Consolas, "Cascadia Mono", monospace';
      g.fillStyle = "#ff404c";
      g.fillText("CELE▯TITE DET▯C   //   0x7F3A   //   C", cx + txJ, ty);
      g.font = '600 15px Consolas, "Cascadia Mono", monospace';
      g.fillStyle = "#f22c3a";
      g.fillText("04:17:21.994   ██:██:██.███   CONNECTION SEVERED", cx - txJ, ty + 30);
      g.restore();
    }
  }

  /** 阶段 D 劫后余生示波线：随 ruinT 从彻底平直的死线里像心脏复跳一样缓慢起搏浮现 */
  drawRuinSignal(g, t, ruinT) {
    const W = this.W, H = this.H, mid = H * 0.5;
    g.fillStyle = "#010204";
    g.fillRect(0, 0, W, H);

    const lineIn = smoothstep(0.0, 1.35, ruinT);
    const pulseAwake = smoothstep(0.45, 2.35, ruinT);
    const labelIn = smoothstep(1.2, 2.5, ruinT);

    g.strokeStyle = `rgba(63, 183, 220, ${(0.14 * lineIn).toFixed(3)})`;
    g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(0, mid); g.lineTo(W, mid); g.stroke();

    const grad = g.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, "rgba(63, 183, 220, 0)");
    grad.addColorStop(0.16, `rgba(63, 183, 220, ${(0.82 * lineIn).toFixed(3)})`);
    grad.addColorStop(0.5, `rgba(220, 246, 252, ${(0.94 * lineIn).toFixed(3)})`);
    grad.addColorStop(0.84, `rgba(63, 183, 220, ${(0.82 * lineIn).toFixed(3)})`);
    grad.addColorStop(1, "rgba(63, 183, 220, 0)");

    g.strokeStyle = grad;
    g.lineWidth = 1.25;
    g.beginPath();
    for (let x = 0; x <= W; x += 2) {
      const dx = x - W * 0.5;
      const env = Math.exp(-(dx * dx) / (2 * 64 * 64));
      const y = mid + (Math.sin(dx * 0.24 - t * 4.4) * 14.5 * env + Math.sin(x * 0.045 + t * 1.9) * 0.85) * pulseAwake;
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();

    if (labelIn > 0.02) {
      g.font = '11.5px Consolas, "Microsoft YaHei", sans-serif';
      g.fillStyle = `rgba(132, 180, 198, ${(0.72 * labelIn).toFixed(3)})`;
      g.textAlign = "center";
      g.fillText("孤立的微弱信号", W * 0.5, mid - 26);
    }
  }

  update(dt, mxNorm = 0, myNorm = 0, holdBoost = 0) {
    this.t += dt;
    this.phaseT += dt;
    this.mx += (mxNorm - this.mx) * Math.min(1, dt * 8);
    this.my += (myNorm - this.my) * Math.min(1, dt * 8);

    const g = this.compCtx;

    if (this.mode === "shatter") {
      // 阶段 A：未碎区域保持 100% 透明（直接透出底下原封不动的真实网页本体！）；
      // 仅在 4 处锯齿破洞内镂空露出背后缓慢涌动的 3D 字符深渊，并叠绘贴着真实网页快照的 3D 剥落碎片！
      g.clearRect(0, 0, this.W, this.H);

      this.renderCharVoid(dt);
      g.save();
      g.beginPath();
      for (const s of this.shards) {
        if (s.tier !== "holeA") continue;
        const pts = s.polyPx;
        g.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
        g.closePath();
      }
      g.clip();
      g.drawImage(this.threeCanvas, 0, 0);
      // 锯齿裂口内沿暗红/暗黑厚度阴影，让破洞像真的从页面里撕开了一块
      g.strokeStyle = "rgba(182, 28, 40, 0.72)";
      g.lineWidth = 3;
      g.stroke();
      g.restore();

      this.advanceShardPhysics(dt, "holeA");
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear();
      this.renderer.render(this.shatterScene, this.shatterCam);
      g.drawImage(this.threeCanvas, 0, 0);
      return this.compCanvas;
    }

    if (this.mode === "abyss") {
      this.transitionT = Math.min(1.2, this.transitionT + dt);
      this.traceDist = Math.max(0.001, this.traceDist - dt * 0.0052);
      const abyssMix = smoothstep(0.06, 0.76, this.transitionT);
      const crestFade = smoothstep(0.46, 1.05, this.transitionT);

      if (abyssMix < 0.995) {
        this.renderCharVoid(dt);
        g.drawImage(this.threeCanvas, 0, 0);
        this.renderCrimsonAbyss(dt, 1.0);
        g.save();
        g.globalAlpha = abyssMix;
        g.drawImage(this.threeCanvas, 0, 0);
        g.restore();
      } else {
        this.renderCrimsonAbyss(dt, 1.0);
        g.drawImage(this.threeCanvas, 0, 0);
      }

      const anyLeft = this.shards.some((s) => s.state !== "gone");
      if (anyLeft) {
        this.advanceShardPhysics(dt, "all");
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear();
        this.renderer.render(this.shatterScene, this.shatterCam);
        g.drawImage(this.threeCanvas, 0, 0);
      }

      this.drawCrestOnly(g, this.t, false, crestFade, holdBoost);
      return this.compCanvas;
    }

    if (this.mode === "overload") {
      this.renderCrimsonAbyss(dt, 2.8);
      g.drawImage(this.threeCanvas, 0, 0);
      this.drawCrestOnly(g, this.t, true, 1.0, 1.0);
      return this.compCanvas;
    }

    if (this.mode === "ruin") {
      this.ruinT += dt;
      this.drawRuinSignal(g, this.t, this.ruinT);
      return this.compCanvas;
    }

    return this.compCanvas;
  }
}
