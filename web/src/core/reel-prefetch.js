// 两个展页共用一条后台预取队列；前台资源和用户操作随时让它停下来。
const QUIET_MS = 1200;
const CHUNK_BYTES = 256 * 1024;
const CHUNK_PAUSE_MS = 1000;
const reels = new Map();
const media = new Set();
const failed = new Set();
let catalog;
let stages = null;
let timer;
let quietUntil = 0;
let foreground = 0;
let transfer = null;
let job = null;

export function setReelCatalog(siteCatalog) {
  catalog = siteCatalog;
}

export const reelOrder = (el) => catalog.stages[el.closest("section[id]").id];
export const reelUrl = (id, ext = "webm") => catalog.urls[id][ext];

function wake(delay = 0) {
  if (!stages || timer !== undefined || document.hidden) return;
  timer = setTimeout(() => {
    timer = undefined;
    prefetch();
  }, delay);
}

export function pauseReelPrefetch() {
  if (!stages) return;
  quietUntil = performance.now() + QUIET_MS;
  transfer?.abort();
  wake(QUIET_MS);
}

export function trackReelForeground(promise) {
  foreground++;
  pauseReelPrefetch();
  return promise.finally(() => {
    foreground--;
    if (foreground === 0) {
      pauseReelPrefetch();
    }
  });
}

export function watchReelMedia(el) {
  media.add(el);
  for (const event of ["loadstart", "waiting", "seeking", "stalled"]) {
    el.addEventListener(event, pauseReelPrefetch);
  }
  for (const event of ["playing", "suspend", "error"]) {
    el.addEventListener(event, () => wake());
  }
}

export function registerReel(reel) {
  reels.set(reel.el, reel);
  watchReelMedia(reel.el);
}

export function takePrefetchedReel(url) {
  if (job?.url !== url) return null;
  const { blob } = job;
  job = null;
  return blob;
}

function inView({ top, bottom, width, height }) {
  return width > 0 && height > 0 && bottom > 0 && top < window.innerHeight;
}

function hasForegroundWork() {
  if (document.readyState !== "complete" || foreground || document.fonts.status === "loading") return true;
  if ([...media].some((el) => el.networkState === el.NETWORK_LOADING)) return true;
  return [...document.images].some((img) => !img.complete && inView(img.getBoundingClientRect()));
}

function nextVideo() {
  let ahead;
  let behind;
  for (const { el, wrap, first } of stages) {
    const rect = wrap.getBoundingClientRect();
    if (!rect.height) continue;
    const reel = reels.get(el);
    if (inView(rect)) {
      // 第一帧可播不等于带宽空闲。当前段完整缓冲后，才预取同舞台的下一段。
      if (
        !reel?.id ||
        el.buffered.length !== 1 ||
        el.buffered.start(0) > 0.05 ||
        el.buffered.end(0) < el.duration - 0.05
      ) {
        return;
      }
      const order = reel.order;
      const id = order[(order.indexOf(reel.id) + 1) % order.length];
      return id !== reel.id && reel.ok[id] !== false ? reelUrl(id) : null;
    }
    const id = reel?.want ?? first;
    const url = reel?.srcId === id || reel?.ok[id] === false
      ? null
      : reelUrl(id);
    if (rect.top >= window.innerHeight) {
      ahead ??= { url };
    } else {
      behind = { url };
    }
  }
  return (ahead ?? behind)?.url;
}

async function prefetch() {
  if (transfer || document.hidden || navigator.connection?.saveData) return;
  const wait = quietUntil - performance.now();
  if (wait > 0) {
    wake(wait);
    return;
  }
  if (hasForegroundWork()) {
    wake(500);
    return;
  }
  const url = nextVideo();
  if (!url || failed.has(url)) return;
  if (job?.url !== url) {
    job = { url, chunks: [], size: 0, total: 0, blob: null };
  }
  if (job.blob) return;

  // 每次只借用一小段带宽；让路时保留已完成的分段，未完成的分段可中止。
  const current = job;
  const start = current.size;
  const ctrl = new AbortController();
  transfer = ctrl;
  try {
    const res = await fetch(url, {
      headers: { Range: `bytes=${start}-${start + CHUNK_BYTES - 1}` },
      priority: "low",
      signal: ctrl.signal,
    });
    const range = res.headers.get("Content-Range")?.match(/^bytes (\d+)-(\d+)\/(\d+)$/);
    if (
      res.status !== 206 ||
      !range ||
      +range[1] !== start ||
      +range[2] >= start + CHUNK_BYTES ||
      (current.total && +range[3] !== current.total)
    ) {
      ctrl.abort();
      failed.add(url);
      return;
    }
    const bytes = await res.arrayBuffer();
    if (ctrl.signal.aborted || current !== job) return;
    if (bytes.byteLength !== +range[2] - start + 1) {
      failed.add(url);
      return;
    }
    current.chunks.push(bytes);
    current.size += bytes.byteLength;
    current.total = +range[3];
    if (current.size === current.total) {
      current.blob = new Blob(current.chunks, { type: "video/webm" });
      current.chunks = [];
    }
  } catch {
    if (!ctrl.signal.aborted) {
      failed.add(url);
    }
  } finally {
    transfer = null;
    wake(CHUNK_PAUSE_MS);
  }
}

export function startReelPrefetch() {
  stages = [...document.querySelectorAll(".aperture-wrap video.reel")].map((el) => ({
    el,
    wrap: el.closest(".aperture-wrap"),
    first: reelOrder(el)[0],
  }));
  for (const event of ["scroll", "wheel", "pointerdown", "keydown", "click", "resize", "pagehide", "pageshow"]) {
    window.addEventListener(event, pauseReelPrefetch, { capture: true, passive: true });
  }
  window.addEventListener("load", pauseReelPrefetch);
  document.addEventListener("visibilitychange", pauseReelPrefetch);
  pauseReelPrefetch();
}
