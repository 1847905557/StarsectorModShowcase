// 音效：默认静音，用户打开后才创建 AudioContext 并加载（浏览器要求由用户操作触发）
export class SoundBank {
  /** @param {Record<string, string[]>} manifest 名称 → 若干变体的 URL，播放时随机取一个 */
  constructor(manifest) {
    this.manifest = manifest;
    this.buffers = {};
    this.enabled = false;
    this.ctx = null;
    this.loading = null;
    this.lastPlay = {};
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
    this.loading ??= Promise.all(Object.entries(this.manifest).map(async ([name, urls]) => {
      this.buffers[name] = (await Promise.all(urls.map(async (u) => {
        try {
          const res = await fetch(u);
          return await this.ctx.decodeAudioData(await res.arrayBuffer());
        } catch (e) {
          console.warn("音效加载失败", u, e);
          return null;
        }
      }))).filter(Boolean);
    }));
    await this.loading;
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
