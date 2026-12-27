# The launch film

A film of 120 seconds at 60 frames a second, drawn by code: 7,200 frames in fourteen scenes. 43 of the seconds are the Korean backdash and the fingers that do it, because those are the parts an input history does not explain. Nothing is filmed or edited by hand. Frame 4,812 looks the same today, tomorrow, forwards, backwards and after a jump.

## Commands

```bash
npm ci
npm run motion:dev          # the player, at the address it prints
npm run motion:build        # the player as one HTML file in dist-motion
npm run motion:export       # every film and loop into motion-out
npm run motion:validate     # length, frames, rate, size, sound, black pictures
npm run test:motion         # uses the player like a person does
npm run motion:subtitles    # .srt, .vtt and the script for a voice recording
```

The export needs `ffmpeg` with `libx264` and `libvpx-vp9`, and Chrome or `npx playwright install chromium`.

| Task                              | Command                                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| Names of all films                | `node build/motion/export.mjs --list`                                                      |
| Only the master                   | `node build/motion/export.mjs --only master`                                               |
| 2560 × 1440                       | `node build/motion/export.mjs --only master --scale 1.3333333`                             |
| 3840 × 2160                       | `node build/motion/export.mjs --only master --scale 2`                                     |
| Another format                    | `node build/motion/export.mjs --only trailer-30s --format tall` (`wide`, `tall`, `square`) |
| With your graphics card           | add `--gpu`                                                                                |
| With a voice recording            | `node build/motion/export.mjs --only master --voice voice.wav`                             |
| New sound, same pictures          | add `--sound-only`                                                                         |
| Look at single frames             | `node build/motion/stills.mjs master wide 0,1800,5160 stills`                              |
| New pictures of the Practice page | `npm run build:single && node build/motion/screens.mjs`                                    |

Frames are kept in `motion-out/frames`, so a stopped export goes on where it was. After a change to a scene, delete that folder or add `--fresh`.

## The player

Space plays, the arrow keys go one frame back or on, Home restarts, M is the sound and F is fullscreen. Click a scene to jump to it. Sound starts off and only plays at normal speed, with one volume each for music, interface and inputs. "Export quality" shows every single frame, however long that takes.

## How time works

| Clock               | Where                                                       |
| ------------------- | ----------------------------------------------------------- |
| Output frame        | the number the player and the export ask for                |
| Scene frame         | `locate()` in `app/motion/data/storyboard.ts`               |
| Demonstration frame | `TimeMap` in `app/motion/engine/time.ts`, one for each shot |
| Simulation frame    | the trainer's own 60 fixed frames a second                  |
| Time of a press     | milliseconds, given to the recogniser with each input       |

Slow motion, pauses, rewinds and frame steps only change the `TimeMap`. The inputs keep their timing. The speed label is worked out from the map. Input sounds come from the same map, so they are always on the frame where the key goes down.

## Where the pictures come from

- `data/fixtures.ts` holds the sample attempts as text, such as `+f@8 -f@9 +d@10 +f+2@12`. `perform()` runs each through the trainer: its input feed, its fighter simulation, its recogniser and its hand planner. `tests/unit/motion` checks that the app calls the late punch 2 frames late, the good one electric and only the fastest one perfect.
- `layers/hands.ts` draws the devices, grips and joints of the Controller Lab.
- `layers/fighters.ts` draws Zaid and Sora with the app's own `drawFigure`, and `layers/backdrop.ts` draws the app's dojo. A change to either shows up in the film the next time it is drawn.
- `data/colours.ts` holds the colours of the website, and the letters are Saira and Saira Condensed, as on the website.
- `kit/practice.ts` is the picture with fighter, hands, keys and advice. `kit/press.ts` draws the keys, the words of the coach and the counters.
- `engine/sound.ts` makes the music and every tone. There are no sound files.
- The Practice page in scene 2 is a real picture of the app, taken by `screens.mjs`.

Nothing reads or writes the practice history of a player. Sample attempts and sample numbers say so on the picture.

## Add a scene

1. Copy a short one, such as `app/motion/scenes/s14Finale.ts`. A scene is an `id`, a `title`, a `length` in frames, a `draw(frame, stage)` and its `cues()`.
2. Draw only from `frame`. No clock, no `Math.random`. Use `seeded()` for chance. Then every jump works by itself.
3. Sizes are design pixels: 1920 × 1080, 1080 × 1920 or 1080 × 1080. Look at `stage.format` and place things for each one. `practiceAreas(stage)` gives the usual places for fighter, hands, keys and advice.
4. Add it to `app/motion/scenes/index.ts`. The test for 7,200 frames tells you when the master no longer has 120 seconds.
5. Shorter films and loops are lists of clips in `app/motion/data/storyboard.ts`.

## Put a loop on a page

```vue
<MotionLoop
  webm="/film/korean-backdash.webm"
  mp4="/film/korean-backdash.mp4"
  poster="/film/korean-backdash-poster.webp"
  label="Korean backdash, step by step"
/>
```

`app/components/motion/MotionLoop.vue` has no sound, loads the file only when it comes near, stops when it is out of sight, and shows the poster with a play button to people who asked for less motion. The loops are not on the start page yet.

## Measured

On a rented computer with 4 processor cores and **no graphics card**, so the hands, the only 3D picture in the film, were worked out in software:

| What                                              | Result                                |
| ------------------------------------------------- | ------------------------------------- |
| Drawing for the export, 1080p, 4 browsers at once | 12,600 frames in 885 s, 14.2 a second |
| Scenes without hands, 4 browsers at once          | 75 to 100 frames a second             |
| Player, Balanced, scenes without hands            | about 60 pictures a second            |
| Player, Balanced, scenes with hands               | 4 to 7 pictures a second              |
| Same frame after jumping about                    | identical in all three preview sizes  |
| Sound of the master                               | −19.2 LUFS, highest peak −2.9 dB      |

60 pictures a second in the **player** was not reached in the scenes with hands, because there was no graphics card. The player shows the number it reaches on your computer. The **files** hold 60 frames for every second; `motion:validate` counts them.

## Limits

- There is no spoken version. The script, its times and the subtitles are ready, and `--voice` mixes in a recording.
- The browser player depends on the graphics card. Without one it skips pictures instead of slowing down. The video files are not affected.
- Hands are instruction drawings, not recordings. The controllers are simulated.
- A browser update can change single pixels at the edges of letters. On one browser version the frames are the same every time.
