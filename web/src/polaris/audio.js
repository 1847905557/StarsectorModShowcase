// 北极星之首 · 双轨环境音 + 信息封锁惊悚声效引擎：
//   · starsystem：PLSP_starsystem_music.ogg（星海空灵环境乐）
//   · celestite：PLSC_celestite_interaction.ogg（天青石受限区音轨）
// 默认静音，顶栏一键启停；所有合成音效与硬切静音均严格遵循同一开关。
import { watchReelMedia } from "../core/reel-prefetch.js";

export class AmbientAudio {
  constructor(tracks) {
    this.enabled = false;
    this.mode = "starsystem";
    this.tracks = {};
    this.targetVol = 0.42;
    this.ctx = null;
    this.silenced = false;
    for (const [key, src] of Object.entries(tracks)) {
      const a = new Audio();
      watchReelMedia(a);
      a.loop = true;
      a.preload = "none";
      a.volume = 0;
      this.tracks[key] = { el: a, src, loaded: false, vol: 0 };
    }
  }

  ensureTrackSrc(t) {
    if (!t || t.loaded) return;
    t.loaded = true;
    t.el.preload = "auto";
    t.el.src = t.src;
  }

  ensureCtx() {
    if (!this.ctx && typeof AudioContext !== "undefined") {
      this.ctx = new AudioContext();
    }
    if (this.ctx?.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  async enable() {
    this.enabled = true;
    this.ensureCtx();
    if (!this.silenced) {
      const cur = this.tracks[this.mode];
      if (cur) {
        this.ensureTrackSrc(cur);
        await cur.el.play().catch(() => {});
      }
    }
  }

  disable() {
    this.enabled = false;
    this.stopDissonanceDrone(0.2);
    this.stopHoldCharge(false);
  }

  /** 瞬间掐断所有背景音乐进入 0 分贝绝对真空静音（用于处决断电后的 1.5s 死寂） */
  hardSilence(on) {
    this.silenced = on;
    if (on) {
      for (const t of Object.values(this.tracks)) {
        t.vol = 0;
        t.el.volume = 0;
      }
      this.stopDissonanceDrone(0.03);
      this.stopHoldCharge(false);
    } else if (this.enabled) {
      const cur = this.tracks[this.mode];
      if (cur) {
        this.ensureTrackSrc(cur);
        cur.el.play().catch(() => {});
      }
    }
  }

  /** 启动冷峻失谐低频压迫声场：初始同频低鸣 → 随 amt 拉开拍频 + 冰冷高频嘶鸣 */
  startDissonanceDrone() {
    if (!this.enabled) return;
    if (this.drone) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.075, now + 0.55);
    master.connect(ctx.destination);

    const oA = ctx.createOscillator();
    const oB = ctx.createOscillator();
    const oSub = ctx.createOscillator();
    const oEdge = ctx.createOscillator();
    oA.type = "sine";
    oB.type = "triangle";
    oSub.type = "sine";
    oEdge.type = "sawtooth";
    oA.frequency.setValueAtTime(148, now);
    oB.frequency.setValueAtTime(148, now);
    oSub.frequency.setValueAtTime(46, now);
    oEdge.frequency.setValueAtTime(296, now);

    const edgeFlt = ctx.createBiquadFilter();
    edgeFlt.type = "bandpass";
    edgeFlt.frequency.setValueAtTime(480, now);
    edgeFlt.Q.value = 3.2;

    const gA = ctx.createGain(); gA.gain.value = 0.36;
    const gB = ctx.createGain(); gB.gain.value = 0.32;
    const gSub = ctx.createGain(); gSub.gain.value = 0.58;
    const gEdge = ctx.createGain(); gEdge.gain.value = 0.04;

    oA.connect(gA).connect(master);
    oB.connect(gB).connect(master);
    oSub.connect(gSub).connect(master);
    oEdge.connect(edgeFlt).connect(gEdge).connect(master);
    oA.start(now); oB.start(now); oSub.start(now); oEdge.start(now);
    this.drone = { master, oA, oB, oSub, oEdge, edgeFlt, gEdge };
  }

  updateDissonanceDrone(amt) {
    if (!this.drone || !this.ctx) return;
    const now = this.ctx.currentTime;
    const k = Math.max(0, Math.min(1.4, amt));
    this.drone.oB.frequency.setTargetAtTime(148 - k * 9.8, now, 0.09);
    this.drone.oSub.frequency.setTargetAtTime(46 - k * 7.5, now, 0.12);
    this.drone.edgeFlt.frequency.setTargetAtTime(480 + k * 760, now, 0.12);
    this.drone.gEdge.gain.setTargetAtTime(0.03 + k * 0.14, now, 0.1);
    this.drone.master.gain.setTargetAtTime(0.065 + k * 0.055, now, 0.1);
  }

  stopDissonanceDrone(fade = 0.4) {
    if (!this.drone || !this.ctx) return;
    const d = this.drone;
    this.drone = null;
    const now = this.ctx.currentTime;
    try {
      d.master.gain.cancelScheduledValues(now);
      d.master.gain.setValueAtTime(Math.max(0.0001, d.master.gain.value), now);
      d.master.gain.exponentialRampToValueAtTime(0.0001, now + fade);
      d.oA.stop(now + fade + 0.04);
      d.oB.stop(now + fade + 0.04);
      d.oSub.stop(now + fade + 0.04);
      d.oEdge.stop(now + fade + 0.04);
    } catch {}
  }

  setMode(mode) {
    if (mode === this.mode || !this.tracks[mode]) return;
    this.mode = mode;
    if (this.enabled && !this.silenced) {
      const cur = this.tracks[mode];
      this.ensureTrackSrc(cur);
      cur.el.play().catch(() => {});
    }
  }

  setTrack(mode) {
    this.setMode(mode);
  }

  /** 生成短促白噪缓冲，用于模拟磁带卡顿/电流切音/断路器撞击 */
  makeNoiseBuffer(ctx, sec) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * sec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  /** 终端与封锁恐怖声学反馈（严格遵循顶栏静音开关） */
  playCue(kind) {
    if (!this.enabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === "tick") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.045);
      g.gain.setValueAtTime(0.032, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    } else if (kind === "star_tick") {
      // 全站极轻星界交互微音（仅开启声音时触发，克制清冷不抢戏）
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1260, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.038);
      g.gain.setValueAtTime(0.017, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.046);
    } else if (kind === "inject") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.14);
      g.gain.setValueAtTime(0.04, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (kind === "tape_hitch") {
      // 第 1 次搜天青石：短促冰冷电流卡顿 + 低沉下潜顿挫
      const src = ctx.createBufferSource();
      src.buffer = this.makeNoiseBuffer(ctx, 0.11);
      const flt = ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(1650, now);
      flt.Q.value = 2.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.08, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      src.connect(flt).connect(ng).connect(ctx.destination);
      src.start(now);

      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(112, now);
      sub.frequency.exponentialRampToValueAtTime(52, now + 0.24);
      sg.gain.setValueAtTime(0.11, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      sub.connect(sg).connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.28);
    } else if (kind === "tear_hit") {
      // 第 2 次搜天青石：强烈模拟信号撕裂声 + 闷雷重击
      const src = ctx.createBufferSource();
      src.buffer = this.makeNoiseBuffer(ctx, 0.22);
      const flt = ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(2200, now);
      flt.frequency.exponentialRampToValueAtTime(420, now + 0.2);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.11, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      src.connect(flt).connect(ng).connect(ctx.destination);
      src.start(now);

      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = "sawtooth";
      sub.frequency.setValueAtTime(98, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.45);
      const lpf = ctx.createBiquadFilter();
      lpf.type = "lowpass";
      lpf.frequency.value = 260;
      sg.gain.setValueAtTime(0.16, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      sub.connect(lpf).connect(sg).connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.5);
    } else if (kind === "deny") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.linearRampToValueAtTime(106, now + 0.2);
      const flt = ctx.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.value = 390;
      g.gain.setValueAtTime(0.065, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(flt).connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (kind === "lock_slam" || kind === "breach") {
      // 强制读取进入封锁现场：重型闸门合拢般的亚低音撞击 + 金属高频共振
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(84, now);
      sub.frequency.exponentialRampToValueAtTime(26, now + 0.85);
      sg.gain.setValueAtTime(0.22, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      sub.connect(sg).connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 1.0);

      const src = ctx.createBufferSource();
      src.buffer = this.makeNoiseBuffer(ctx, 0.16);
      const bp = ctx.createBiquadFilter();
      bp.type = "lowpass";
      bp.frequency.setValueAtTime(920, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      src.connect(bp).connect(ng).connect(ctx.destination);
      src.start(now);
    } else if (kind === "relay_trip") {
      // 阶段 2 秩序失控：连续急促的冷硬机械继电器跳闸声 + 倒流低鸣
      [0, 0.085, 0.155, 0.24, 0.31].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(920 - idx * 120, now + offset);
        osc.frequency.exponentialRampToValueAtTime(140, now + offset + 0.032);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1100;
        g.gain.setValueAtTime(0.065, now + offset);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.038);
        osc.connect(bp).connect(g).connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.042);
      });

      const rev = ctx.createOscillator();
      const rg = ctx.createGain();
      rev.type = "sawtooth";
      rev.frequency.setValueAtTime(58, now);
      rev.frequency.exponentialRampToValueAtTime(165, now + 0.42);
      const lpf = ctx.createBiquadFilter();
      lpf.type = "lowpass";
      lpf.frequency.value = 420;
      rg.gain.setValueAtTime(0.001, now);
      rg.gain.linearRampToValueAtTime(0.12, now + 0.36);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      rev.connect(lpf).connect(rg).connect(ctx.destination);
      rev.start(now);
      rev.stop(now + 0.5);
    } else if (kind === "breaker_kill" || kind === "breach_cut") {
      // 处决断电：重型断路器砸断 + 高压电容坠落消亡 → 随后进入绝对 0dB 静音
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = "triangle";
      sub.frequency.setValueAtTime(125, now);
      sub.frequency.exponentialRampToValueAtTime(22, now + 0.28);
      sg.gain.setValueAtTime(0.24, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      sub.connect(sg).connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.32);

      const cap = ctx.createOscillator();
      const cg = ctx.createGain();
      cap.type = "sine";
      cap.frequency.setValueAtTime(1860, now);
      cap.frequency.exponentialRampToValueAtTime(64, now + 0.24);
      cg.gain.setValueAtTime(0.09, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      cap.connect(cg).connect(ctx.destination);
      cap.start(now);
      cap.stop(now + 0.28);

      const src = ctx.createBufferSource();
      src.buffer = this.makeNoiseBuffer(ctx, 0.14);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.16, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      src.connect(ng).connect(ctx.destination);
      src.start(now);
    } else if (kind === "shatter") {
      // 墙皮/壳层脆裂剥落：连续短促高频裂纹爆音 + 沉重下坠闷震
      [0, 0.045, 0.11, 0.19, 0.29].forEach((offset, idx) => {
        const src = ctx.createBufferSource();
        src.buffer = this.makeNoiseBuffer(ctx, 0.075);
        const hp = ctx.createBiquadFilter();
        hp.type = "bandpass";
        hp.frequency.setValueAtTime(1900 - idx * 240, now + offset);
        hp.Q.value = 1.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.13 - idx * 0.016, now + offset);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.07);
        src.connect(hp).connect(g).connect(ctx.destination);
        src.start(now + offset);
      });
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(76, now);
      sub.frequency.exponentialRampToValueAtTime(24, now + 0.72);
      sg.gain.setValueAtTime(0.22, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
      sub.connect(sg).connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.8);
    } else if (kind === "btn_arm") {
      // 强制读取按钮武装/悬停：极冷的金属棘轮锁死轻响
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(540, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.06);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 780;
      g.gain.setValueAtTime(0.042, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      osc.connect(bp).connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } else if (kind === "btn_hiss") {
      // 阶段 A/B 危险按钮悬停：极冷高频电弧微颤嘶鸣 + 金属撞针
      const src = ctx.createBufferSource();
      src.buffer = this.makeNoiseBuffer(ctx, 0.09);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(3400, now);
      bp.Q.value = 4.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.048, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.088);
      src.connect(bp).connect(ng).connect(ctx.destination);
      src.start(now);

      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1280, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
      og.gain.setValueAtTime(0.028, now);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      osc.connect(og).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    }
  }

  /** 阶段 B 长按拉闸：高压电容急促爬升充能声 */
  startHoldCharge() {
    if (!this.enabled || this.silenced) return;
    this.stopHoldCharge(false);
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.085, now + 0.06);
    master.connect(ctx.destination);

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc.type = "sawtooth";
    osc2.type = "sine";
    osc.frequency.setValueAtTime(165, now);
    osc2.frequency.setValueAtTime(330, now);

    const flt = ctx.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.setValueAtTime(420, now);
    flt.Q.value = 2.6;

    const g1 = ctx.createGain(); g1.gain.value = 0.55;
    const g2 = ctx.createGain(); g2.gain.value = 0.45;
    osc.connect(flt).connect(g1).connect(master);
    osc2.connect(g2).connect(master);
    osc.start(now);
    osc2.start(now);
    this.holdAudio = { master, osc, osc2, flt };
  }

  updateHoldCharge(p) {
    if (!this.holdAudio || !this.ctx) return;
    const now = this.ctx.currentTime;
    const k = Math.max(0, Math.min(1, p));
    this.holdAudio.osc.frequency.setTargetAtTime(165 + k * 680, now, 0.03);
    this.holdAudio.osc2.frequency.setTargetAtTime(330 + k * 1120, now, 0.03);
    this.holdAudio.flt.frequency.setTargetAtTime(420 + k * 2100, now, 0.03);
    this.holdAudio.master.gain.setTargetAtTime(0.075 + k * 0.095, now, 0.03);
  }

  stopHoldCharge(committed = false) {
    if (!this.holdAudio || !this.ctx) return;
    const h = this.holdAudio;
    this.holdAudio = null;
    const now = this.ctx.currentTime;
    try {
      h.master.gain.cancelScheduledValues(now);
      h.master.gain.setValueAtTime(Math.max(0.0001, h.master.gain.value), now);
      h.master.gain.exponentialRampToValueAtTime(0.0001, now + (committed ? 0.03 : 0.09));
      h.osc.stop(now + 0.11);
      h.osc2.stop(now + 0.11);
    } catch {}
  }

  /** 每帧平滑交叉淡入淡出（silenced 时强制归零） */
  tick(dt) {
    const rate = dt * 0.72;
    for (const [key, t] of Object.entries(this.tracks)) {
      const want = this.enabled && !this.silenced && key === this.mode ? this.targetVol : 0;
      if (this.silenced) {
        t.vol = 0;
      } else if (t.vol < want) {
        t.vol = Math.min(want, t.vol + rate * this.targetVol);
      } else if (t.vol > want) {
        t.vol = Math.max(want, t.vol - rate * this.targetVol);
      }
      t.el.volume = Math.max(0, Math.min(1, t.vol));
      if ((!this.enabled || this.silenced) && t.vol <= 0.001 && !t.el.paused) t.el.pause();
    }
  }
}
