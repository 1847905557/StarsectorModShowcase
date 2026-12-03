// 实录视频：每个战例一段游戏内录像（web/public/{polaris,templars}/video/<ID>.mp4|webm + <ID>.webp 首帧底图）。
// 视频不带音轨，音效按提示点（秒）由页面的 SoundBank 播放。
// 关键性能策略：页面启动（T=0）绝不抢跑拉取视频；仅在视口临近（rootMargin 900px）、激活或用户主动点切时才触发加载。
const EXT = (() => {
  const v = document.createElement("video");
  // faststart H.264 MP4 首包即含 moov 索引且普遍硬件解码，在跨网 CDN 下起播最快；不支持时回退 VP9 WebM
  if (v.canPlayType('video/mp4; codecs="avc1.4d401f"') || v.canPlayType("video/mp4")) return "mp4";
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
    this.ok = {};        // 片段 ID → 录像能否播放（未试过为 undefined）
    this.id = null;      // 正在播放的录像
    this.want = null;    // 最近一次请求的录像
    this.active = false; // 外部条件：这一节在视口内
    this.armed = false;  // 是否已进入临近视窗，允许真正发起网络拉取
    this._deferred = null;
    this.last = 0;
    this.fadeEnd = 0;    // 上一段录像淡出结束的时刻（performance.now()）
    this.frameEl = el.closest(".aperture-frame");
    el.muted = true;
    el.loop = true;
    el.playsInline = true;
    el.preload = "none";

    // 提前约 1 屏（900px）静默预热当前片段；用户还在封面时 0 KB 视频流量
    if (typeof IntersectionObserver !== "undefined") {
      const target = el.closest(".aperture-wrap") || el;
      this._io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          this._io?.disconnect();
          this._io = null;
          this.arm();
        }
      }, { rootMargin: "900px 0px" });
      this._io.observe(target);
    } else {
      this.armed = true;
    }
  }

  /** 解除首屏延迟锁，若已有待播片段则立刻拉取 */
  arm() {
    if (this.armed) return;
    this.armed = true;
    if (this._io) { this._io.disconnect(); this._io = null; }
    const fn = this._deferred;
    this._deferred = null;
    fn?.();
  }

  /** 换到某段录像；能播放时 resolve(true)，没有这段录像时 resolve(false) */
  show(id, { force = false } = {}) {
    // 上一次换片还没加载完就又换了：先撤掉它的监听，免得新录像的事件被记到旧片段头上
    this.cancel?.();
    this.want = id;
    this.id = null;
    if (force) this.armed = true;
    // 正在显示的录像开始淡出：记下淡出结束的时刻，换片要等到那时（连续换片时沿用上一次的结束时刻）
    if (this.el.classList.contains("on") || this.el.classList.contains("has-poster")) {
      this.fadeEnd = performance.now() + 200;
    }
    this.el.classList.remove("on", "has-poster");
    this.frameEl?.classList.remove("is-loading");
    if (this.ok[id] === false) { this.el.pause(); return Promise.resolve(false); }
    return new Promise((resolve) => {
      const el = this.el;
      let timer = null;
      let settled = false;
      const off = () => {
        el.removeEventListener("loadeddata", onLoad);
        el.removeEventListener("error", onErr);
        this.cancel = null;
      };
      const done = (good) => {
        if (settled) return;
        settled = true;
        off();
        this.frameEl?.classList.remove("is-loading");
        this.ok[id] = good;
        this.id = good ? id : null;
        if (good) {
          el.currentTime = 0;
          this.last = 0;
          el.classList.add("on");
          this.sync();
        } else {
          el.classList.remove("has-poster");
        }
        resolve(good);
      };
      const onLoad = () => done(true);
      const onErr = () => done(false);

      const startLoad = () => {
        if (settled) return;
        // 等上一段录像淡出（.2s，见 style.css）再换片：立刻换 src 会把旧画面瞬间清空，淡出就变成一闪
        timer = setTimeout(() => {
          if (settled) return;
          el.addEventListener("loadeddata", onLoad);
          el.addEventListener("error", onErr);
          // 先挂极轻首帧 WebP 避免黑屏等待，再按需流式加载视频
          el.poster = `${this.dir}${id}.webp`;
          el.classList.add("has-poster");
          this.frameEl?.classList.add("is-loading");
          el.preload = "auto";
          el.src = `${this.dir}${id}.${EXT}`;
          el.load();
        }, Math.max(0, this.fadeEnd - performance.now()));
      };

      this.cancel = () => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (this._deferred === startLoad) this._deferred = null;
        off();
        this.frameEl?.classList.remove("is-loading");
        resolve(false);
      };

      if (this.armed) startLoad();
      else this._deferred = startLoad;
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
    if (on) this.arm();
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
