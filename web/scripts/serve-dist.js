import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { resolve, sep } from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webm": "video/webm",
  ".webp": "image/webp",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".ogg": "audio/ogg",
};

export async function serveDist(dist, prefix) {
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (!pathname.startsWith(prefix)) {
      res.writeHead(404).end();
      return;
    }

    const file = resolve(dist, pathname.slice(prefix.length), pathname.endsWith("/") ? "index.html" : "");
    const stat = file.startsWith(dist + sep) && statSync(file, { throwIfNoEntry: false });
    if (!stat || !stat.isFile()) {
      res.writeHead(404).end();
      return;
    }

    const type = TYPES[file.slice(file.lastIndexOf("."))] ?? "application/octet-stream";
    const headers = {
      "Content-Type": type,
      "Accept-Ranges": "bytes",
      "Cache-Control": "max-age=600",
    };

    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = range ? +range[1] : 0;
    const end = range?.[2] ? Math.min(+range[2], stat.size - 1) : stat.size - 1;
    if (req.headers.range && (!range || start > end)) {
      res.writeHead(416, { "Content-Range": `bytes */${stat.size}` }).end();
      return;
    }
    if (range) {
      headers["Content-Range"] = `bytes ${start}-${end}/${stat.size}`;
    }
    headers["Content-Length"] = Math.max(0, end - start + 1);
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === "HEAD" || end < start) {
      res.end();
      return;
    }

    const stream = createReadStream(file, { start, end });
    res.once("close", () => stream.destroy());
    stream.on("error", () => res.destroy());
    stream.pipe(res);
  });
  await new Promise((done, fail) => server.once("error", fail).listen(0, "127.0.0.1", done));
  return {
    url: `http://127.0.0.1:${server.address().port}${prefix}`,
    close: () => new Promise((done) => server.close(done)),
  };
}
