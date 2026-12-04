import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

export const SITES = ["polaris", "templars"];
const VIRTUAL_PREFIX = "virtual:showcase-reels/";
const VIRTUAL_ID = "\0" + VIRTUAL_PREFIX;
export const fingerprint = (data) => createHash("sha256").update(data).digest("hex").slice(0, 16);

export function publicFiles(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .sort();
}

export function readReels(root, { hashed = true } = {}) {
  const catalogs = {};
  const media = new Map();
  for (const site of SITES) {
    const stages = JSON.parse(readFileSync(join(root, "src", site, "reels.json"), "utf8"));
    const urls = {};
    for (const order of Object.values(stages)) {
      if (!order.length) {
        throw new Error(`${site}: 缺少默认实录`);
      }
      for (const id of order) {
        if (!/^[a-z0-9_]+$/.test(id) || Object.hasOwn(urls, id)) {
          throw new Error(`${site}: 无效或重复的实录 ID ${id}`);
        }
        urls[id] = {};
        for (const ext of ["webm", "webp"]) {
          const source = `${site}/video/${id}.${ext}`;
          const data = hashed ? readFileSync(join(root, "public", source)) : undefined;
          const name = hashed ? `${id}-${fingerprint(data)}` : id;
          urls[id][ext] = `video/${name}.${ext}`;
          media.set(source, { fileName: `${site}/${urls[id][ext]}`, data });
        }
      }
    }
    catalogs[site] = { stages, urls };
  }
  return { catalogs, media };
}

function webpSize(data) {
  // 静态插图的三种 WebP 首块：扩展、无损以及有损帧头。
  const type = data.toString("ascii", 12, 16);
  if (type === "VP8X") return [1 + data.readUIntLE(24, 3), 1 + data.readUIntLE(27, 3)];
  if (type === "VP8L") {
    const packed = data.readUInt32LE(21);
    return [1 + (packed & 0x3fff), 1 + ((packed >>> 14) & 0x3fff)];
  }
  if (type === "VP8 ") return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff];
  throw new Error("无法读取静态插图的 WebP 尺寸");
}

// 原始实录留在 public 供开发使用；发布包只输出带内容指纹的版本。
export function showcaseAssets(root) {
  const publicRoot = join(root, "public");
  let production;
  let reels;
  return {
    name: "showcase-assets",
    configResolved(config) {
      production = config.command === "build";
    },
    buildStart() {
      if (!production) return;
      reels = readReels(root);
      for (const site of SITES) {
        this.addWatchFile(join(root, "src", site, "reels.json"));
      }
      for (const file of reels.media.keys()) {
        this.addWatchFile(join(publicRoot, file));
      }
    },
    resolveId(id) {
      if (id.startsWith(VIRTUAL_PREFIX)) return "\0" + id;
    },
    load(id) {
      if (id.startsWith(VIRTUAL_ID)) {
        const site = id.slice(VIRTUAL_ID.length);
        this.addWatchFile(join(root, "src", site, "reels.json"));
        const catalogs = production
          ? reels.catalogs
          : readReels(root, { hashed: false }).catalogs;
        return `export default ${JSON.stringify(catalogs[site])};`;
      }
    },
    transformIndexHtml(html, { filename }) {
      if (relative(root, filename).replaceAll("\\", "/") !== "templars/index.html") return;
      // 先为延迟图片提供固有尺寸；下载完成前后的纸面布局保持一致。
      return html.replace(/<img\b[^>]*>/g, (tag) => {
        if (!tag.includes('loading="lazy"') || /\b(?:width|height)="/.test(tag)) return tag;
        const source = tag.match(/\bsrc="([^"]+\.webp)"/)?.[1];
        if (!source) return tag;
        const [width, height] = webpSize(readFileSync(join(publicRoot, "templars", source)));
        return tag.replace("<img", `<img width="${width}" height="${height}"`);
      });
    },
    generateBundle() {
      for (const file of publicFiles(publicRoot)) {
        const clip = reels.media.get(file);
        if (!clip && /^(polaris|templars)\/video\/[^/]+\.(webm|webp)$/.test(file)) {
          this.error(`实录未登记：${file}`);
        }
        this.emitFile({
          type: "asset",
          fileName: clip?.fileName ?? file,
          source: clip?.data ?? readFileSync(join(publicRoot, file)),
        });
      }
    },
  };
}
