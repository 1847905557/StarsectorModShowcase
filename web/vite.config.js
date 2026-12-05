import { resolve } from "node:path";
import { defineConfig } from "vite";
import { showcaseAssets } from "./scripts/web-assets.js";
import { readSites } from "./scripts/sites.js";

const root = import.meta.dirname;
const sites = await readSites(root);

// 相对路径：GitHub Pages 部署在 /<仓库名>/ 下也能直接用
export default defineConfig({
  base: "./",
  plugins: [showcaseAssets(root, sites)],
  server: { fs: { allow: [root, ...sites.flatMap((site) => Object.values(site.extraInputs))] } },
  build: {
    target: "es2022",
    copyPublicDir: false,
    rollupOptions: {
      input: {
        index: resolve(root, "index.html"),
        ...Object.fromEntries(sites.map(({ id, entry }) => [id, resolve(root, entry)])),
      },
    },
  },
});
