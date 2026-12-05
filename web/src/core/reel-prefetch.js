// 图片和实录共用一个后台请求名额和一份速率预算。
import { createPictureQueue } from "./picture-prefetch.js";
import { warmReelResume } from "./reel-resume.js";

const QUIET_MS = 1200;
const BYTES_PER_SECOND = 64 * 1024;
const VIDEO_CHUNK_BYTES = 64 * 1024;
const reels = new Map();
const media = new Set();
const failed = new Set();
const videoJobs = new Map();
let catalog;
let stages = null;
let timer;
let quietUntil = 0;
let foreground = 0;
let transfer = null;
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
  const job = videoJobs.get(url);
  if (!job?.blob) videoJobs.delete(url);
  return job;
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
  const ranked = [];
  for (const { el, wrap, order } of stages) {
    const rect = wrap.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const reel = reels.get(el);
    const visible = inView(rect);
    if (visible && (
      !reel?.id || el.buffered.length !== 1 || el.buffered.start(0) > 0.05
      || el.buffered.end(0) < el.duration - 0.05
    )) {
      // 当前段还没缓冲完时，别启动别的实录请求。
      return;
    }
    const distance = Math.max(0, rect.top - innerHeight, -rect.bottom) + (rect.bottom <= 0 ? 100 : 0);
    const start = visible ? (order.indexOf(reel.id) + 1) % order.length : order.indexOf(reel?.want ?? order[0]);
    ranked.push({ reel, distance, order, start });
  }
  ranked.sort((a, b) => a.distance - b.distance);
  const ready = ({ reel }, id) => {
    const url = reelUrl(id);
    return reel?.srcId !== id && reel?.ok[id] !== false && !failed.has(url) && !videoJobs.get(url)?.blob ? url : null;
  };
  // 先为各舞台准备一段，再补齐同舞台的其他片段，避免远端舞台饿死。
  for (const stage of ranked) {
    const url = ready(stage, stage.order[stage.start]);
    if (url) return url;
  }
  for (const stage of ranked) {
    const { order, start } = stage;
    for (let i = 1; i < order.length; i++) {
      const url = ready(stage, order[(start + i) % order.length]);
      if (url) return url;
    }
  }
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
  if (url && pictureBytesThisTurn >= VIDEO_CHUNK_BYTES) {
    await prefetchVideo(url);
    return;
  }

  const picture = pictures.next();
  if (picture) {
    await prefetchPicture(picture);
  } else if (url) {
    await prefetchVideo(url);
  }
}

async function prefetchVideo(url) {
  const current = videoJobs.get(url) ?? { chunks: [], size: 0, total: 0, blob: null };
  videoJobs.set(url, current);
  pictureBytesThisTurn = 0;

  // 每次只借用一小段带宽；切换任务时保留各视频已完成的分段。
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
    const bytes = await res.blob();
    if (ctrl.signal.aborted || current !== videoJobs.get(url)) return;
    if (bytes.size !== +range[2] - start + 1) {
      failed.add(url);
      return;
    }
    current.chunks.push(bytes);
    current.size += bytes.size;
    current.total = +range[3];
    if (current.size < current.total) warmReelResume(url);
    if (current.size === current.total) {
      current.blob = new Blob(current.chunks, { type: "video/webm" });
      current.chunks = [];
    }
  } catch {
    if (!ctrl.signal.aborted) {
      failed.add(url);
    }
  } finally {
    if (failed.has(url)) videoJobs.delete(url);
    release();
  }
}

export function startMediaPrefetch() {
  stages = [...document.querySelectorAll(".aperture-wrap video.reel")].map((el) => ({
    el,
    wrap: el.closest(".aperture-wrap"),
    order: reelOrder(el),
  }));
  pictures = createPictureQueue(catalog.pictures, pauseReelPrefetch);
  for (const event of ["scroll", "wheel", "pointerdown", "keydown", "click", "resize", "pagehide", "pageshow"]) {
    window.addEventListener(event, pauseReelPrefetch, { capture: true, passive: true });
  }
  window.addEventListener("load", pauseReelPrefetch);
  document.addEventListener("visibilitychange", pauseReelPrefetch);
  pauseReelPrefetch();
}
