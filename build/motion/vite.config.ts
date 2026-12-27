import { fileURLToPath, URL } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const project = (path: string): string =>
  fileURLToPath(new URL(`../../${path}`, import.meta.url));

/** The film on its own page, apart from the trainer: a preview with a timeline, and the page the export draws from. */
export default defineConfig({
  root: project("build/motion"),
  base: "./",
  publicDir: false,
  assetsInclude: ["**/*.bin"],
  plugins: [vue(), viteSingleFile()],
  resolve: { alias: { "@": project("app") } },
  define: { "import.meta.server": "false", "import.meta.client": "true" },
  build: {
    outDir: project("dist-motion"),
    emptyOutDir: true,
    target: "es2022",
    chunkSizeWarningLimit: 6000,
  },
});
