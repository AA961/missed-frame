import { CHARACTER_SLUGS, TECHNIQUE_SLUGS } from "./app/techniques/slugs";

/** Netlify sets URL to the main address of the site while it builds. */
const siteUrl = (
  process.env.NUXT_PUBLIC_SITE_URL ??
  process.env.URL ??
  ""
).replace(/\/+$/, "");

/** Runs in the browser only. The page is an empty shell, written once at build time so a reload or a cold start costs no server. */
const TRAINING = { ssr: false } as const;
/** What a player recorded belongs to them. There is nothing on these pages for a search engine. */
const PERSONAL = {
  ...TRAINING,
  headers: { "x-robots-tag": "noindex" },
} as const;
const SHELLS = [
  "/practice",
  "/controller-lab",
  "/challenges",
  "/replays",
  "/analytics",
  "/settings",
];
const PUBLIC_PAGES = [
  "/",
  "/techniques",
  "/characters",
  "/mechanics",
  ...TECHNIQUE_SLUGS.map((slug) => `/techniques/${slug}`),
  ...CHARACTER_SLUGS.map((slug) => `/characters/${slug}`),
];

/** The saved theme is put on before the first paint, so the page never flashes in another colour. */
const THEME_SCRIPT = `try{var t=JSON.parse(localStorage.getItem('tekken-execution-lab/settings')).theme;if(/^[a-z]+$/.test(t))document.documentElement.dataset.look=t}catch(e){}`;

export default defineNuxtConfig({
  compatibilityDate: "2026-12-01",
  modules: ["@pinia/nuxt", "@nuxt/eslint"],
  ssr: true,

  // Files import what they use by name, so the same code also builds without Nuxt. Only the public components are found by themselves.
  imports: { scan: false },
  components: { dirs: [{ path: "~/components/public", pathPrefix: false }] },
  pinia: { storesDirs: [] },

  css: ["~/styles/main.scss"],
  app: {
    head: {
      htmlAttrs: { lang: "en" },
      title: "Tekken Execution Lab",
      meta: [
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1, viewport-fit=cover",
        },
        { name: "theme-color", content: "#3b0d1a" },
      ],
      link: [
        {
          rel: "icon",
          type: "image/png",
          sizes: "192x192",
          href: "/icons/192.png",
        },
        { rel: "manifest", href: "/manifest.webmanifest" },
        { rel: "apple-touch-icon", href: "/icons/192.png" },
      ],
      script: [{ innerHTML: THEME_SCRIPT, tagPosition: "head" }],
      noscript: [
        {
          innerHTML:
            "The trainer needs JavaScript. The technique, character and mechanics pages can be read without it.",
          tagPosition: "bodyOpen",
        },
      ],
    },
  },

  runtimeConfig: { public: { siteUrl } },

  routeRules: {
    "/practice/**": TRAINING,
    "/controller-lab/**": TRAINING,
    "/challenges/**": TRAINING,
    // Written twice, because not every host reads "/replays/**" as also meaning "/replays".
    "/replays": PERSONAL,
    "/replays/**": PERSONAL,
    "/analytics": PERSONAL,
    "/analytics/**": PERSONAL,
    "/settings": PERSONAL,
    "/settings/**": PERSONAL,
    // Every known guide is written at build time. Any other address is answered by the server, with a real 404.
    "/techniques/**": { ssr: true },
    "/characters/**": { ssr: true },
    "/sw.js": { headers: { "cache-control": "no-cache" } },
  },
  nitro: {
    prerender: {
      routes: [...PUBLIC_PAGES, ...SHELLS],
      crawlLinks: false,
      failOnError: true,
    },
  },

  hooks: {
    "build:manifest": (manifest) => {
      // Files a page might need later are not fetched ahead of time. A guide should not cost a reader the whole trainer,
      // and the service worker stores everything for a player anyway.
      // Pictures come in several sizes, and the page asks for the one it needs by itself.
      for (const file of Object.values(manifest)) {
        file.dynamicImports = [];
        if (file.resourceType === "image") file.prefetch = false;
      }
      // Every trainer page needs these two. Named here, the browser asks for them at once and not after the first script has run.
      const nameOf = (end: string): string => {
        const name = Object.keys(manifest).find((key) => key.endsWith(end));
        if (!name) throw new Error(`${end} is missing from the build`);
        return name;
      };
      const always = [
        nameOf("layouts/training.vue"),
        nameOf("components/shell/TrainingRuntime.vue"),
      ];
      for (const page of SHELLS) {
        const file = manifest[nameOf(`pages${page}/index.vue`)];
        file.imports = [...new Set([...(file.imports ?? []), ...always])];
      }
    },
  },

  // No page loads data, so there is nothing to put in payload files.
  // The service worker looks after new versions, so Nuxt does not have to ask for them as well.
  experimental: { payloadExtraction: false, appManifest: false },
  vite: { assetsInclude: ["**/*.bin"], build: { target: "es2022" } },

  typescript: {
    strict: true,
    tsConfig: {
      compilerOptions: {
        noUncheckedIndexedAccess: false,
        noUnusedLocals: true,
        noUnusedParameters: true,
        noFallthroughCasesInSwitch: true,
        allowImportingTsExtensions: true,
      },
    },
  },
  telemetry: false,
});
