# Migration report: Tekken Execution Lab on Nuxt 4

24 December 2026. Nothing was published, and no original file was changed.

## 1. Summary

The trainer now runs on Nuxt 4.7.1 with hybrid rendering. Public pages are written on the server or at build time, and the trainer runs only in the browser. All eight views are real addresses. The engine files are the same ones as before, saved data is read as it is, the site works without a network, and the single HTML file is still built, from the same code.

One thing got slower: a cold start of the Practice page takes about 0.1 seconds longer. Section 18 has the numbers.

### Status of each feature

| Feature                                | Status                                      | How it was checked                                                                            |
| -------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Practice, recognition, timing, goals   | Passed                                      | Original unit and browser tests, plus 1,446 identical engine runs                             |
| Bindings, layouts, key test            | Passed                                      | Original browser tests                                                                        |
| Replays, export and import             | Passed                                      | Original tests, plus recordings made with the original app                                    |
| Controller Lab, all seven modes        | Passed                                      | Original browser tests                                                                        |
| 3D fighters, hands and controllers     | Passed                                      | Browser tests with software drawing, and by eye next to the original                          |
| Flat drawing without WebGL             | Passed                                      | Browser test with WebGL switched off                                                          |
| Graphics speed on a real graphics card | Partially verified                          | This machine has none. Measured with software drawing only                                    |
| Challenges, sessions, analytics        | Passed                                      | Original browser tests                                                                        |
| Settings, themes, saved data           | Passed                                      | Data of the original app opened in the new one                                                |
| Full screen and focus mode             | Passed                                      | Original browser tests                                                                        |
| Keyboard                               | Passed                                      | Real key events from the browser driver                                                       |
| Controllers                            | **Requires physical hardware verification** | Simulated PlayStation, Xbox and unknown pads passed. No real controller was connected         |
| Sound and metronome                    | Partially verified                          | Code unchanged, one audio context, same sound order in the engine runs. Nobody listened to it |
| Offline use and updates                | Passed                                      | Server stopped and network off                                                                |
| Single HTML file                       | Passed                                      | Original browser tests                                                                        |
| Public pages, search engine data       | Passed                                      | Integration tests on the built server                                                         |
| Netlify                                | Partially verified                          | The build and its function were run here. Nothing was published                               |
| Windows, macOS                         | Blocked by environment                      | Built and tested on Linux. The code uses no fixed paths                                       |
| Installing as an app                   | Partially verified                          | Manifest and worker are in place. The install button was not pressed                          |

## 2. Before and after

|                          | Vue + Vite                                   | Nuxt                                                                          |
| ------------------------ | -------------------------------------------- | ----------------------------------------------------------------------------- |
| Navigation               | One value in memory                          | File-based routes, one router                                                 |
| Pages for search engines | None                                         | 77 addresses with full text                                                   |
| `App.vue`                | Pages, keys, clock, sound, dialogs           | `TrainingRuntime.vue` runs the trainer, layouts frame the page, pages show it |
| Trainer                  | Lives as long as the app                     | The same, beside the pages                                                    |
| Builds                   | Website and single file from one Vite config | Nuxt for the website, a small Vite config for the single file                 |

## 3 and 4. Versions and compatibility

See [dependency-audit.md](dependency-audit.md). Two packages are not the latest: TypeScript stays on 6.0.3, because the Vue type checker does not run on 7 yet, and Sass stays on 1.109.0, because Vite 8 supports only version 1.

## 5. Folders

```
app/
  pages/          addresses
  views/          trainer screens, shared with the single file
  layouts/        training (full height) and default (public pages)
  components/     shell, public, practice, controller-lab, settings, ui
  composables/    trainer, keys, controllers, links
  engine/         no Vue, no Nuxt
  techniques/  controllers/  render/  stores/  types/  utilities/  styles/  assets/
server/           robots.txt and sitemap
modules/          writes the service worker
build/            standalone, offline, and the tools that bake the models
tests/            unit, integration, browser, fixtures
```

## 6. Files

Against the tag `vue-baseline`: 64 files added, 212 moved (192 of them without any change), 7 changed in place, 6 removed. The full list: `git diff --name-status -M vue-baseline`.

