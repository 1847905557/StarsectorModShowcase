import { CHAPTERS } from "./chapters.js";

export default {
  chapters: CHAPTERS,
  order: 20,
  title: "北极星之首",
  subtitle: "Polaris Prime · 孤星启明",
  collectPictures({ readJson, files, add }) {
    for (const { ships } of readJson("data/fleet.json")) {
      for (const { id } of ships) {
        add("fleet", `ships/${id}.webp`);
      }
    }
    for (const { weapons } of readJson("data/arsenal.json")) {
      for (const { id } of weapons) {
        add("arsenal", `weapons/${id}.webp`);
      }
    }
    for (const file of files("planets")) {
      if (file !== "academy.webp" && file.endsWith(".webp")) {
        add("system", `planets/${file}`);
      }
    }
    const { trees, perks } = readJson("data/perks.json");
    for (const { grid } of trees) {
      for (const id of grid.flat()) {
        if (id !== "empty") {
          add("academy", `icons/perks/${perks[id].icon}`);
        }
      }
    }
  },
  browser: {
    coverImages: [".nb-cover img", ".cover-crest"],
    coverWait: "**/fonts/ShowcaseMono.woff2",
    fonts: [
      { selector: ".cover-title .latin", family: "Showcase Latin", file: "ShowcaseLatin-Light.woff2", weight: 300 },
      { selector: ".cover-notes dd", family: "Showcase Sans", file: "ShowcaseSans.woff2" },
      { selector: "#traits .chapter h2", family: "Showcase Serif", file: "ShowcaseSerif.woff2", weight: 200 },
      { selector: "#traits .prose p", family: "Showcase Serif", file: "ShowcaseSerif.woff2", weight: 300 },
      { selector: "#traits .chapter .numeral", family: "Showcase Numerals", file: "ShowcaseNumerals.woff2" },
    ],
    far: "credits",
    chapterLead: { chunk: "fleet", ready: "#fleet .ln-ship" },
    dependency: "sections_mid",
    unrelated: "arrival",
    cover: "cover",
    past: "past-cover",
    capture: "s=fleet-reel&at=0.5&capture",
    suite: "./verify.js",
  },
};
