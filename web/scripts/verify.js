import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { publicFiles, readReels, SITES } from "./web-assets.js";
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

const { catalogs, media } = readReels(root);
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
const reelOutputs = publicFiles(artifact).filter((file) => /^(polaris|templars)\/video\/[^/]+\.(webm|webp)$/.test(file));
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
for (const page of ["index.html", ...SITES.map((site) => `${site}/index.html`)]) {
  const html = readFileSync(resolve(artifact, page), "utf8");
  verifyReferences(page, [...html.matchAll(/\b(?:href|src)="([^"#]+)"/g)].map(([, ref]) => ref));
}
for (const file of publicFiles(artifact).filter((name) => name.endsWith(".css"))) {
  const css = readFileSync(resolve(artifact, file), "utf8");
  verifyReferences(file, [...css.matchAll(/url\((?:"([^"]+)"|'([^']+)'|([^)]+))\)/g)]
    .map(([, quoted, single, bare]) => (quoted ?? single ?? bare).trim()));
}
const data = (name) => JSON.parse(readFileSync(resolve(root, "src/polaris/data", name + ".json"), "utf8"));
const { trees, perks } = data("perks");
const assetsFromData = new Set([
  ...data("fleet").flatMap(({ ships }) => ships.map(({ id }) => `ships/${id}.webp`)),
  ...data("arsenal").flatMap(({ weapons }) => weapons.map(({ id }) => `weapons/${id}.webp`)),
  ...trees.flatMap(({ grid }) => grid.flat()
    .filter((id) => id !== "empty")
    .map((id) => `icons/perks/${perks[id].icon}`)),
]);
verifyReferences("polaris/index.html", assetsFromData);
console.log(`文件验收：3 个入口、${expected.size} 个公共文件、${media.size / 2} 对视频和封面、${assetsFromData.size} 个数据引用`);
await verifyInChromium({ dist: artifact, prefix, catalogs });
