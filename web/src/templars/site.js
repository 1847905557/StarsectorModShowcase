import { CHAPTERS, FALLBACK_CHAPTER } from "./chapters.js";

export default {
  chapters: CHAPTERS,
  fallbackChapter: FALLBACK_CHAPTER,
  order: 10,
  title: "圣殿骑士团 Continued",
  subtitle: "敌对势力 · 威胁通报",
  // 纸面样式和封面定位共用长图原件。
  extraInputs: {
    paper: "../posters/templars/src/av.css",
    coverPosition: "../posters/templars/assets/cover/layers/cross.json",
  },
  collectPictures({ readJson, files, add }) {
    const textures = readJson("lattice/textures.json");
    for (const file of Object.values(textures)) {
      add("lattice", file);
    }
    for (const file of files("silhouettes")) {
      if (file.endsWith(".webp")) {
        add("crusade", `silhouettes/${file}`);
      }
    }
    add("overview", "paper/grain.webp");
  },
  browser: {
    coverImages: [".kv .L.base", ".kv .L.cross"],
    coverWait: "**/cover/layers/base.webp",
    fonts: [
      { selector: ".kv-title h1", family: "Showcase Serif", file: "ShowcaseSerif.woff2", weight: 700 },
      { selector: ".kv-title .latin", family: "Cinzel", file: "Cinzel.woff2" },
      { selector: ".kv-title .sub", family: "Uncial Antiqua", file: "UncialAntiqua-Regular.woff2" },
      { selector: ".kv-foot .r", family: "Showcase Mono", file: "ShowcaseMono.woff2" },
      { selector: ".sound", family: "Showcase Sans", file: "ShowcaseSans.woff2" },
    ],
    far: "end",
    chapterLead: { chunk: "contact", ready: "#contact .aperture-stage .index button" },
    dependency: "crusade",
    cover: "kv",
    past: "past-kv",
    capture: "s=contact&at=0.5&ship=tem_jesuit&capture",
    touchFallback: { id: "fallback", chapters: 3 },
    suite: "./verify.js",
  },
};
