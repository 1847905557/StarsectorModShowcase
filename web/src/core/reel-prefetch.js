// 图片和实录共用一个后台请求名额和一份速率预算。
import { createPictureQueue } from "./picture-prefetch.js";

const QUIET_MS = 1200;
const BYTES_PER_SECOND = 64 * 1024;
const VIDEO_CHUNK_BYTES = 64 * 1024;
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
let pictures;
let nextSlot = 0;
let pictureBytesThisTurn = VIDEO_CHUNK_BYTES;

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

function reserve(bytes) {
  // 按请求体积安排下一次启动；不限制前台，也不尝试控制每个数据包。
  nextSlot = performance.now() + Math.ceil(bytes / BYTES_PER_SECOND * 1000);
  const ctrl = new AbortController();
  transfer = ctrl;
  return ctrl;
}

function release() {
  transfer = null;
  wake(Math.max(0, nextSlot - performance.now()));
}

async function prefetchPicture(picture) {
  const ctrl = reserve(picture.bytes);
  try {
    const response = await fetch(picture.url, { priority: "low", signal: ctrl.signal });
    if (response.ok) {
      await response.arrayBuffer();
      pictureBytesThisTurn += picture.bytes;
    }
    if (!ctrl.signal.aborted) {
      pictures.finish(picture.url);
    }
  } catch {
    if (!ctrl.signal.aborted) {
      pictures.finish(picture.url);
    }
  } finally {
    release();
  }
}

async function prefetch() {
  if (transfer || document.hidden || navigator.connection?.saveData) return;
  const wait = Math.max(quietUntil, nextSlot) - performance.now();
  if (wait > 0) {
    wake(wait);
    return;
  }
  if (hasForegroundWork()) {
    wake(500);
    return;
  }

  const url = nextVideo();
  const videoReady = url && !failed.has(url) && (job?.url !== url || !job.blob);
  if (videoReady && pictureBytesThisTurn >= VIDEO_CHUNK_BYTES) {
    await prefetchVideo(url);
    return;
  }

  const picture = pictures.next();
  if (picture) {
    await prefetchPicture(picture);
  } else if (videoReady) {
    await prefetchVideo(url);
  }
}

async function prefetchVideo(url) {
  if (job?.url !== url) {
    job = { url, chunks: [], size: 0, total: 0, blob: null };
  }
  pictureBytesThisTurn = 0;

  // 每次只借用一小段带宽；让路时保留已完成的分段，未完成的分段可中止。
  const current = job;
  const start = current.size;
  const ctrl = reserve(VIDEO_CHUNK_BYTES);
  try {
    const res = await fetch(url, {
      headers: { Range: `bytes=${start}-${start + VIDEO_CHUNK_BYTES - 1}` },
      priority: "low",
      signal: ctrl.signal,
    });
    const range = res.headers.get("Content-Range")?.match(/^bytes (\d+)-(\d+)\/(\d+)$/);
    if (
      res.status !== 206 ||
      !range ||
      +range[1] !== start ||
      +range[2] >= start + VIDEO_CHUNK_BYTES ||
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
    release();
  }
}

export function startMediaPrefetch() {
  stages = [...document.querySelectorAll(".aperture-wrap video.reel")].map((el) => ({
    el,
    wrap: el.closest(".aperture-wrap"),
    first: reelOrder(el)[0],
  }));
  pictures = createPictureQueue(catalog.pictures, pauseReelPrefetch);
  for (const event of ["scroll", "wheel", "pointerdown", "keydown", "click", "resize", "pagehide", "pageshow"]) {
    window.addEventListener(event, pauseReelPrefetch, { capture: true, passive: true });
  }
  window.addEventListener("load", pauseReelPrefetch);
  document.addEventListener("visibilitychange", pauseReelPrefetch);
  pauseReelPrefetch();
}
