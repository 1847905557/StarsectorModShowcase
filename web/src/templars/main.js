import { SoundBank } from "../core/audio.js";
import { setupScroll } from "../core/scroll.js";
import { hasWebGL2, isSmallTouch, loadImage, reducedMotion } from "../core/support.js";
import { LatticeScene } from "./lattice/scene.js";
import { LATTICE, TYPE_LABEL, WEAPONS } from "./lattice/sim.js";
import { Paper } from "./paper.js";

const $ = (s) => document.querySelector(s);

// 素材与页面同目录（public/templars/ 在构建后与 templars/index.html 合并）
const SOUNDS = {
  light: ["sounds/tem_lattice_hit_weak_1.ogg", "sounds/tem_lattice_hit_weak_2.ogg"],
  solid: ["sounds/tem_lattice_hit_solid_1.ogg", "sounds/tem_lattice_hit_solid_2.ogg", "sounds/tem_lattice_hit_solid_3.ogg"],
  heavy: ["sounds/tem_lattice_hit_heavy_1.ogg", "sounds/tem_lattice_hit_heavy_2.ogg", "sounds/tem_lattice_hit_heavy_3.ogg"],
  up: ["sounds/tem_latticeshield_up.ogg"],
  down: ["sounds/tem_latticeshield_down.ogg"],
  warning: ["sounds/tem_latticeshield_warning.ogg"],
};
for (const ms of [400, 600, 900, 1200]) SOUNDS[`activate${ms}`] = [`sounds/tem_priwenburstshield_activate_${ms}ms.ogg`];
for (const k of ["weak", "mid", "strong", "ultra", "mega"]) SOUNDS[`blast_${k}`] = [`sounds/tem_priwenburstshield_blast_${k}.ogg`];
for (const k of ["short", "med", "long"]) SOUNDS[`underlay_${k}`] = [`sounds/tem_priwenburstshield_underlay_${k}.ogg`];

// 滚动进度 → 节奏。每节一轮开合：
//   纸：报头与本节三个条目逐条显出 → 纸分开：晶格待机、反常的抗性、亚瑟之盾、受击窗口连续演示 → 纸合上，接下一节
// 纸的开合：[进度, 张开程度 0–1]
const PAPER = [[0, 0], [0.24, 0], [0.29, 1], [0.94, 1], [0.98, 0], [1, 0]];
// 纸面：[名称, 出现, 消失, 内容逐条显出的起止]；纸张开前先淡出
const SHEETS = [["a", -1, 0.245, 0, 0.2]];
// 演示说明栏：[名称, 开始, 结束]
const BEATS = [["standby", 0.295, 0.43], ["types", 0.43, 0.58], ["priwen", 0.58, 0.76], ["fenestra", 0.76, 0.94]];
// 镜头：[进度, 视野高度（游戏单位）, 视野中心 x]。纸分开的同时镜头从远处推近
const CAMERA = [[0, 1900, 0], [0.24, 1900, 0], [0.31, 600, -110], [0.43, 600, -110], [0.52, 500, -95], [0.58, 560, -110],
  [0.64, 1150, -240], [0.74, 1400, -280], [0.79, 640, -120], [0.94, 640, -120], [1, 900, -170]];
const PRESSURE = [[0, 0], [0.285, 0], [0.33, 0.18], [0.43, 0.4], [0.58, 0.45], [0.62, 0.6], [0.76, 0.5], [0.94, 0.5], [0.97, 0]];
const PRIWEN_AUTO_AT = 0.66;

const smooth = (t) => t * t * (3 - 2 * t);
function sample(keys, p, col) {
  if (p <= keys[0][0]) return keys[0][col];
  for (let i = 1; i < keys.length; i++) {
    const [p1] = keys[i], [p0] = keys[i - 1];
    if (p <= p1) return keys[i - 1][col] + (keys[i][col] - keys[i - 1][col]) * smooth((p - p0) / (p1 - p0));
  }
  return keys[keys.length - 1][col];
}

