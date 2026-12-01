// 实录视频：每个战例一段游戏内录像（web/public/templars/video/<舰船 ID>.webm|mp4）。
// 视频不带音轨，音效按提示点（秒）由页面的 SoundBank 播放。某段录像还没到位时 show() 返回 false，由调用方退回模拟演示。
const EXT = (() => {
  const v = document.createElement("video");
  return v.canPlayType('video/webm; codecs="vp9"') ? "webm" : "mp4";
})();

export class Reel {
  /**
   * @param {HTMLVideoElement} el
   * @param {{dir: string, cues: Record<string, [number, string][]>, onCue: (name: string) => void}} opts
   */
  constructor(el, { dir, cues, onCue }) {
    this.el = el;
    this.dir = dir;
    this.cues = cues;
    this.onCue = onCue;
    this.ok = {};        // 舰船 ID → 录像能否播放（未试过为 undefined）
    this.id = null;      // 正在播放的录像
    this.want = null;    // 最近一次请求的录像
    this.active = false; // 外部条件：这一节在视口内且纸已分开
    this.last = 0;
    this.fadeEnd = 0;    // 上一段录像淡出结束的时刻（performance.now()）
    el.muted = true;
    el.loop = true;
    el.playsInline = true;
    el.preload = "none";
  }

  /** 换到某段录像；能播放时 resolve(true)，没有这段录像时 resolve(false) */
  show(id) {
    // 上一次换片还没加载完就又换了：先撤掉它的监听，免得新录像的事件被记到旧舰头上
    this.cancel?.();
    this.want = id;
    this.id = null;
    // 正在显示的录像开始淡出：记下淡出结束的时刻，换片要等到那时（连续换舰时沿用上一次的结束时刻）
    if (this.el.classList.contains("on")) this.fadeEnd = performance.now() + 200;
    this.el.classList.remove("on");
    if (this.ok[id] === false) { this.el.pause(); return Promise.resolve(false); }
    return new Promise((resolve) => {
      const el = this.el;
      const off = () => {
        el.removeEventListener("loadeddata", onLoad);
        el.removeEventListener("error", onErr);
        this.cancel = null;
      };
      const done = (good) => {
        off();
        this.ok[id] = good;
        this.id = good ? id : null;
        if (good) { el.currentTime = 0; this.last = 0; el.classList.add("on"); this.sync(); }
        resolve(good);
      };
      const onLoad = () => done(true);
      const onErr = () => done(false);
      // 等上一段录像淡出（.2s，见 style.css）再换片：立刻换 src 会把旧画面瞬间清空，淡出就变成一闪
      const timer = setTimeout(() => {
        el.addEventListener("loadeddata", onLoad);
        el.addEventListener("error", onErr);
        // 初始 preload="none" 免得页面一打开就下载录像；真要演示时改成 auto，否则 load() 之后浏览器不取数据，loadeddata 永远不来
        el.preload = "auto";
        el.src = `${this.dir}${id}.${EXT}`;
        el.load();
      }, Math.max(0, this.fadeEnd - performance.now()));
      this.cancel = () => { clearTimeout(timer); off(); resolve(false); };
    });
  }

  /** 从头重放当前录像 */
  replay() {
    if (!this.id) return false;
    this.el.currentTime = 0;
    this.last = 0;
    this.sync();
    return true;
  }

  setActive(on) {
    if (on === this.active) return;
    this.active = on;
    this.sync();
  }

  sync() {
    if (this.id && this.active) this.el.play().catch(() => {});
    else this.el.pause();
  }

  /** 每帧检查是否越过音效提示点；录像循环回开头时重新计 */
  tick() {
    if (!this.id || this.el.paused) return;
    const t = this.el.currentTime;
    if (t < this.last) this.last = 0;
    for (const [at, name] of this.cues[this.id] ?? []) if (at > this.last && at <= t) this.onCue(name);
    this.last = t;
  }
}
