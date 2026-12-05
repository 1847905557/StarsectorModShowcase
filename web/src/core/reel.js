// 公共实录视频引擎（Polaris 与 Templars 共用）：舞台可见或主动打开时加载，进入视口才播放。
import { pauseReelPrefetch, reelOrder, reelUrl, registerReel, takePrefetchedReel } from "./reel-prefetch.js";
import { resumeReel } from "./reel-resume.js";

export class Reel {
  /**
   * @param {HTMLVideoElement} el
   * @param {{cues?: Record<string, [number, string][]>, onCue?: (name: string) => void}} opts
   */
  constructor(el, { cues = {}, onCue = () => {} } = {}) {
    this.el = el;
    this.cues = cues;
    this.onCue = onCue;
    this.order = reelOrder(el);
    this.ok = {};          // 片段 ID → 录像能否播放
    this.blobUrl = null;
    this.resumeSource = null;
    this.srcId = null;
    this.id = null;        // 正在播放的录像
    this.want = null;      // 最近一次请求的录像
    this.active = false;   // 外部条件：这一节在视口内
    this.armed = false;    // 舞台已打开，允许前台拉取
    this._deferred = null;
    this.last = 0;
    this.fadeEnd = 0;      // 上一段录像淡出结束的时刻（performance.now()）
    this.frameEl = el.closest(".aperture-frame");
    el.muted = true;
    el.loop = true;
    el.playsInline = true;
    el.preload = "none";

    const target = el.closest(".aperture-wrap");
    // 后台队列负责预取；用户进入或主动打开舞台时才升级为前台。
    new IntersectionObserver(
      ([entry]) => this.setActive(entry.intersectionRatio >= 0.001),
      { threshold: 0.001 },
    ).observe(target);
    registerReel(this);
  }

  /** 舞台可见或主动打开后，立即准备待播片段。 */
  arm() {
    if (this.armed) return;
    this.armed = true;
    const fn = this._deferred;
    this._deferred = null;
    fn?.();
  }

  /** 换到某段录像；能播放时 resolve(true)，没有这段录像时 resolve(false) */
  show(id, { force = false } = {}) {
    this.cancel?.();
    this.clearResumeRecovery?.();
    if (this.armed || force) pauseReelPrefetch();
    this.want = id;
    this.id = null;
    if (force) this.armed = true;
    if (this.el.classList.contains("on") || this.el.classList.contains("has-poster")) {
      this.fadeEnd = performance.now() + 200;
    }
    this.el.classList.remove("on", "has-poster");
    this.frameEl?.classList.remove("is-loading");
    if (this.ok[id] === false) {
      this.el.pause();
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      const el = this.el;
      let timer = null;
      let settled = false;
      let source;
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
          if (this.resumeSource) this.recoverResume(source);
        } else {
          el.classList.remove("has-poster");
        }
        resolve(good);
      };
      const onLoad = () => done(true);
      const onErr = () => {
        if (this.resumeSource) {
          this.resumeSource.release();
          this.resumeSource = null;
          el.src = source;
          el.load();
        } else {
          done(false);
        }
      };

      const startLoad = () => {
        if (settled) return;
        pauseReelPrefetch();
        timer = setTimeout(() => {
          if (settled) return;
          el.addEventListener("loadeddata", onLoad);
          el.addEventListener("error", onErr);
          el.poster = reelUrl(id, "webp");
          el.classList.add("has-poster");
          source = reelUrl(id);
          const job = takePrefetchedReel(source);
          const blob = job?.blob;
          const previousBlob = this.blobUrl;
          this.resumeSource?.release();
          this.resumeSource = blob ? null : resumeReel(source, job);
          this.blobUrl = blob ? URL.createObjectURL(blob) : null;
          this.srcId = id;
          if (!blob) {
            this.frameEl?.classList.add("is-loading");
          }
          el.preload = "auto";
          el.src = this.blobUrl ?? this.resumeSource?.url ?? source;
          el.load();
          if (previousBlob) {
            URL.revokeObjectURL(previousBlob);
          }
        }, Math.max(0, this.fadeEnd - performance.now()));
      };

      this.cancel = () => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (this._deferred === startLoad) this._deferred = null;
        off();
        this.resumeSource?.release();
        this.resumeSource = null;
        this.frameEl?.classList.remove("is-loading");
        resolve(false);
      };

      if (this.armed) startLoad();
      else this._deferred = startLoad;
    });
  }

  // 有些媒体错误在首帧画出后才上报，回到原地址时保留播放位置。
  recoverResume(source) {
    const el = this.el;
    const restore = () => {
      el.currentTime = at;
      this.clearResumeRecovery();
      this.sync();
    };
    let at;
    const recover = () => {
      at = el.currentTime;
      this.resumeSource.release();
      this.resumeSource = null;
      el.addEventListener("loadeddata", restore, { once: true });
      el.src = source;
      el.load();
    };
    this.clearResumeRecovery = () => {
      el.removeEventListener("error", recover);
      el.removeEventListener("loadeddata", restore);
      this.clearResumeRecovery = null;
    };
    el.addEventListener("error", recover, { once: true });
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
    pauseReelPrefetch();
    this.sync();
  }

  sync() {
    if (this.id && this.active) {
      this.el.play().catch(() => {});
    } else {
      this.el.pause();
    }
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
