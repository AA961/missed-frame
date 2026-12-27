# Start page: how it is built, measured and tested

24 December 2026. Nothing was published.

**Later the same day** the page got the look of the KBD trainer and became shorter: the technique explorer, the slow-motion comparison and the closing drawing were taken out, the fighter stands still until something is asked of it, and the caps carry Tekken notation. On 25 December the two 3D fighters gave way to the drawn fighters of the KBD trainer. The measurements and test counts below are from before both changes and were not repeated.

## 1. What is on the page

| Part                                      | What it does                                                                                             | Where the content comes from                                |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Header and first picture                  | Zaid and Sora face each other in the dojo. The chosen one shows the technique. Pause and picture quality | `HeroSection.vue`, `HeroBackdrop.vue`                       |
| Technique strip                           | Changes the fighter's preview, the inputs, the side and the link to Practice together                    | The technique library                                       |
| Frame analysis                            | An electric with the punch two frames late, frame by frame                                               | `fixtures.ts`, judged by the recogniser                     |
| Your turn                                 | One try with your own keys, after a click                                                                | `AttemptSession`, the trainer's own session without storage |
| Controller Lab                            | The hands of the Controller Lab on keyboard, pad, stick and leverless                                    | The same solver, layouts and finger plan as in the lab      |
| Training plan, questions, closing picture | Text and links. The closing picture is the drawn dojo, so no second scene runs                           | Text of the page                                            |

**The sample attempt.** Down-forward begins on frame 12 in both rows. The target has a new right punch on frame 12, the sample on frame 14. The recogniser gives +2 frames, 33.3 ms. A unit test runs both recordings through it and compares every number on the page.

**What stays apart.** Zaid and Sora are a look. They are kept in a storage entry of their own (`tekken-execution-lab/start-page`, together with picture quality and pause) and never reach the technique, the side or the recognition profile. The page reads your saved keys and side but never writes to them. The try is held in memory only.

## 2. Timing

- Key presses carry the time of the key event. The session puts them on the same 60 Hz frames as Practice. How often the screen refreshes, or a stall, moves nothing.
- `tests/unit/landing.test.ts` plays the same presses at simulated 30, 60, 90, 120 and 144 Hz and with irregular stalls. Moves, mistakes, offsets, releases and replays are identical.
- Playback speed and dragging only move the playhead. A step is exactly one frame at every speed and quality.
- When the tab is hidden or the window loses focus, the try ends, held keys are dropped and the pictures stop. On return they go on from where they were and do not catch up.

## 3. Zaid and Sora

The two fighters of the KBD trainer, drawn by `app/render/figure.ts`. `figureShapes.ts` turns the same drawing into SVG paths, so the page arrives with both of them and needs no 3D, no canvas and no picture file for it.

`buildDemo` in `app/landing/demo.ts` lets the trainer's own simulation do the technique and works out where the opponent walks and where the camera looks. The hall behind them repeats itself, so a chain can go on for as long as it is played. `tests/unit/landing.test.ts` checks that every technique of the strip repeats without a jump.

## 4. Picture quality

Quality, Performance and Auto set how the hands of the Controller Lab section are drawn: high, low, or medium with a simpler step when pictures keep coming late.

- **Auto** counts pictures later than 22.5 ms. About 2 seconds of them lower it by one step. After 9 seconds without, and with less than 7 ms of drawing work, it goes one step up again. A step that does not hold is tried later and later, up to 72 seconds.
- **30 pictures a second** is a separate switch and is never set by itself. Inputs are still read and judged at 60 frames a second.

## 5. How drawing is scheduled

- One animation loop for the page (`pageLoop.ts`). Of the live pictures only one moves at a time: the one used last, or the one that is seen best. The others are drawn once when they change. Hidden tab, nothing in view or nothing moving means no loop.
- The page arrives with text, buttons and both fighters. The 3D engine is only needed for the hands and is fetched when they come near.
- Leaving the page stops the loop, the observers and the downloads under way, and gives the one WebGL context back. Without WebGL the hands are worked out without the graphics card and look the same.

## 6. Measurements

**These numbers say nothing about a real graphics card.** This machine has none: Linux, 4 cores of a 2.1 GHz Xeon, Chrome 159 without a window, drawing in software (SwiftShader). Whether the page holds 60 pictures a second on your computer is not verified. Section 7 has the command that measures it.

### Opening the page

|                                 | Old start page    | New start page                 |
| ------------------------------- | ----------------- | ------------------------------ |
| Page text (gzip)                | 4 KB              | 20 KB                          |
| First scripts (gzip)            | 124 KB            | 182 KB                         |
| All scripts once 3D runs (gzip) | 124 KB            | 336 KB                         |
| Drawings                        | none              | 152 KB                         |
| Model of one fighter (gzip)     | none              | 289 KB                         |
| First paint, cold / warm        | 100 / 52 to 64 ms | 160 to 184 / 140 to 164 ms     |
| Layout shift                    | 0.05              | 0.02                           |
| 3D is live, cold / warm         | none              | 0.76 to 1.0 s / 0.73 to 0.93 s |

