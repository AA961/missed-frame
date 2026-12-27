import { fileURLToPath, URL } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const project = (path: string): string =>
  fileURLToPath(new URL(`../../${path}`, import.meta.url));

/** Packs the whole trainer into one HTML file that opens with a double click. It shares all its code with the Nuxt app. */
export default defineConfig({
  root: project("build/standalone"),
  base: "./",
  publicDir: false,
  assetsInclude: ["**/*.bin"],
  plugins: [vue(), viteSingleFile()],
  resolve: { alias: { "@": project("app") } },
  define: { "import.meta.server": "false", "import.meta.client": "true" },
  build: {
    outDir: project("dist-single"),
    emptyOutDir: true,
    target: "es2022",
  },
});
