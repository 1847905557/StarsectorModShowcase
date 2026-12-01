import { resolve } from "node:path";
import { defineConfig } from "vite";

// 相对路径：GitHub Pages 部署在 /<仓库名>/ 下也能直接用
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, "index.html"),
        templars: resolve(import.meta.dirname, "templars/index.html"),
      },
    },
  },
});
