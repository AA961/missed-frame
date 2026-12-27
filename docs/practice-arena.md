# The practice arena

Zaid and Sora, the views, the hands and the graphics settings, and how to change them. How to use them is in the README.

## One clock for everything

The simulation runs at 60 fixed frames a second and knows nothing about pictures. Your keys go through the recognition first. The fighter, the hands, the lanes and the replay then read the same result:

1. `app/engine` reads the keys and decides what was correct, early or late.
2. `app/engine/simulation` turns the same input into an action, a distance and a pose for each frame.
3. `app/engine/execution` and `app/engine/hands` turn it into buttons, fingers and joints.
4. `app/render` draws the pose between two frames. A late picture skips ahead. It never slows the clock.

The rhythm lane is drawn by `app/render/stepLane.ts`, the strip by `SequenceStrip.vue` and the keys by `LiveKeys.vue`. All three write inputs with `notationOf` in `app/engine/input/direction.ts`. The sounds are a few plain tones in `app/engine/audio/soundEngine.ts`. A sound that is missing there is silent on purpose.

Nothing in `app/render` is read by the engine. A fighter, colour, effect or quality setting cannot change a distance, a timing window or a score. `tests/unit/arena.test.ts` checks this.

In a replay the fighter, the ghost and both pairs of hands take their frame from one replay clock, so a pause or a single step moves all of them together.

## The fighters

- **Zaid and Sora** are drawn by `app/render/figure.ts`: thick round lines, a jacket, a sash and a headband, as in the first KBD trainer. The simulation gives the joints, so every camera, replay and ghost shows the same pose. From the side a fighter is the same picture on both sides, only turned round.
- **The classic fighter** is a 3D model, baked by `build/fighter/bake.mjs` and drawn by `app/render/fighter`. The 3D part is only loaded when it is on the stage. Without 3D it is a drawing too.
- **Skeleton.** All share one skeleton. A pose is 42 numbers: hips, chest, head, hands and feet. Knees and elbows are solved from them, so a hand or foot is exactly where the pose says.
- **Movement** is in `app/engine/simulation/poses.ts`: about thirty named poses, and `KEYFRAMES` with the frame each pose is reached. Most actions are one pose, held and left again. Attacks are fully stretched on their hit frame. An arm that does nothing stays in guard, fixed to the chest, so it never moves on its own.
- **Feet** are kept on the floor by `footPlant.ts`, which moves only the drawn ankles. In a dash they skim just over it.
- **The opponent** is moved by `stepOpponent` in `app/engine/session/practiceSession.ts`. It only walks: after a player who backs off, with a speed that rises and falls slowly, and back when the player comes closer than 1.25 m. Its legs go exactly as far as its body.

### Add a colour

Add an entry to `colors` of the fighter in `app/render/avatars.ts`. `look` has the colours of the drawing, each for the limbs in front and for those behind. The picker, its picture and the settings show it by themselves.

### Add a fighter

Add the id to `AVATAR_IDS` in `app/render/avatars.ts`. TypeScript then points at every place that needs an entry: name, colours and the default colour. `hasSpikes` chooses between the two kinds of hair.

### Add or change a movement

1. Add the pose to `NAMED` in `poses.ts`.
2. Add it to `KEYFRAMES` under its action, as `[frame, pose]`.
3. For an attack, add the hand or leg, its start, hit and end to `STRIKES` in `strikes.ts`. The colour, trail and name come from there.
4. Run `npm test`. It checks that attacks reach their pose on the hit frame and that standing feet stay down.

A new action also needs its name in `ActionName` and a rule in `fighterSim.ts` that starts it.

## The hands

`app/engine/hands` works out which finger presses which button from your keys and your finger plan. `app/render/lab` draws it. Colours in `meaning.ts` say what a finger does: direction, attack, next, wrong or done. "Which finger" in the View panel brings back one colour for each finger.

A browser sees buttons and not fingers. The hands show your finger plan, never a camera picture of you.

## Graphics

|                                          | Performance | Balanced  | Quality |
| ---------------------------------------- | ----------- | --------- | ------- |
| Drawn pixels for one page pixel, at most | 0.85        | 1.25      | 1.5     |
| Shadow of the 3D fighter                 | soft spot   | soft spot | real    |
| Reflection in the floor                  | no          | no        | yes     |
| Dust, sparks, stage detail               | no          | yes       | yes     |

**Auto** starts like Quality. When pictures keep coming late it leaves out one step after the other, in the order of `AUTO_STEPS` in `app/render/graphics.ts`, and brings them back when there is room. **Drawing only** needs no 3D. Every single choice under Settings, Graphics wins over the preset.

Reduced motion, from the system or from Settings, turns off camera shake, bouncing and weather. "No flashes" in the Fighter panel keeps the light of an electric steady and dim.

## Measure it on your computer

```
npm ci
npm run build
npm run bench:practice
```

A browser window opens and plays twelve scenes. Leave it in front, plug the laptop in and close other programs. The table shows for every scene pictures a second, the share of pictures within 18 ms, the slowest ones, draw calls, triangles and memory. The last column says if the goal is met: at least 95 of 100 pictures within 18 ms and fewer than 1 in 100 over 33 ms.

| Want                          | Add                                            |
| ----------------------------- | ---------------------------------------------- |
| A quick look                  | `-- --seconds 4 --long 10 --runs 1`            |
| All presets                   | `-- --quality performance,medium,high`         |
| Your installed Chrome or Edge | `-- --browser chrome` or `-- --browser msedge` |
| The numbers in a file         | `-- --out report.json`                         |

Without a terminal: Settings, Graphics, "Show speed on the screen" with "Everything" shows the same kind of numbers while you play. The time of the graphics card is only there when the browser gives it out, and many do not.

If the line about the graphics card names SwiftShader, the browser draws without the card. Turn on hardware acceleration in the browser settings first.
