import { CHARACTER_SLUGS, TECHNIQUE_SLUGS } from './app/techniques/slugs'

/** Netlify sets URL to the main address of the site while it builds. */
const siteUrl = (process.env.NUXT_PUBLIC_SITE_URL ?? process.env.URL ?? '').replace(/\/+$/, '')

/** Runs in the browser only. The page is an empty shell, written once at build time so a reload or a cold start costs no server. */
const TRAINING = { ssr: false } as const
/** What a player recorded belongs to them. There is nothing on these pages for a search engine. */
const PERSONAL = { ...TRAINING, headers: { 'x-robots-tag': 'noindex' } } as const
const SHELLS = ['/practice', '/controller-lab', '/challenges', '/replays', '/analytics', '/settings']
const PUBLIC_PAGES = ['/', '/techniques', '/characters', '/mechanics', ...TECHNIQUE_SLUGS.map((slug) => `/techniques/${slug}`), ...CHARACTER_SLUGS.map((slug) => `/characters/${slug}`)]

/** The saved theme is put on before the first paint, so the page never flashes in another colour. */
const THEME_SCRIPT = `try{var t=JSON.parse(localStorage.getItem('tekken-execution-lab/settings')).theme;if(/^[a-z]+$/.test(t))document.documentElement.dataset.look=t}catch(e){}`

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  modules: ['@pinia/nuxt', '@nuxt/eslint'],
  ssr: true,

  // Files import what they use by name, so the same code also builds without Nuxt. Only the public components are found by themselves.
  imports: { scan: false },
  components: { dirs: [{ path: '~/components/public', pathPrefix: false }] },
  pinia: { storesDirs: [] },

  css: ['~/styles/main.scss'],
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'Tekken Execution Lab',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#0d1013' },
      ],
      link: [
        { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icons/192.png' },
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'apple-touch-icon', href: '/icons/192.png' },
      ],
      script: [{ innerHTML: THEME_SCRIPT, tagPosition: 'head' }],
      noscript: [{ innerHTML: 'The trainer needs JavaScript. The technique, character and mechanics pages can be read without it.' , tagPosition: 'bodyOpen' }],
    },
  },

  runtimeConfig: { public: { siteUrl } },

  routeRules: {
    '/practice/**': TRAINING,
    '/controller-lab/**': TRAINING,
    '/challenges/**': TRAINING,
    '/replays/**': PERSONAL,
    '/analytics/**': PERSONAL,
    '/settings/**': PERSONAL,
    // Every known guide is written at build time. Any other address is answered by the server, with a real 404.
    '/techniques/**': { ssr: true },
    '/characters/**': { ssr: true },
    '/sw.js': { headers: { 'cache-control': 'no-cache' } },
  },
  nitro: { prerender: { routes: [...PUBLIC_PAGES, ...SHELLS], crawlLinks: false, failOnError: true } },

  hooks: {
    // The browser would fetch the trainer ahead of time on every public page. A guide should not cost a reader the whole trainer.
    'build:manifest': (manifest) => {
      for (const file of Object.values(manifest)) file.dynamicImports = file.dynamicImports?.filter((name) => !name.includes('components/shell/'))
    },
  },

  // No page loads data, so there is nothing to put in payload files.
  experimental: { payloadExtraction: false },
  vite: { assetsInclude: ['**/*.bin'], build: { target: 'es2022' } },

  typescript: {
    strict: true,
    tsConfig: { compilerOptions: { noUncheckedIndexedAccess: false, noUnusedLocals: true, noUnusedParameters: true, noFallthroughCasesInSwitch: true, allowImportingTsExtensions: true } },
  },
  telemetry: false,
})