async function main() {
  if (!hasWebGL2() || isSmallTouch()) {
    document.body.classList.add("simple");
    $("#fallback").hidden = false;
    return;
  }

  const IMAGES = {
    ship: "ships/tem_crusader.png", lattice: "lattice/tem_all_lattice.png", outline: "lattice/tem_crusader_shield_01.png",
    bg: "bg/antioch.jpg", hitGlow: "fx/hit_glow.png", exp0: "fx/explosion0.png", exp1: "fx/explosion1.png",
    exp2: "fx/explosion2.png", ring: "fx/explosion_ring0.png", sq: "fx/particlealpha32sq.png",
  };
  const loaded = await Promise.all(Object.values(IMAGES).map(loadImage));
  const images = Object.fromEntries(Object.keys(IMAGES).map((k, i) => [k, loaded[i]]));

  const sound = new SoundBank(SOUNDS);
  const scene = new LatticeScene($("#lattice-canvas"), images, {
    reducedMotion, floatLayer: $("#float-layer"), onEvent: (e) => onSimEvent(e, sound, scene),
  });
  window.addEventListener("resize", () => scene.resize());
  setupWeapons(scene);
  setupSound(sound);

  // 点击舞台开火（按钮、面板上的点击不算）
  $("#lattice-canvas").addEventListener("pointerdown", (e) => scene.fireOn && scene.fireAt(e.clientX, e.clientY));

  const paper = new Paper($("#paper"));
  window.addEventListener("resize", () => paper.resize());
  const sheets = [...document.querySelectorAll(".sheet")];

  const { ScrollTrigger, lenis } = setupScroll({ reducedMotion });
  let autoFired = false;
  const beats = [...document.querySelectorAll(".beat")];
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const apply = (p, direction) => {
    const open = sample(PAPER, p, 1);
    paper.set(open);
    scene.paperOpen = open;
    for (const el of sheets) {
      const [, a, b, r0, r1] = SHEETS.find(([n]) => n === el.dataset.sheet);
      const k = Math.min(smooth(clamp01((p - a) / 0.02)), smooth(clamp01((b - p) / 0.02)));
      const local = clamp01((p - r0) / (r1 - r0));
      // 逐行显出：data-r 为该行在本张纸阅读进度里出现的位置
      for (const row of el.querySelectorAll("[data-r]")) {
        const v = smooth(clamp01((local - Number(row.dataset.r)) / 0.08 + (Number(row.dataset.r) <= 0 ? 1 : 0)));
        row.style.opacity = v;
        row.style.transform = `translateY(${(1 - v) * 10}px)`;
      }
      // 纸面比视口高时，随阅读进度缓缓上移，最后一行停在视口下部
      const over = Math.max(0, el.offsetHeight - window.innerHeight * 0.96);
      el.style.opacity = k;
      el.style.transform = `translateY(${(1 - k) * 14 - over * local}px)`;
    }
    scene.setView(sample(CAMERA, p, 1), sample(CAMERA, p, 2));
    scene.pressure = sample(PRESSURE, p, 1);
    scene.fireOn = open > 0.9;
    if (p < 0.04) { scene.sim.reset(); scene.shots = []; }
    if (p < 0.58) autoFired = false;
    if (!autoFired && p >= PRIWEN_AUTO_AT && direction > 0) {
      autoFired = true;
      scene.sim.triggerPriwen();
    }
    for (const el of beats) {
      const [, a, b] = BEATS.find(([n]) => n === el.dataset.beat);
      const fade = 0.02;
      const kIn = a <= 0 ? 1 : smooth(clamp01((p - a) / fade));
      const k = Math.min(kIn, smooth(clamp01((b - p) / fade)));
      el.style.opacity = k;
      el.style.transform = `translateY(${(1 - k) * 24}px)`;
      el.classList.toggle("on", k > 0.5);
    }
    $("#spine-fill").style.transform = `scaleY(${p})`;
    $(".beats").style.setProperty("--veil", open);
    document.body.classList.toggle("armed", scene.fireOn);
  };
  const st = ScrollTrigger.create({
    trigger: "#lattice", start: "top top", end: "bottom bottom",
    onUpdate: (self) => apply(self.progress, self.direction),
  });
  ScrollTrigger.refresh();
  apply(st.progress, 1);

  // 调试与分享：?at=0.4 直接跳到本节 40% 处；加 &capture 时不滚动、把舞台固定在视口（供无头截图检查）
  const params = new URLSearchParams(location.search);
  const at = Number(params.get("at"));
  if (params.has("capture")) {
    document.body.classList.add("capture");
    st.disable();
    scene.sim.flux = Number(params.get("flux") || 0) * scene.sim.ship.maxFlux;  // &flux=0.6：预设幅能水平
    if (params.has("full")) fullBurst(scene);                                    // &full：满载激发
    apply(Math.min(1, at), 1);
    scene.resize();
    // &warm=3：先同步模拟 3 秒，截图时画面里已有弹丸与命中
    for (let i = 0; i < Number(params.get("warm") || 0) * 60; i++) scene.frame(1 / 60);
  } else if (at > 0) {
    const y = st.start + (st.end - st.start) * Math.min(1, at);
    lenis ? lenis.scrollTo(y, { immediate: true }) : window.scrollTo(0, y);
  }

  $("#priwen-btn").addEventListener("click", () => scene.sim.triggerPriwen());
  $("#priwen-full").addEventListener("click", () => fullBurst(scene));
  $("#replay").addEventListener("click", () => {
    const top = $("#lattice").offsetTop;
    lenis ? lenis.scrollTo(top) : window.scrollTo({ top, behavior: "smooth" });
  });

  // 截图检查模式：模拟完预热时间后定格，截图时间点不受无头浏览器的虚拟时间影响
  if (params.has("capture")) {
    const still = () => { scene.frame(0); updateHud(scene); requestAnimationFrame(still); };
    requestAnimationFrame(still);
    return;
  }

  let last = performance.now();
  const loop = (now) => {
    const dt = (now - last) / 1000;
    last = now;
    if (scene.paperOpen > 0.002) scene.frame(dt);
    updateHud(scene);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
/** 满载激发：幅能拉满（全为硬幅能），强度 = 1 + 0.5 = 1.5，apparentPower ≈ 184，越过电弧（150）与长衬底音（175）的门槛 */
function fullBurst(scene) {
  const sim = scene.sim;
  if (sim.priwen.state === "charging" || sim.priwenVulnerable() || sim.destroyed) return;
  sim.setFlux(1);
  sim.triggerPriwen();
}

function onSimEvent(e, sound, scene) {
  const pitch = scene.sim.ship.pitch, vol = 1.22; // 巡洋舰 PITCH_MULT / VOLUME_MULT
  if (e.type === "hit") {
    if (e.sound === "light") sound.play("light", { volume: Math.max(Math.min((0.7 * e.weapon.damage) / 70, 1), 0.35) });
    else if (e.sound === "solid" || e.sound === "heavy") sound.play(e.sound, { volume: 0.7 });
    else sound.play("solid", { volume: 0.35, pitch: 0.7 });
    showLastHit(e);
  } else if (e.type === "offline") sound.play("down", { pitch, volume: vol });
  else if (e.type === "online") sound.play("up", { pitch, volume: vol });
  else if (e.type === "warning") sound.play("warning", { pitch, volume: vol });
  else if (e.type === "priwen-charge") {
    // 按充能时间选 400 / 600 / 900 / 1200 毫秒的版本，再用音高拉到正好的长度
    const ms = e.time <= 0.4 ? 400 : e.time <= 0.6 ? 600 : e.time <= 0.9 ? 900 : 1200;
    sound.play(`activate${ms}`, { pitch: Math.min(4, ms / 1000 / Math.max(e.time, 0.01)) });
  } else if (e.type === "priwen-blast") {
    const ap = e.power * Math.sqrt(scene.sim.ship.maxFlux + 5000); // apparentPower
    const [k, kp] = ap < 50 ? ["weak", pitch] : ap < 100 ? ["mid", (pitch + 0.5) / 1.5] : ap < 150 ? ["strong", (pitch + 1) / 2]
      : ap < 200 ? ["ultra", (pitch + 1.5) / 2.5] : ["mega", (pitch + 2) / 3];
    sound.play(`blast_${k}`, { pitch: kp });
    const u = ap >= 175 ? "long" : ap >= 125 ? "med" : ap >= 75 ? "short" : null;
    if (u) sound.play(`underlay_${u}`, { pitch, volume: e.power });
  }
}

const fmt = (v) => (v >= 10 ? Math.round(v) : v.toFixed(1));

function showLastHit(e) {
  const dl = $("#last-hit");
  const set = (k, v) => { dl.querySelector(`[data-k="${k}"]`).textContent = v; };
  const w = e.weapon;
  set("name", `${TYPE_LABEL[w.type]} · ${w.name} · ${w.damage}`);
  if (e.reduction <= 0) {
    set("absorbed", "晶格离线");
    set("flux", "—");
    set("passed", `${fmt(e.passed)}（${Math.round((e.passed / w.damage) * 100)}%）`);
    return;
  }
  set("absorbed", fmt(Math.max(0, e.absorbed)));
  set("flux", fmt(e.flux));
  set("passed", `${fmt(e.passed)}（${Math.round((e.passed / w.damage) * 100)}%）`);
  dl.classList.toggle("over", e.passed > w.damage);
}

function setupWeapons(scene) {
  const box = $("#weapons");
  WEAPONS.forEach((w, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `wpn ${w.type.toLowerCase()}`;
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", i === 0 ? "true" : "false");
    b.innerHTML = `<i>${TYPE_LABEL[w.type]}</i><span>${w.name}</span><b>${w.damage}</b>`;
    b.addEventListener("click", () => {
      scene.weapon = w;
      for (const o of box.children) o.setAttribute("aria-checked", o === b ? "true" : "false");
    });
    box.appendChild(b);
  });
}

function setupSound(sound) {
  const btn = $("#sound");
  btn.addEventListener("click", async () => {
    const on = !sound.enabled;
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "声音 · 开" : "声音 · 关";
    if (on) await sound.enable(); else sound.disable();
  });
}

const STATUS_TEXT = (sim) => {
  if (sim.reduction <= 0) return "护盾已离线";
  const fl = sim.fluxLevel;
  if (fl > LATTICE.WARNING_THRESHOLD) return `${Math.round((1 - fl / LATTICE.EMPTY_THRESHOLD) * 100)}% 护盾完整度`;
  return `${Math.round(sim.reduction * 100)}% 伤害吸收`;
};

function updateHud(scene) {
  const sim = scene.sim, s = sim.ship;
  $("#hud").dataset.status = sim.status();
  $("#hud-status").textContent = STATUS_TEXT(sim);
  $("#bar-flux").style.transform = `scaleX(${sim.fluxLevel})`;
  $("#bar-armor").style.transform = `scaleX(${sim.armorLevel})`;
  $("#bar-hull").style.transform = `scaleX(${sim.hull / s.hp})`;
  $("#val-flux").textContent = Math.round(sim.flux);
  $("#val-armor").textContent = `${Math.round(sim.armorLevel * 100)}%`;
  $("#val-hull").textContent = Math.round(sim.hull);

  const fl = sim.fluxLevel, power = fl + (0.5 * sim.flux) / s.maxFlux;
  const p = sim.priwen;
  const shown = p.state === "charging" || p.sinceEnd >= 0 ? p.power : power;
  $("#priwen-power").textContent = shown.toFixed(2);
  $("#priwen-area").textContent = `${Math.round(sim.priwenArea(shown))}`;
  $("#priwen-btn").disabled = $("#priwen-full").disabled = p.state === "charging" || sim.priwenVulnerable();

  const win = $("#window");
  if (sim.priwenVulnerable()) {
    win.classList.add("open");
    $("#window-t").textContent = `${Math.max(0, sim.vulnerabilityTime(p.power) - p.sinceEnd).toFixed(1)} 秒`;
  } else {
    win.classList.remove("open");
    $("#window-t").textContent = p.state === "charging" ? "充能中" : "未开启";
  }
}

main().catch((e) => {
  console.error(e);
  document.body.classList.add("simple");
  $("#fallback").hidden = false;
});
