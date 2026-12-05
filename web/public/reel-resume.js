// 接续向原生 <video> 提供原文件字节；其余请求保持浏览器的默认路径。
self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.destination !== "video") return;
  const url = new URL(request.url);
  const key = url.searchParams.get("showcase-resume");
  if (!key || url.origin !== self.location.origin || !/-[a-f0-9]{16}\.webm$/.test(url.pathname)) return;
  url.searchParams.delete("showcase-resume");
  event.respondWith(readReel(event.clientId, key, url.href, request));
});

async function getPrefix(id, key, url) {
  const client = id && await self.clients.get(id);
  if (!client) return null;
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const finish = (data) => {
      clearTimeout(timer);
      port1.close();
      resolve(data);
    };
    const timer = setTimeout(() => finish(null), 80);
    port1.onmessage = ({ data }) => finish(data);
    client.postMessage({ type: "showcase-reel-prefix", key, url }, [port2]);
  });
}

async function readReel(id, key, url, request) {
  const range = request.headers.get("Range");
  const parsed = range?.match(/^bytes=(\d*)-(\d*)$/);
  const original = () => fetch(url, { headers: request.headers, signal: request.signal });
  if (range && (!parsed || (!parsed[1] && !parsed[2]))) return original();
  const entry = await getPrefix(id, key, url);
  if (!entry) return original();
  const { prefix, total } = entry;
  const start = !parsed ? 0 : parsed[1] ? Number(parsed[1]) : Math.max(0, total - Number(parsed[2]));
  const end = parsed?.[1] && parsed[2] ? Math.min(total - 1, Number(parsed[2])) : total - 1;
  if (start > end || start >= prefix.size) return original();

  const headers = {
    "Content-Type": "video/webm",
    "Accept-Ranges": "bytes",
    "Content-Length": String(end - start + 1),
    "Cache-Control": "no-store",
  };
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${total}`;
  const cached = prefix.slice(start, end + 1);
  const body = end < prefix.size ? cached : joinBytes(cached, url, prefix.size, end, total);
  return new Response(body, { status: range ? 206 : 200, headers });
}

function joinBytes(cached, url, start, end, total) {
  const abort = new AbortController();
  // 剩余部分并行起请求；播放器接收已缓存字节时不等服务器响应头。
  const response = fetch(url, { headers: { Range: `bytes=${start}-${end}` }, signal: abort.signal })
    .catch((error) => error);
  let reader = cached.stream().getReader();
  let fromCache = true;
  return new ReadableStream({
    async pull(controller) {
      while (true) {
        const { value, done } = await reader.read();
        if (!done) {
          controller.enqueue(value);
          return;
        }
        if (!fromCache) {
          controller.close();
          return;
        }
        fromCache = false;
        const tail = await response;
        if (tail instanceof Error) throw tail;
        if (tail.status !== 206 || tail.headers.get("Content-Range") !== `bytes ${start}-${end}/${total}`) {
          abort.abort();
          throw new Error("Unexpected reel range");
        }
        reader = tail.body.getReader();
      }
    },
    cancel(reason) {
      abort.abort();
      return reader.cancel(reason);
    },
  });
}
