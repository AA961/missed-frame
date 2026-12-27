# Dependency audit

Checked against the npm registry on 24 December 2026. "Latest" is the `latest` tag. No alpha, beta, nightly or release candidate is installed, and there are no overrides, resolutions, `--force` or `--legacy-peer-deps`.

Node.js: `^22.22.3 || ^24.15.0 || >=26.0.0`, which is what Nuxt 4.7.1 asks for. Everything was built and tested on Node 22.24.0 with npm 10.9.9.

| Package                            | Before       | Latest          | Installed       | Compatibility                 | Reason                                                                                                    |
| ---------------------------------- | ------------ | --------------- | --------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| nuxt                               | none         | 4.7.1           | 4.7.1           | Vite 8, Vue 3.5, vue-router 5 | New. Version 5 only exists as an alpha                                                                    |
| vue                                | 3.5.48       | 3.5.48          | 3.5.48          |                               |                                                                                                           |
| vue-router                         | none         | 5.7.6           | 5.7.6           | Used by Nuxt itself           | New. Listed because shared code imports it by name                                                        |
| pinia                              | 4.1.1        | 4.1.1           | 4.1.1           |                               |                                                                                                           |
| @pinia/nuxt                        | none         | 1.0.4           | 1.0.4           | Pinia 4, Nuxt 4               | New                                                                                                       |
| @vueuse/core                       | 15.1.0       | 15.1.0          | 15.1.0          | Vue 3.5                       |                                                                                                           |
| three, @types/three                | 0.187.0      | 0.188.0         | 0.188.0         |                               | Updated, 3D checks passed                                                                                 |
| vite                               | 8.4.5        | 8.4.6           | 8.4.6           | Nuxt 4.7                      | Updated                                                                                                   |
| **typescript**                     | 6.0.3        | 7.1.2           | **6.0.3**       | vue-tsc 3.4.4                 | **Held back.** The type checker for Vue files does not run on TypeScript 7 yet. I tried it, and it failed |
| **sass**                           | 1.109.0      | 2.3.0           | **1.109.0**     | Vite 8 asks for `^1.70.0`     | **Held back.** Version 2 is outside what Vite supports                                                    |
| vue-tsc                            | 3.4.4        | 3.4.4           | 3.4.4           |                               |                                                                                                           |
| vitest                             | 5.1.2        | 5.1.2           | 5.1.2           | Vite 8                        |                                                                                                           |
| @vitejs/plugin-vue                 | 6.1.2        | 6.1.2           | 6.1.2           |                               | Single-file build and unit tests                                                                          |
| vite-plugin-singlefile             | 2.3.4        | 2.3.4           | 2.3.4           |                               | Single-file build                                                                                         |
| fake-indexeddb                     | 6.2.9        | 6.2.9           | 6.2.9           |                               |                                                                                                           |
| @types/node                        | 26.6.12      | 26.6.12         | 26.6.12         |                               |                                                                                                           |
| @fontsource/saira, saira-condensed | 5.3.1        | 5.3.1           | 5.3.1           |                               |                                                                                                           |
| playwright                         | from outside | 1.66.1          | 1.66.1          |                               | New. The browser tests used a global copy before                                                          |
| eslint, @nuxt/eslint               | none         | 10.17.0, 1.17.0 | 10.17.0, 1.17.0 |                               | New, for `npm run lint`                                                                                   |

## Left out on purpose

| Package                         | Why not                                                                                                                                             |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| @vueuse/nuxt                    | One function of VueUse is used, in two files, and it is imported by name                                                                            |
| @vite-pwa/nuxt                  | The service worker has rules of its own: keep the old cache name, wait during practice, store every page. It is about 80 lines without a dependency |
| @nuxtjs/sitemap, @nuxtjs/robots | Two small server routes do it                                                                                                                       |
| @nuxt/test-utils                | The integration tests start the real built server, which tests more                                                                                 |

## Known advisories

`npm audit` reports 10 findings, 9 moderate and 1 high. All of them sit in packages that Nitro uses while it builds:

- `minimatch`, through `readdir-glob`, `archiver` and `nitropack`. npm's only offer is to go back to Nuxt 4.6.3 with `--force`.
- `tar`, through `@mapbox/node-pre-gyp`, `@vercel/nft` and `nitropack`. `npm audit fix` changes nothing, because no compatible fixed version exists yet.

Neither package is part of the built server or of what the browser gets, and the build does not unpack archives from strangers. Look again with each Nuxt update.