Text and buttons work before any 3D arrives. The first scripts are larger because the page brings the technique library, the recognition and the replay. The other pages load what they loaded before: `/techniques` 97 to 98 KB and `/practice` 219 to 222 KB (gzip).

The single HTML file grew from 2,513.9 to 2,515.4 KB. It has no start page.

### Smoothness, automatic quality, 1440 x 900, three warm runs

Each cell has the lowest and highest of the three runs. The long scenes lasted 30 seconds.

| Scene                   | Pictures a second | Median ms | p95 ms   | p99 ms   | Over 20 ms | Over 33.3 ms | Script ms | Draw calls | Triangles        |
| ----------------------- | ----------------- | --------- | -------- | -------- | ---------- | ------------ | --------- | ---------- | ---------------- |
| Big picture             | 29 to 35          | 33.3      | 33 to 50 | 50       | 71 to 91 % | 14 to 28 %   | 27 to 31  | 2          | 17,150           |
| Changing techniques     | 53 to 57          | 16.7      | 33       | 33       | 5 to 13 %  | 2 to 4 %     | 16        | 2          | 5,200            |
| Two replays             | 51 to 58          | 16.7      | 17 to 33 | 33       | 4 to 19 %  | 1 to 5 %     | 14 to 17  | 4          | 10,400           |
| Dragging the line       | 42 to 46          | 16.7      | 33       | 50       | 30 to 39 % | 3 to 4 %     | 15 to 17  | 4 to 8     | 10,400 to 20,800 |
| Hands on the controller | 21 to 23          | 50        | 50 to 67 | 50 to 67 | 100 %      | 67 to 83 %   | 42 to 44  | 39         | 21,504           |

- The target of the brief (95 % within 18 ms, under 1 % over 33.3 ms) was **missed in every scene here**. The time goes into filling pixels on the processor, which is a graphics card's work. "Script ms" contains it.
- Coming back to the page while the hands are in view had one stop of 1.8 to 2.1 seconds. That is the software drawing building the light and the shaders of the hands. The Controller Lab does the same work. On a graphics card it should be far shorter, but that is not measured.
- Quality and Performance ran once with 10-second scenes. Big picture: 21 a second in Quality and 30 in Performance. Two replays: 32 and 52.
- The time of the card itself is empty, because software drawing does not give it out.
- The numbers count pictures the page drew, not pictures the screen really showed.

### Memory

After 16 visits with a forced clean-up in between, the page left the same 358 elements and 28 listeners behind as after the first visit. The memory in use went from 7.1 to 9.2 MB and flattened. There is one WebGL context while the page is open and none after leaving.

## 7. Measure it on your computer

```
npm ci
npm run build
npm run bench:landing -- --out bench.json
```

It opens Chrome or Edge in a window and takes about 7 minutes: one cold opening, then three warm runs with the scenes above. Leave the window in front, plug a laptop in and close games. The first line names the graphics card. If it says SwiftShader or "software", the browser is not using the card.

`-- --quality auto,quality,performance` measures all three settings, `-- --scale 2` a sharper screen, `-- --seconds 10 --runs 1` is a quick look.

## 8. Tests

| Test                                                         | Result                                        |
| ------------------------------------------------------------ | --------------------------------------------- |
| Type check, code style                                       | Passed                                        |
| Unit and page tests                                          | 823 passed. 787 were there before, 36 are new |
| Website and single file builds                               | Passed                                        |
| Browser tests of the trainer on the website                  | 358 checks passed                             |
| Browser tests of the single file                             | 355 checks passed                             |
| Browser tests of addresses, storage, offline use and updates | 116 checks passed                             |
| Browser tests of the start page, new                         | 126 checks passed                             |

`tests/browser/landing.mjs` covers the text without JavaScript, the strip, both sides, your own keys, Escape and loss of focus, a phone, the frame analysis, the hands, reduced motion, leaving the page, missing WebGL, a lost context, a failed download, and overlaps at 320, 390, 412, 768, 1024, 1440 and 1920 pixels.

**Changed old tests.** Three steps in `tests/browser/nuxt.mjs` used the text of the old start page or expected no 3D on it. They now start from a character page or a link in the footer, and check that the start page has exactly one WebGL context and a page without 3D none.

**Known before this work.** Some old checks fail now and then on this machine, also with the untouched project: the replay list, keys after a restart, and a choice in the lab after a reload. All passed in the last run.

## 9. Still open

- Speed on a real graphics card, on a screen with 120 or 144 Hz, and on a real phone.
- Windows. Built and tested on Linux only.
- Real controllers. The start page's try reads the keyboard only. Practice reads controllers as before.
- The canonical address and the sitemap need the site's address at build time, as before (see `deployment.md`).
- The logo of the header is drawn from your picture. There is no original vector file.
