// 只把本页已取得的前缀借给原生播放器；不持久保存实录。
const pending = new Map();
const script = new URL("../reel-resume.js", document.baseURI);
let registered = false;

function resumable(url) {
  const file = new URL(url, document.baseURI);
  return file.origin === location.origin && /-[a-f0-9]{16}\.webm$/.test(file.pathname);
}

export function warmReelResume(url) {
  if (registered || !navigator.serviceWorker || !resumable(url)) return;
  registered = true;
  navigator.serviceWorker.addEventListener("message", ({ data, ports }) => {
    if (data?.type !== "showcase-reel-prefix") return;
    const entry = pending.get(data.key);
    ports[0].postMessage(entry?.url === data.url ? entry : null);
    ports[0].close();
  });
  navigator.serviceWorker.register(script).catch(() => {});
}

export function resumeReel(url, job) {
  if (navigator.serviceWorker?.controller?.scriptURL !== script.href || !job?.size || !resumable(url)) return;
  const key = crypto.randomUUID();
  const original = new URL(url, document.baseURI);
  pending.set(key, { url: original.href, prefix: new Blob(job.chunks), total: job.total });
  original.searchParams.set("showcase-resume", key);
  return { url: original.href, release: () => pending.delete(key) };
}
