import { resolve } from "node:path";
import { defineConfig } from "vite";
import { showcaseAssets } from "./scripts/web-assets.js";

const root = import.meta.dirname;

// 相对路径：GitHub Pages 部署在 /<仓库名>/ 下也能直接用
export default defineConfig({
  base: "./",
  plugins: [showcaseAssets(root)],
  // 纸面样式和封面定位共用长图原件。
  server: { fs: { allow: [root,
    resolve(root, "../posters/templars/src/av.css"),
    resolve(root, "../posters/templars/assets/cover/layers/cross.json"),
  ] } },
  build: {
    target: "es2022",
    copyPublicDir: false,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, "index.html"),
        templars: resolve(import.meta.dirname, "templars/index.html"),
        polaris: resolve(import.meta.dirname, "polaris/index.html"),
      },
    },
  },
});
