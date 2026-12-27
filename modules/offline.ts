import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { defineNuxtModule } from "nuxt/kit";

/** Asked fresh each time, or only meant for a browser that has a network. */
const isLeftOut = (path: string): boolean =>
  path === "sw.js" ||
  (path.startsWith("_") && !path.startsWith("_nuxt/")) ||
  path === "_nuxt/builds/latest.json" ||
  path.endsWith(".map");

/** `practice/index.html` is opened as `/practice`. */
const addressOf = (path: string): string =>
  path === "index.html" ? "/" : `/${path.replace(/\/index\.html$/, "")}`;

/** Writes a service worker that knows the exact files of this build, so every page of the trainer opens without a network. */
export default defineNuxtModule({
  meta: { name: "execution-lab-offline" },
  setup(_options, nuxt) {
    if (nuxt.options.dev) return;
    const template = join(
      nuxt.options.rootDir,
      "build/offline/serviceWorker.js",
    );
    // After pages and scripts are in the public folder, and before the server lists its files.
    nuxt.hook("nitro:build:public-assets", (nitro) => {
      const folder = nitro.options.output.publicDir;
      const files = readdirSync(folder, {
        recursive: true,
        withFileTypes: true,
      })
        .filter((entry) => entry.isFile())
        .map((entry) =>
          relative(folder, join(entry.parentPath, entry.name)).replaceAll(
            "\\",
            "/",
          ),
        )
        .filter((path) => !isLeftOut(path))
        .sort();
      if (!files.some((path) => path.startsWith("_nuxt/")))
        throw new Error(
          "The offline copy would have no scripts. Did the build order of Nuxt change?",
        );
      const hash = createHash("sha256");
      for (const path of files)
        hash.update(path).update(readFileSync(join(folder, path)));
      const source = readFileSync(template, "utf8")
        .replace("__VERSION__", hash.digest("hex").slice(0, 12))
        .replace("__FILES__", JSON.stringify(files.map(addressOf)));
      writeFileSync(join(folder, "sw.js"), source);
      nitro.logger.success(`Offline support for ${files.length} files`);
    });
  },
});
