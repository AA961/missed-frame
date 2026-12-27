# Build, run and publish

Nothing has been published. These are the steps for when you want to.

## What you need

- Node.js 22.22.3 or newer in version 22, 24.15 or newer in version 24, or 26 and up. `.nvmrc` says 22, which is what was tested.
- `npm ci` once after getting the source. It also writes the types that editors need.

## Commands

| Command                | Result                                                                  |
| ---------------------- | ----------------------------------------------------------------------- |
| `npm run dev`          | Development server, usually <http://localhost:3000>                     |
| `npm run build`        | The website, in `.output`                                               |
| `npm run preview`      | Runs that build                                                         |
| `npm run build:single` | One HTML file, `dist-single/index.html`, that opens with a double click |
| `npm run analyze`      | What is in the browser files, in `.nuxt/analyze`                        |

## Settings

| Variable               | Meaning                                                                                                                   | Needed                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `NUXT_PUBLIC_SITE_URL` | The public address, such as `https://example.org`. Used for canonical addresses, social links, the sitemap and robots.txt | For publishing anywhere but Netlify |
| `PORT`, `HOST`         | Where the Node server listens. Default port 3000                                                                          | No                                  |

Set the address **before** `npm run build`, because the public pages are written during the build. Netlify sets `URL` by itself and that is used when the variable is missing. Without either, no canonical address is written. No domain is built into the code.

Everything that starts with `NUXT_PUBLIC_` reaches the browser. There are no secrets today. A later one belongs in `runtimeConfig` next to `public`, never inside it.

## Netlify

`netlify.toml` holds the build command `npm run build` and the publish folder `dist`. Nitro sees that it runs on Netlify and writes its own format: finished pages in `dist`, one function in `.netlify`.

1. Connect the repository in Netlify, or run `netlify deploy --build` with their command-line tool.
2. Leave command and folder as they are.
3. If you add your own domain, make it the primary one, so `URL` is right. Then build again.

What was checked here, without an account: the build with `NETLIFY=true` succeeds, and its function answers known guides, short addresses with a 301, unknown ones with a 404, robots.txt and the sitemap. The published site itself was not tested, because nothing was published.

Sources: [Nuxt on Netlify](https://docs.netlify.com/build/frameworks/framework-setup-guides/nuxt/), [Deploy Nuxt to Netlify](https://nuxt.com/deploy/netlify), [Nitro on Netlify](https://nitro.build/deploy/providers/netlify).

## Your own Node server

```
npm ci
NUXT_PUBLIC_SITE_URL=https://example.org npm run build
node .output/server/index.mjs
```

In PowerShell, set the address first with `$env:NUXT_PUBLIC_SITE_URL = "https://example.org"`. `.output` holds everything it needs, so only that folder has to be copied. Put HTTPS in front of it: browsers allow the offline copy and controllers only on HTTPS or localhost.

## Only static files

The folder `.output/public` works on a plain file host for every known page, because all of them are written at build time. Without a server you lose:

- the 301 from short addresses such as `/techniques/kbd` to the full one,
- the real 404 page, unless the host is told to use its own,
- robots.txt and the sitemap,
- the `noindex` header on Replays, Analytics and Settings.

## Offline copy

After the first visit to a trainer page, the browser stores the whole app: 180 files, 4.1 MB, or about 1.5 MB as a compressed download. From then on every page opens without a network. A new version is stored in the background and waits. A notice offers it after practice, never during it, and it also takes over once all tabs are closed.

The old Vue version used the same file name for its worker and the same kind of cache name. If you publish this one at the same address, it takes over from the old one, and the old cache is removed.

## Moving your data

A browser keeps settings and results per address. These four are all separate, even on one computer: `Missed Frame.html` opened with a double click, the old Vue site, `localhost:3000`, and the published site.

1. In the old place: Settings, Data, **Export everything**.
2. In the new place: Settings, Data, **Import a backup**, and choose the file.
3. Decide whether to use its settings as well.

Results that are already there are not doubled. The file format is the same in all versions, in both directions. At the same address nothing has to be moved: the new version reads the old settings and results as they are.

## Going back

- The original folder and `Tekken Lab.html` were not changed. Open them as before.
- In this source, the tag `vue-baseline` is the Vue version: `git switch --detach vue-baseline`, then `npm ci`.
- On Netlify, publish an earlier deploy again under Deploys.
- Data survives going back. Both versions use the same storage names, and the database version did not change.
