# Tekken Execution Lab

A keyboard trainer for Tekken 8 movement and execution: Korean backdash, wavedash, electrics, dash block, throw breaks and more. It runs on your computer, needs no account and sends nothing anywhere. Unofficial fan tool, not connected to Bandai Namco. It never sends keys to the game.

## Start it

**The quick way.** Double-click `Tekken Lab.html`, which sits next to this folder. Chrome or Edge works best. Nothing has to be installed.

**From the source.** Install [Node.js](https://nodejs.org) 22.22.3 or newer, open a terminal in this folder, then:

```
npm ci
npm run dev
```

Open the address it prints. The trainer is under Practice. Each way keeps its own settings and statistics, because browsers store them per address. Move them with Settings, Data, Export everything. [docs/deployment.md](docs/deployment.md) has the steps.

## First practice

1. Press the first key it asks for. Only the order of your keys counts at the start.
2. For the Korean backdash: tap A, hold A, then tap S and D in turn while A stays down.
3. When you make a mistake, press P. The slow replay shows your input next to the correct input.
4. When the order feels easy, press T to turn timing checks on, then raise the speed.

Default keys are W A S D to move and U I J K for 1 2 3 4. Change them under Settings, Keys, so they match your game.

| Key   | Does                            | Key                  | Does                       |
| ----- | ------------------------------- | -------------------- | -------------------------- |
| Space | Start, stop, or play the replay | P                    | Replay the last attempt    |
| R     | Start over                      | Arrow keys           | Previous or next input     |
| T     | Timing checks                   | Shift and arrow keys | One frame back or forward  |
| Tab   | Switch side                     | Home, End            | Start or end of the replay |
| M     | Metronome                       | G                    | Guides                     |
| F     | Full screen on or off           | Esc                  | Leave the replay           |

Move keys always win over shortcuts.

Practice opens full screen when it starts. Esc leaves full screen, and Settings, Practice has the switch to turn this off.

**What you see while practising.**

- The strip on the stage has every step in Tekken notation, with your keys under it: `f`, `N` (let go), `d`, `d/f+2`.
- The lane has two rows. "Press" shows what to press as it reaches the line, "You" shows what you pressed. A bar such as "keep A held" is a key that stays down.
- The band at the bottom has the keys this technique needs, and one line that says what to do next. A teal outline means press it, teal means keep it, orange means let go or wrong.

**Everything at the top.** The first row has start, character, technique, method, mode, side, timing and speed. The second has the ends of the stage, the hands, what the stage shows, the camera and the six panels. "Focus" in the list at the top right hides all of it. "Leave focus" or Esc brings it back.

The fighters, the look and the sounds come from the KBD trainer. Other colours are under Settings, the volume is there and in Options.

The first start is Korean backdash on the infinite stage, with the fighter large and your hands in a corner. The icon on the small picture, which is also at the top beside "Show", goes through three views: hands in a corner, then the fighter and the hands side by side, then the fighter in a corner, and back to the start. Everything you change is kept.

**Which hand, which leg.** 1 is the left punch, 2 the right punch, 3 the left kick and 4 the right kick, as in the game. The left side of the fighter is blue and the right side is red. While an attack is out, its hand or leg lights up, leaves a trail and carries the number and name. Settings, Stage turns the names off.

## Fighters, views and speed

- **Fighter** in the bar chooses Zaid, Sora or the classic 3D fighter, their colours, the partner and the effects. Zaid and Sora are the two drawn fighters of the KBD trainer. It is only a look: distance, timing and scoring stay the same.
- **The opponent** only walks. It follows you at an even pace when you back off, and steps back when you come closer. The training partner switch is under Options, Stage.
- **View** holds the training presets, from Learn to Expert, and the layout: the hands in a corner, the fighter in a corner, both side by side, one of them alone, or an analysis of every input. The corner and its size are there too. "My own settings" brings back what you had before a preset.
- **Camera** in the bar goes from the side view to close, feet, angle and free. In the free view, drag to turn it and use the wheel or two fingers to zoom.
- **Compare** in a replay shows a ghost of the correct movement, two fighters, two pairs of hands, or both. "Repeat the mistake" plays the frames around it again and again.
- **Settings, Graphics** has Auto, Performance, Balanced and Quality, and "Show speed on the screen". Try Performance first on an older laptop.

How it is built and how to add a fighter, colour or movement: [docs/practice-arena.md](docs/practice-arena.md).

## Hands and controllers beside the stage

"Hands" shows your fingers while you play. Choose "Fighter and hands" or "Hands" under Show to see the list of controllers beside them. "Controllers" on the picture opens it again after you closed it. It has two parts:

- **Detected** is what is really there: your keyboard and every controller that is plugged in. A browser only sees a controller after you press a button on it. It is then chosen by itself, and one click switches back.
- **Below it** are all other controllers. Choose one to see the hands on it. If it is not connected, the page says so and the hands follow your keyboard.

The hands are always the see-through 3D ones, also when the browser has its 3D graphics (WebGL) turned off. Then the processor works them out, which looks the same and takes a little more power. The flat drawing only appears if you pick it under Look in the Controller Lab. Drag the large picture to turn it, and double-click to turn it back. The small one in the corner always looks straight from the front.

A d-pad or lever cannot hold left and right together, so on those the Korean backdash changes to the method "Release back" by itself. Every text, the strip and the hands then show that method.

### Korean backdash on a PlayStation or Xbox pad

1. Tap ←, then press ← again and let the backdash slide.
2. Roll the thumb down to ↙ and back up to ←.
3. Let go for a moment.
4. Press ← again. That is the next backdash. Go on from step 2.

So back is not kept held, it is released once in every round. Keeping it held only works where left and right can be pressed together, which is a keyboard or a button box. Sources: [Wavu Wiki](https://wavu.wiki/t/Backdash_cancel), [Mishima Dojo](https://mishimaryu.com/en/guide/backdash/), [Junkfood Arcades](https://junkfoodarcades.com/pages/move-lab/korean-backdash-standard).

## Controller Lab

The Controller Lab shows which finger presses which button, on the controller you use. The buttons follow your own keys, and every movement of the hands is worked out from them, so a changed key changes the hands too.

| Page        | What it is for                                                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Watch       | Slow-motion demonstration down to 0.01×. Step by frame or by input, stop before the punch, drag to turn the camera                     |
| Practise    | Your hands follow every press, next to the correct hands. Hide the correct hands when you know the movement                            |
| Compare     | Your recorded attempt next to the correct one. "Show correction" stops at the mistake, shows the right movement and lets you repeat it |
| Learn       | Ten steps from "what is it for" to practice without help                                                                               |
| Rhythm      | Finger drills and one lane for each finger                                                                                             |
| Controllers | The same technique on several controllers at once                                                                                      |
| Set up      | Finger plan, buttons, your real controller and the controller designer                                                                 |

**Keyboard, pads, sticks, leverless and mixbox** are all there to look at. To play on a real one, plug it in and press any button. PlayStation and Xbox pads work at once. Other controllers go through Set up, My real controller, once.

**What it cannot know.** A browser sees buttons, not fingers. The hands show your finger plan, which you can change under Set up, Fingers. That is why recorded hands carry the line "Hand motion reconstructed from your recorded inputs."

On a slow computer, choose the simpler drawing under Look. Judging is the same in every setting, because the time comes from the key press and not from the picture.

## Start page

The start page shows what the trainer does before anyone starts it. Everything on it is real: the hands are live 3D, the keys are the ones you have set, and the examples and your own try are judged by the same recognition as in Practice.

- **Zaid and Sora** are the drawn fighters of the trainer and only a look. Choosing one never changes the technique, the side or what counts as correct.
- **Your turn** reads the keyboard only after a click. Esc or a change of window stops it. The try is not saved anywhere and disappears with the page.
- **Pause and picture quality** are the two buttons under the fighters. Pause stops all movement on the page. The quality of the hands is Auto, Quality or Performance, and "30 pictures a second" saves power. Inputs are read at 60 frames a second in every setting.

The fighters are part of the page itself and need neither 3D nor JavaScript. How it is built, the exact quality settings and the measurements are in [docs/landing-page.md](docs/landing-page.md).

## Addresses

| Address                                                                              | Page                                         |
| ------------------------------------------------------------------------------------ | -------------------------------------------- |
| `/`                                                                                  | Start page                                   |
| `/practice`, `/controller-lab`, `/challenges`, `/replays`, `/analytics`, `/settings` | The trainer                                  |
| `/techniques`, `/techniques/korean-backdash`                                         | The library, and a guide for every technique |
| `/characters`, `/characters/kazuya`                                                  | What each character can practise             |
| `/mechanics`                                                                         | Mechanics, sources and limits                |

A link can set the trainer up: `/practice?technique=ewgf&character=kazuya&side=p2&method=full&mode=rhythm&speed=50&timing=on&device=leverless`. What a link chooses counts for that visit only. Your saved choices stay as they are until you change something yourself. Own drills never appear in an address or on a public page.

## Commands

| Command                             | Result                                                                                                                                                         |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                       | Development server                                                                                                                                             |
| `npm run build`, `npm run preview`  | The website in `.output`, and a look at it                                                                                                                     |
| `npm run build:single`              | One HTML file in `dist-single` that opens with a double click                                                                                                  |
| `npm run typecheck`, `npm run lint` | TypeScript and code style                                                                                                                                      |
| `npm test`                          | Unit tests for the engine, bindings, library and storage                                                                                                       |
| `npm run test:integration`          | The built server and its pages. Needs `npm run build`                                                                                                          |
| `npm run test:browser`              | Real key presses in a browser, on the website and the single file. Needs both builds, and `npx playwright install chromium` once                               |
| `npm run bench:landing`             | How smoothly the start page runs on this computer, with its real graphics card. Needs `npm run build`. The options are at the top of `tests/browser/bench.mjs` |
| `npm run bench:practice`            | The same for practice, the replay and the Controller Lab, in twelve scenes. The options are in [docs/practice-arena.md](docs/practice-arena.md)                |
| `npm run motion:dev`                | The launch film with a timeline, frame by frame. See [docs/motion.md](docs/motion.md)                                                                          |
| `npm run motion:export`             | Draws the film and packs the videos into `motion-out`. Needs ffmpeg                                                                                            |
| `npm run analyze`                   | What is in the browser files                                                                                                                                   |

`test:browser:nuxt` and `test:browser:single` run one half. Single parts can be named: `node tests/browser/run.mjs --nuxt practice replay`.

Publishing, Netlify, moving data and going back: [docs/deployment.md](docs/deployment.md).

## Where things are

One set of code builds both the website and the single HTML file. Shared code imports what it uses by name and never from Nuxt, except in `app/pages`, `app/layouts`, `app/app.vue`, `app/error.vue` and `app/composables/usePublicPage.ts`.

- `app/engine` knows nothing about Vue: key input, recognition, session, replay, movement, sound, coaching, statistics and storage.
- `app/engine/timing/constants.ts` holds every timing value with its source.
- `app/techniques` holds the techniques, modes, challenges and practice sessions. A technique is one line of text, such as `f@3(1-8) n@2(1-8) d@2(1-6) df+2`. `guide.ts` writes the public guides from the same data.
- `app/controllers` holds every controller: its shape, buttons, grips and layouts.
- `app/engine/execution` turns a technique into inputs on one controller. `app/engine/hands` turns those into fingers and joints. The demonstration, replay, coaching and rhythm lanes all read the same result.
- `app/render/lab` draws hands and controllers with Three.js. Without WebGL, `softRenderer.ts` draws the same scene in plain JavaScript. The hand model is MIT licensed, see `app/assets/hands/LICENSE.md`.
- `app/render/figure.ts` draws Zaid and Sora with a few thick lines, in practice and on the start page. `app/render/fighter` draws the classic 3D fighter, `app/engine/simulation` holds their skeleton, poses and attacks. The body is baked from public domain data, see `app/assets/fighter/LICENSE.md`. Without 3D it becomes a drawing too.
- `app/landing` and `app/components/landing` are the start page: its two examples, the try, the playhead, the one animation loop and the picture quality.
- `app/pages` are the addresses. `app/views` are the trainer screens they show, shared with the single file. `app/components/public` belongs to the public pages.
- `app/components/shell/TrainingRuntime.vue` is mounted once beside the pages. It owns the keys, the controllers, the clock and the sound, so changing pages never starts a second one.
- `server/routes` answers robots.txt and the sitemap. `modules/offline.ts` writes the service worker.
- `build/standalone` is the single file: its own router in memory, no server and no start page.
- `app/motion`, `app/components/motion` and `build/motion` are the launch film. It uses the trainer's engine and never changes it. No page of the app loads it. See `docs/motion.md`.
- `docs/mechanics.md` explains the mechanics, sources and limits. `docs/migration-report.md` tells how the move to Nuxt went.
- `legacy` holds the first trainer, unchanged.
