// 音效：默认静音，用户打开后才创建 AudioContext 并加载（支持按章动态注册音效）
import { trackReelForeground } from "./reel-prefetch.js";

export class SoundBank {
  /** @param {Record<string, string[]>} [manifest] 名称 → 若干变体的 URL，播放时随机取一个 */
  constructor(manifest = {}) {
    this.manifest = { ...manifest };
    this.buffers = {};
    this.loadingMap = new Map();
    this.enabled = false;
    this.ctx = null;
    this.lastPlay = {};
  }

  /** 动态注册新章节音效；若当前已开启声音则立刻后台解码 */
  register(manifest) {
    if (!manifest) return;
    const added = [];
    for (const [name, urls] of Object.entries(manifest)) {
      if (!this.manifest[name]) {
        this.manifest[name] = urls;
        added.push([name, urls]);
      }
    }
    if (this.enabled && this.ctx && added.length) {
      this._loadEntries(added);
    }
  }

  _loadEntries(entries) {
    return Promise.all(entries.map(([name, urls]) => {
      if (this.loadingMap.has(name)) return this.loadingMap.get(name);
      const requests = urls.map(async (u) => {
        try {
          const res = await fetch(u);
          return await this.ctx.decodeAudioData(await res.arrayBuffer());
        } catch (e) {
          console.warn("音效加载失败", u, e);
          return null;
        }
      });
      const p = trackReelForeground(Promise.all(requests)).then((list) => {
        this.buffers[name] = list.filter(Boolean);
      });
      this.loadingMap.set(name, p);
      return p;
    }));
  }

  async enable() {
    this.enabled = true;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.ctx.destination);
    }
    await this.ctx.resume();
    await this._loadEntries(Object.entries(this.manifest));
  }

  disable() {
    this.enabled = false;
    this.ctx?.suspend();
  }

  /** 同名音效在 minGap 秒内只播一次，避免密集命中时叠成噪音 */
  play(name, { volume = 1, pitch = 1, minGap = 0.04 } = {}) {
    if (!this.enabled || !this.ctx) return;
    const list = this.buffers[name];
    if (!list?.length) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastPlay[name] ?? -1) < minGap) return;
    this.lastPlay[name] = now;
    const src = this.ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = pitch;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(this.master);
    src.start();
  }
}
