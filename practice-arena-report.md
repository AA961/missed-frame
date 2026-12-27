# Zaid and Sora in the practice arena

**Result.** Zaid and Sora now stand in the real practice arena, with your engine, keys, drills, replays and progress unchanged. The picture needs about a third of the triangles it needed before. 60 FPS on your laptop is not confirmed: I only have a computer without a graphics card, so please run the test at the end.

## What is new

- **Zaid, Sora and the classic fighter** as your fighter, partner or reference, each cast fighter in three colours.
- **A default stage** made for practice: calm background, clear floor lines, distance marks.
- **Smoother movement.** All actions flow into each other, standing feet stay on the floor, and Zaid and Sora carry themselves differently.
- **Electrics** in the fighter's own colours, with gold for a perfect one. "No flashes" keeps the light dim.
- **Eight cameras**, among them footwork, upper body and a free one.
- **Five layouts** for fighter and hands, and training presets from Learn to Expert.
- **See-through hands** coloured by what each finger does: direction, attack, next, wrong or done.
- **Replay comparison** as ghost, two fighters, two pairs of hands, or everything. "Repeat the mistake" plays the frames around it again.
- **Graphics settings** with Auto, Performance, Balanced, Quality and a flat drawing, plus a speed display.

## How it works

**Fighters.** They are full 3D models on the trainer's own skeleton. The body comes from public domain data. Faces, hair and clothes are modelled for this project, and nothing comes from a game. Each has three versions, so a small fighter costs less.

**Animation.** Each action is a set of poses with the frame each one is reached. The engine decides the action and the frame, and the picture follows. Attacks are fully stretched on their hit frame. A new attack or dash takes over within 3 to 6 frames, without delaying your input.

**Hands.** They follow your key settings and finger plan. A browser sees buttons, not fingers, so a replay shows which finger should have pressed, not a recording of your hand.

**Together.** Fighter, hands, lanes and replay read one 60-frame clock. A late picture skips ahead and never slows the clock.

## Actions with their own animation

- **Standing and moving:** stand, walk forward and back, crouch, low guard, rise, forward dash, run, backdash, backdash cancel, crouch dash, dash cancel, sidestep, sidewalk, hop.
- **Attacks:** 1, 2, 3, 4 standing and low, 1+2, 3+4, wind god fist, electric, both rising uppercuts, hellsweep.
- **Defence:** block, hit, throw reach, throw break, low parry, and the partner's mid and low swing.

Some share poses. The two uppercuts of the wind god fist and the electric are the same shape at a different speed, and the partner's low swing uses the low right kick.

## Speed, before and after

Measured without a graphics card on a 4-core server at 1440×900 with the Quality setting, one short run of 3 seconds for each scene. The amount to draw is the same on any computer. **The FPS here say nothing about a laptop with a graphics card.** They only show the direction.

| Scene                               | Triangles before | after   | Draw calls before | after | FPS before | after |
| ----------------------------------- | ---------------- | ------- | ----------------- | ----- | ---------- | ----- |
| Fighter standing                    | 232,496          | 73,094  | 7                 | 9     | 4.2        | 9.2   |
| Korean backdash                     | 232,496          | 73,094  | 7                 | 9     | 5.6        | 11.1  |
| Wavedash                            | 232,496          | 78,293  | 7                 | 10    | 5.3        | 10.9  |
| Electrics with effects              | 232,496          | 73,094  | 7                 | 9     | 6.3        | 12.5  |
| Fighter and two hands               | 486,602          | 323,214 | 54                | 59    | 2.1        | 3.0   |
| Fighter and hands on leverless      | 479,548          | 316,944 | 63                | 72    | 2.4        | 3.1   |
| Replay, two fighters                | 309,996          | 51,994  | 10                | 12    | 5.3        | 12.2  |
| Replay, two fighters and four hands | not there        | 560,206 | not there         | 110   | not there  | 1.8   |
| Fast scrubbing                      | 387,494          | 51,994  | 12                | 12    | 4.9        | 11.7  |
| Changing fighter and controller     | 487,162          | 344,796 | 59                | 67    | 2.5        | 3.4   |
| Long practice                       | 486,602          | 323,214 | 54                | 59    | 2.5        | 2.9   |
| Practice, Lab and Replays in turn   | 486,602          | 323,289 | 54                | 127   | 2.2        | 2.2   |

**With the Performance setting** the fighter costs 10,401 triangles and 4 draw calls, and reached 30 to 37 FPS even without a graphics card. Fighter and hands cost 35,391 triangles and 37 calls, and reached about 10.

**Your goal of 95 pictures in 100 within 18 ms was not met by any scene on this server,** before or after. That was expected without a graphics card.

**Memory.** Script memory was 17 to 37 MB, about as before (19 to 40 MB). In one minute of constant playing it grew by 2.1 MB. That is too short to rule out a slow leak. There was never more than one 3D context.

**Models.** Zaid has 16,821, 11,499 or 5,199 triangles, and Sora 12,258, 11,499 or 5,198. The files are 437 and 339 KB.

## Graphics settings

|                                          | Performance | Balanced  | Quality |
| ---------------------------------------- | ----------- | --------- | ------- |
| Drawn pixels for one page pixel, at most | 0.85        | 1.25      | 1.5     |
| Shadow                                   | soft spot   | soft spot | real    |
| Outline, moving hair and cloth           | no          | yes       | yes     |
| Reflecting floor                         | no          | no        | yes     |

Auto starts like Quality and leaves out extras when pictures come late.

## Tests

| Check                                        | Result                 |
| -------------------------------------------- | ---------------------- |
| Types, code style, both builds               | no errors              |
| Unit tests                                   | 843 passed             |
| Server tests                                 | 15 passed              |
| Browser, single file                         | 297 checks, all passed |
| Browser, served version, start page included | 542 checks, all passed |

Three browser tests needed a small change because they were impatient on a slow computer: they looked before a page or an attack had finished. One more now expects the new version number of the settings. After the last change, softer dust under the dashes, I repeated types, style, unit and server tests, and the browser tests for the arena, the fighters and electrics.

## What is not as good as it could be

- Faces are simple and do not change expression.
- The first frames of the dash before a hellsweep still let the feet slide a little.
- Two pairs of hands with two fighters is the heaviest view. On an older laptop use Performance for it.
- If forward and down-forward touch with less than one frame of neutral between them, the trainer can still call the electric perfect while the fighter shows a plain uppercut. That was so before, and I left the judging alone.
- The time of the graphics card is only shown when the browser gives it out.
- No real pad, stick or leverless was connected here. The tests use simulated ones.

## What stayed the same

Key reading, recognition, timing windows, distances, techniques, drills, challenges and scoring are the same files as before. Your saved settings move over by themselves, and old recordings open. Two defaults changed: the fighter is now Zaid with Sora as partner, and hands that still had the old standard look become see-through. Both can be changed back in the Fighter and View panels.

## Test the speed on your laptop

In the source folder:

```
npm ci
npm run build
npm run bench:practice -- --out report.json
```

It takes about 15 minutes. For a quick look, add `--seconds 4 --long 10 --runs 1`. Keep the window in front and the laptop plugged in. Without a terminal, open the app, then Settings, Graphics, "Show speed on the screen", "Everything".

Adding a fighter, a colour or a movement is explained in `docs/practice-arena.md` in the source.