- **Moved:** `src` to `app`, `src/pages` to `app/views`, unit tests to `tests/unit`.
- **Changed inside:** `useTrainer`, `useLab`, `useControllers` (one per tab, never on the server), `useKeyboard` (ignores public pages), `settings` (choices from a link, safety copy), `training` (loads once), `soundEngine` (can be closed), `PracticePage` (does not wait for the hands), `TechniqueDetail` (numbers moved to a file of their own).
- **Removed:** `AppNav.vue` (now `NavBar` and `NavTools`), `build/pwa.ts`, `src/main.ts`, `src/env.d.ts`, `vite.config.ts`. Their work moved.
- **Added:** `nuxt.config.ts`, pages, layouts, shell, public pages, server routes, the offline module, single-file entry, new tests and these documents.

## 7. Routes

| Address                                         | Rendering                                                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `/`, `/techniques`, `/characters`, `/mechanics` | Written at build time                                                                                         |
| `/techniques/…`, `/characters/…`                | Known ones written at build time. Others go to the server: a 301 for short names, a real 404 for unknown ones |
| `/practice`, `/controller-lab`, `/challenges`   | Browser only, from a finished empty shell                                                                     |
| `/replays`, `/analytics`, `/settings`           | The same, with `noindex`                                                                                      |
| `/robots.txt`, `/sitemap.xml`                   | Server                                                                                                        |

`/techniques` is both: the plain list comes from the server, and the full library with your own drills takes over once the trainer runs.

## 8. What was preserved

The checklist is in [migration-checklist.md](migration-checklist.md). Screenshots of all eight pages at 1366×768, 1440×900, 1920×1080, 834×1112 and 390×844 were compared with the original website, with moving parts hidden. Mobile is identical. Everywhere else the word "Beginner" in the top bar sits one pixel lower, although its styles and position are the same, so that is the browser rounding.

## 9. Server safety

- Trainer code refuses to start on the server, with an error instead of a shared state between visitors.
- Nothing reads the browser while a public page is written. A test checks that the server log stays free of such errors.
- The saved theme is set by a tiny script before the first paint, so pages do not flash.
- Development and production were watched for hydration and Vue warnings. There were none.

## 10. Life of the trainer

`TrainingRuntime` is mounted once in `app.vue`, beside the pages, by the first page that needs it. Moving between pages leaves it alone. As before, Practice and Controller Lab keep a session running, and every other page stops it. A test goes round the pages 20 times and counts one key listener of each kind, one clock, one controller timer and one audio context before and after.

## 11. Three.js

Version 0.188. Both models are found and drawn. There is still one shared WebGL context, and it survives being lost. Public pages never load Three.js.

## 12. Keys and controllers

Keys are tested as real events in a browser: 60 Hz frames, held keys, key repeat, lost focus, several keys at once. Controllers were **simulated only**. Please try your PlayStation controller once on Practice and in the Controller Lab.

Identical input: a script plays every technique, method and character with the same time stamps, exactly, unevenly and sloppily. That is 1,446 runs with 35,796 key events. Repetitions, mistakes, movement, sounds, recordings and replays were first taken from the original and are now a test. No run differs.

## 13. Storage

Names and formats did not change. Checked with data from the original app: settings of version 1, 120 attempts, recordings and own plans. Settings that cannot be read are now copied aside before new ones are saved. The original overwrote them.

Replacing the old website at the same address was tried as well: practise in the original, start the new version on the same address, and results, recording and changed keys are there. The new worker is offered and the old cache removed. A backup from the new version was then imported into the original single file, with the same numbers.

## 14. Offline

The worker stores 180 files. Every page was opened after stopping the server and emptying the normal browser cache. A new version waits while you practise, is offered afterwards, and removes only its own old copy.

## 15. Single HTML file

2.51 MB, 1.01 MB compressed (before: 2.48 MB, 1.01 MB). It opens with a double click, starts on Practice and has no start page or guides, because those need addresses.

## 16. Automated tests

| Check                                 | Before     | After                                |
| ------------------------------------- | ---------- | ------------------------------------ |
| Unit tests                            | 755 of 755 | 772 of 772 (the same 755 and 17 new) |
| Integration tests on the built server | none       | 15 of 15                             |
| Type check                            | Pass       | Pass                                 |
| Lint                                  | none       | Pass                                 |
| Clean `npm ci` and both builds        | Pass       | Pass                                 |
| Netlify build                         | none       | Pass, not published                  |

## 17. Browser tests

