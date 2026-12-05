import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { isReelFile, publicFiles, readReels } from "./web-assets.js";
import { readSites } from "./sites.js";
import { verifyInChromium } from "./verify-browser.js";

const root = resolve(import.meta.dirname, "..");
const publicRoot = resolve(root, "public");
const { values: { base, dist } } = parseArgs({
  options: {
    base: { type: "string", default: "./" },
    dist: { type: "string", default: resolve(root, "dist") },
  },
});
assert.ok(base === "./" || /^\/(?:[\w.-]+\/)*$/.test(base), `无效的发布路径：${base}`);
const prefix = base === "./" ? "/" : base;
const artifact = resolve(dist);

function inspect(file) {
  const ffprobe = process.env.FFPROBE ?? "ffprobe";
  return JSON.parse(execFileSync(
    ffprobe,
    ["-v", "error", "-show_streams", "-of", "json", file],
    { encoding: "utf8", windowsHide: true },
  )).streams;
}

const sites = await readSites(root);
const { catalogs, media } = readReels(root, sites);
const expected = new Set();
for (const source of publicFiles(publicRoot)) {
  assert.ok(!source.toLowerCase().endsWith(".mp4"), `发布目录含母版：${source}`);
  const clip = media.get(source);
  const name = clip?.fileName ?? source;
  const file = resolve(artifact, name);
  const actual = readFileSync(file);
  assert.ok(actual.equals(clip?.data ?? readFileSync(resolve(publicRoot, source))), `发布内容不一致：${name}`);
  expected.add(name);
  if (!clip) continue;
  const tracks = inspect(file);
  assert.equal(tracks.length, 1, name);
  const [track] = tracks;
  assert.deepEqual([track.codec_type, track.width, track.height], ["video", 2560, 1440], name);
  if (name.endsWith(".webm")) {
    assert.equal(track.codec_name, "vp9", name);
    assert.equal(track.r_frame_rate, "60/1", name);
  } else {
    assert.equal(track.codec_name, "webp", name);
  }
}
const reelOutputs = publicFiles(artifact).filter(isReelFile);
assert.deepEqual(reelOutputs, [...media.values()].map(({ fileName }) => fileName).sort(), "发布包实录清单");

function verifyReferences(file, refs) {
  const url = new URL(prefix + file, "http://localhost");
  for (const ref of refs) {
    if (ref.startsWith("#")) continue;
    const target = new URL(ref, url);
    if (target.origin !== url.origin) continue;
    assert.ok(target.pathname.startsWith(prefix), `${file} 超出发布路径：${ref}`);
    const name = decodeURIComponent(target.pathname.slice(prefix.length));
    const local = resolve(artifact, name, target.pathname.endsWith("/") ? "index.html" : "");
    assert.ok(statSync(local).isFile(), `${file} 缺少 ${ref}`);
  }
}
const pages = ["index.html", ...sites.map(({ entry }) => entry)];
for (const page of pages) {
  const html = readFileSync(resolve(artifact, page), "utf8");
  verifyReferences(page, [...html.matchAll(/\b(?:href|src)="([^"#]+)"/g)].map(([, ref]) => ref));
}
for (const file of publicFiles(artifact).filter((name) => name.endsWith(".css"))) {
  const css = readFileSync(resolve(artifact, file), "utf8");
  verifyReferences(file, [...css.matchAll(/url\((?:"([^"]+)"|'([^']+)'|([^)]+))\)/g)]
    .map(([, quoted, single, bare]) => (quoted ?? single ?? bare).trim()));
}
let pictures = 0;
for (const { id, entry } of sites) {
  const refs = catalogs[id].pictures.map(({ file }) => file);
  verifyReferences(entry, refs);
  pictures += refs.length;
}
console.log(`文件验收：${pages.length} 个入口、${expected.size} 个公共文件、${media.size / 2} 对视频和封面、${pictures} 个站内图片引用`);
await verifyInChromium({ dist: artifact, prefix, sites, catalogs });
