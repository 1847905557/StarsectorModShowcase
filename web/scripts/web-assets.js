import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { readPageImages } from "./page-images.js";

const VIRTUAL_PREFIX = "virtual:showcase-reels/";
const VIRTUAL_ID = "\0" + VIRTUAL_PREFIX;
export const isReelFile = (file) => /^[^/]+\/video\/[^/]+\.(webm|webp)$/.test(file);
export const fingerprint = (data) => createHash("sha256").update(data).digest("hex").slice(0, 16);

export function publicFiles(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .sort();
}

export function readReels(root, sites, { hashed = true } = {}) {
  const catalogs = {};
  const media = new Map();
  for (const site of sites) {
    const { id: siteId, source: directory } = site;
    const stages = JSON.parse(readFileSync(join(directory, "reels.json"), "utf8"));
    const urls = {};
    for (const order of Object.values(stages)) {
      if (!order.length) {
        throw new Error(`${siteId}: 缺少默认实录`);
      }
      for (const id of order) {
        if (!/^[a-z0-9_]+$/.test(id) || Object.hasOwn(urls, id)) {
          throw new Error(`${siteId}: 无效或重复的实录 ID ${id}`);
        }
        urls[id] = {};
        for (const ext of ["webm", "webp"]) {
          const source = `${siteId}/video/${id}.${ext}`;
          const data = hashed ? readFileSync(join(root, "public", source)) : undefined;
          const name = hashed ? `${id}-${fingerprint(data)}` : id;
          urls[id][ext] = `video/${name}.${ext}`;
          media.set(source, { fileName: `${siteId}/${urls[id][ext]}`, data });
        }
      }
    }
    catalogs[siteId] = { stages, urls, pictures: readPageImages(root, site) };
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

const escapeHtml = (text) => text.replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char]);

// 原始实录留在 public 供开发使用；发布包只输出带内容指纹的版本。
export function showcaseAssets(root, sites) {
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
      reels = readReels(root, sites);
      for (const site of sites) {
        this.addWatchFile(site.declaration);
        this.addWatchFile(join(site.source, "reels.json"));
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
          : readReels(root, sites, { hashed: false }).catalogs;
        return `export default ${JSON.stringify(catalogs[site])};`;
      }
    },
    transformIndexHtml(html, { filename }) {
      const entry = relative(root, filename).replaceAll("\\", "/");
      if (entry === "index.html") {
        const links = sites.map(({ href, title, subtitle }) =>
          `    <li><a href="${href}">${escapeHtml(title)}<br><small>${escapeHtml(subtitle)}</small></a></li>`);
        return html.replace('<ul id="showcase-sites"></ul>', `<ul id="showcase-sites">\n${links.join("\n")}\n  </ul>`);
      }
      const site = sites.find((site) => site.entry === entry);
      if (!site) return;
      const chapters = [...site.chapters, ...(site.fallbackChapter ? [site.fallbackChapter] : [])];
      const links = chapters.map(({ id, num, name }) =>
        `  <a href="#${id}" data-id="${id}"${id === site.fallbackChapter?.id ? " hidden" : ""}>`
        + `<span class="cr-lbl"><em>${escapeHtml(num)}</em>${escapeHtml(name)}</span><i class="cr-tick" aria-hidden="true"></i></a>`);
      html = html.replace('<nav class="chapter-rail" id="chapter-rail" aria-label="章节导航"></nav>',
        `<nav class="chapter-rail" id="chapter-rail" aria-label="章节导航">\n${links.join("\n")}\n</nav>`);
      if (site.extraInputs.coverPosition) {
        const { w, h, box: [x0, y0, x1, y1], shade } = JSON.parse(readFileSync(site.extraInputs.coverPosition, "utf8"));
        const percent = (n, total) => `${(n / total * 100).toFixed(3)}%`;
        html = html.replace('class="L cross"', 'class="L cross" style="'
          + `left:${percent(x0, w)};top:${percent(y0, h)};width:${percent(x1 - x0, w)};height:${percent(y1 - y0, h)}"`);
        const rgb = shade.color.join(",");
        html = html.replace('class="L shade"', 'class="L shade" style="background:linear-gradient(180deg,'
          + `rgba(${rgb},0) ${percent(shade.y0, 1)},rgba(${rgb},${shade.a1}) 100%)"`);
      }
      // 先为延迟图片提供固有尺寸；下载完成前后的纸面布局保持一致。
      return html.replace(/<img\b[^>]*>/g, (tag) => {
        if (!tag.includes('loading="lazy"') || /\b(?:width|height)="/.test(tag)) return tag;
        const source = tag.match(/\bsrc="([^"]+\.webp)"/)?.[1];
        if (!source) return tag;
        const [width, height] = webpSize(readFileSync(join(publicRoot, site.id, source)));
        return tag.replace("<img", `<img width="${width}" height="${height}"`);
      });
    },
    generateBundle() {
      for (const file of publicFiles(publicRoot)) {
        const clip = reels.media.get(file);
        if (!clip && isReelFile(file)) {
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