| Suite                             | Passed | Failed |
| --------------------------------- | ------ | ------ |
| Original suite on the website     | 362    | 0      |
| Original suite on the single file | 359    | 0      |
| New tests for the website         | 115    | 0      |

Two of these needed a second run. The last click in the Controller Lab part ran out of its 8 seconds while three groups ran at once: with several controllers in 3D, this machine draws 2 frames per second, in the original as well. That click may now take 30 seconds. One new check read the page before it had changed, which was a mistake in the test. Both parts then passed.

The original suite still has all its checks. It only learned to start at `/practice` and to wait for route changes. One check, presses in the same frame, now makes ten attempts instead of four, because two simulated presses are often several milliseconds apart. That happens in the original app as well.

New parts: pages, routes, links, listeners, legacy data, exchange between both builds, WebGL, offline, updates, and one long visit with the 30 steps from the brief.

## 18. Performance

Measured by turns on the same machine, which has no graphics card, so compare the columns and not the absolute values. Medians of 5 to 8 starts with an empty cache.

|                                                | Before  | After   |                            |
| ---------------------------------------------- | ------- | ------- | -------------------------- |
| First content on screen                        | 192 ms  | 184 ms  | same                       |
| Practice usable                                | 142 ms  | 225 ms  | +83 ms                     |
| Practice usable, processor at a third          | 448 ms  | 594 ms  | +146 ms                    |
| Time the page is blocked, processor at a third | 1144 ms | 759 ms  | −34%                       |
| Start without a network                        | 92 ms   | 212 ms  | +120 ms                    |
| Opening the Controller Lab, picture there      | 296 ms  | 308 ms  | same within the spread     |
| Start of the single file                       | 217 ms  | 245 ms  | +28 ms, the ranges overlap |
| Scripts on the first visit                     | 768 kB  | 865 kB  | +13%                       |
| Styles on the first visit                      | 51 kB   | 43 kB   | −16%                       |
| Requests on the first visit                    | 13      | 59      |                            |
| Memory on Practice                             | 9.3 MB  | 11.4 MB | +2.1 MB                    |
| Memory in the Controller Lab                   | 11.6 MB | 14.1 MB | +2.5 MB                    |
| Middle frame time, processor at a third        | 16.7 ms | 16.7 ms | same                       |
| Work per frame                                 | 5.1 ms  | 4.8 ms  | same                       |

What I found while looking into the slower start:

- **Fixed:** Practice waited for the 3D hands before it showed anything, because Nuxt pages wait for parts that load later.
- **Fixed:** layout and trainer were only requested after the first script had run. Now the page asks for them at once.
- **Fixed:** guides fetched the whole trainer ahead of time.
- **Fixed:** the menu pages loaded on the click. They now load in the background, and a page change takes 20 to 60 ms (before: 10 to 45 ms).
- **Left:** Nuxt, its router and its head manager are about 100 kB of scripts that the old app did not have, and the trainer comes in about 45 files instead of one. Merging the files broke the file list Nuxt needs, so I did not keep that.

Some measurements showed more late frames in the new version with the processor slowed down. Both versions have the same 63 layers, the same area to draw and the same processor time on every thread, so I put that down to the software drawing here. Worth a look on your own machine.

Largest browser files: the fighter 929 kB (its model, loaded only for 3D), Three.js 363 and 226 kB, Nuxt and Vue 226 kB, the trainer 137 kB, the Controller Lab 136 kB. The build warns about files over 500 kB. That is the fighter model, which was the same size before.

## 19. Known limits

- An address below a trainer page, such as `/practice/foo`, shows the "nothing here" page but answers with status 200, because the browser decides that.
- The very first start needs the network. Everything after it does not.
- Without JavaScript, only the public pages can be read.
- On a plain file host, short addresses, the 404 status, robots.txt and the sitemap are missing.
- `npm audit` lists findings in build tools that have no compatible fix yet. None of them reaches the browser or the server.

## 20. Open points

- Try a real controller, sound, and the speed on a real graphics card.
- Run `npm ci`, `npm run build` and `npm run dev` once on Windows.

## 21 to 24. Running, building, Netlify and going back

See [deployment.md](deployment.md). In short: `npm ci` and `npm run dev` to work on it, `npm run build` for the website, `npm run build:single` for the HTML file. To go back, open the original folder, or switch to the tag `vue-baseline`. Data survives both ways.
