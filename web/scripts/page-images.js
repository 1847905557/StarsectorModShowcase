import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export function readPageImages(root, site) {
  const publicRoot = join(root, "public", site.id);
  const html = readFileSync(join(root, site.entry), "utf8");
  const pictures = new Map();

  function add(chapter, file) {
    let picture = pictures.get(file);
    if (!picture) {
      picture = { file, bytes: statSync(join(publicRoot, file)).size, chapters: [] };
      pictures.set(file, picture);
    }
    if (!picture.chapters.includes(chapter)) {
      picture.chapters.push(chapter);
    }
  }

  site.collectPictures?.({
    readJson: (file) => JSON.parse(readFileSync(join(site.source, file), "utf8")),
    files: (directory) => readdirSync(join(publicRoot, directory)).sort(),
    add,
  });

  // 网页按章节排列；从源码收录插图和声明式背景，不扫描无关素材。
  const sections = [];
  for (const [tag] of html.matchAll(/<\/?section\b[^>]*>|<(?:img|div)\b[^>]*>/g)) {
    if (tag.startsWith("<section")) {
      sections.push(tag.match(/\bid="([^"]+)"/)?.[1]);
    } else if (tag.startsWith("</section")) {
      sections.pop();
    } else if (tag.startsWith("<img")) {
      const chapter = sections.at(-1);
      const file = tag.match(/\bsrc="([^"]+\.(?:png|webp))"/)?.[1];
      if (chapter && file) {
        add(chapter, file);
      }
    } else {
      const file = tag.match(/\bdata-bg="([^"]+)"/)?.[1];
      const chapter = tag.match(/\bdata-neb="([^"]+)"/)?.[1] ?? sections.at(-1);
      if (chapter && file) {
        add(chapter, file);
      }
    }
  }
  return [...pictures.values()];
}
