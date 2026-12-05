export default {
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
    far: "end",
    dependency: "crusade",
    cover: "kv",
    past: "past-kv",
    capture: "s=contact&at=0.5&ship=tem_jesuit&capture",
    touchFallback: { id: "fallback", chapters: 3 },
    suite: "./verify.js",
  },
};
