// 公共实录视频引擎（Polaris 与 Templars 共用，位于 core/）：
//   · 直接播放未二次转码的原版 1080p60 VP9 WebM（<dir><id>.webm）+ 原生 1080p 首帧 WebP（<dir><id>.webp）
//   · 附加版本参数 ?v=orig 彻底穿透旧缓存，确保浏览器绝不命中历史低清缓存
//   · T=0 零抢跑：仅在视口临近（rootMargin 900px）、激活或用户主动跳转时拉取
//   · 看当前、预热下一段：当前片段稳定可播后，低优先级静默预热同舞台下一段（内存 Blob 缓存），切 Tab 0ms 秒播
const MEDIA_VER = "v=orig";

export class Reel {
  /**
   * @param {HTMLVideoElement} el
   * @param {{dir: string, cues?: Record<string, [number, string][]>, onCue?: (name: string) => void, order?: string[]}} opts
   */
  constructor(el, { dir, cues = {}, onCue = () => {}, order = [] }) {
    this.el = el;
    this.dir = dir;
    this.cues = cues;
    this.onCue = onCue;
    this.order = order;
    this.ok = {};          // 片段 ID → 录像能否播放
    this.blobUrls = {};    // 预热完成的片段 ID → 本地 blob: URL（切换零 RTT）
    this.prefetched = new Set();
    this._prefetchAbort = null;
    this._prefetchTimer = null;
    this.id = null;        // 正在播放的录像
    this.want = null;      // 最近一次请求的录像
    this.active = false;   // 外部条件：这一节在视口内
    this.armed = false;    // 是否已进入临近视窗，允许真正发起网络拉取
    this._deferred = null;
    this.last = 0;
    this.fadeEnd = 0;      // 上一段录像淡出结束的时刻（performance.now()）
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

  /** 取消正在进行的低优先级预热，确保用户主动点切的片段独占全部带宽 */
  cancelPrefetch() {
    if (this._prefetchTimer) { clearTimeout(this._prefetchTimer); this._prefetchTimer = null; }
    if (this._prefetchAbort) { this._prefetchAbort.abort(); this._prefetchAbort = null; }
  }

  /** 当前片段可播后，低优先级静默预热同舞台的下一段（首帧 WebP + MP4 进本地 Blob） */
  schedulePrefetchNext(currentId) {
    if (!this.order.length || !this.armed) return;
    const idx = this.order.indexOf(currentId);
    if (idx < 0 || this.order.length <= 1) return;
    const nextId = this.order[(idx + 1) % this.order.length];
    if (!nextId || nextId === currentId || this.prefetched.has(nextId) || this.ok[nextId] === false) return;

    this.cancelPrefetch();
    this._prefetchTimer = setTimeout(() => {
      this._prefetchTimer = null;
      if (this.want !== currentId || !this.active) return;
      this.prefetched.add(nextId);

      // 先预热原生 1080p 首帧底图
      const img = new Image();
      img.decoding = "async";
      img.src = `${this.dir}${nextId}.webp?${MEDIA_VER}`;

      // 再低优先级流式拉取下一段原版 WebM 写入内存 Blob，点击切换时 0ms 秒播
      const ctrl = new AbortController();
      this._prefetchAbort = ctrl;
      fetch(`${this.dir}${nextId}.webm?${MEDIA_VER}`, { signal: ctrl.signal, priority: "low" })
        .then((res) => (res.ok ? res.blob() : null))
        .then((blob) => {
          if (this._prefetchAbort === ctrl) this._prefetchAbort = null;
          if (blob && !this.blobUrls[nextId]) {
            this.blobUrls[nextId] = URL.createObjectURL(blob);
          }
        })
        .catch(() => {
          if (this._prefetchAbort === ctrl) this._prefetchAbort = null;
          this.prefetched.delete(nextId);
        });
    }, 700);
  }

  /** 换到某段录像；能播放时 resolve(true)，没有这段录像时 resolve(false) */
  show(id, { force = false } = {}) {
    this.cancel?.();
    this.cancelPrefetch();
    this.want = id;
    this.id = null;
    if (force) this.armed = true;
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
          this.schedulePrefetchNext(id);
        } else {
          el.classList.remove("has-poster");
        }
        resolve(good);
      };
      const onLoad = () => done(true);
      const onErr = () => done(false);

      const startLoad = () => {
        if (settled) return;
        timer = setTimeout(() => {
          if (settled) return;
          el.addEventListener("loadeddata", onLoad);
          el.addEventListener("error", onErr);
          el.poster = `${this.dir}${id}.webp?${MEDIA_VER}`;
          el.classList.add("has-poster");
          const cachedBlob = this.blobUrls[id];
          if (!cachedBlob) this.frameEl?.classList.add("is-loading");
          el.preload = "auto";
          el.src = cachedBlob || `${this.dir}${id}.webm?${MEDIA_VER}`;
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
    if (on && this.id) this.schedulePrefetchNext(this.id);
    if (!on) this.cancelPrefetch();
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
