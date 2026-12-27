# Migration inventory

What the Vue + Vite version had, written down before the move, and where each part lives now. "Same" means the file moved without a change in behaviour.

## Pages and navigation

The old app had no router. One value, `trainer.page`, picked one of eight views, and `App.vue` showed it.

| View                 | Old file                     | Now                                                         |
| -------------------- | ---------------------------- | ----------------------------------------------------------- |
| Practice             | `src/pages/PracticePage.vue` | `app/views/PracticePage.vue`, shown by `app/pages/practice` |
| Controller Lab       | `LabPage.vue`                | `app/pages/controller-lab`                                  |
| Techniques           | `TechniquesPage.vue`         | `app/pages/techniques`                                      |
| Challenges           | `TrainPage.vue`              | `app/pages/challenges`                                      |
| Replays              | `ReplaysPage.vue`            | `app/pages/replays`                                         |
| Analytics            | `ProgressPage.vue`           | `app/pages/analytics`                                       |
| Settings             | `SettingsPage.vue`           | `app/pages/settings`                                        |
| Mechanics and limits | `MechanicsPage.vue`          | `app/pages/mechanics`                                       |

`trainer.page` still exists. It now reads and writes the address, so all old code that changes the page works as before.

## State

| State                                                                          | Kind                                     | Now                                                                           |
| ------------------------------------------------------------------------------ | ---------------------------------------- | ----------------------------------------------------------------------------- |
| `settings`, `training`                                                         | Pinia stores                             | Same names. `settings` can also borrow a choice from a link without saving it |
| `labSettings`                                                                  | Types and defaults of the Controller Lab | Same                                                                          |
| `useTrainer`, `useLab`, `useControllers`                                       | One shared instance, made on first use   | Still one per browser tab, but they refuse to start on the server             |
| `useConfirm`, `useFullscreen`, `useFrame`, `useBorrowedSettings`, `useLabKeys` | Shared values in a module                | Same                                                                          |

## What needs a browser

| Part                                  | Uses                                                                       | Where                                          |
| ------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------- |
| Keys                                  | `keydown`, `keyup`, `blur`, `pointerdown`, `pointerup`, `visibilitychange` | `useKeyboard`                                  |
| Key test, key change, layout designer | `keydown`, `keyup` while open                                              | `KeyTester`, `BindingEditor`, `LayoutDesigner` |
| Controllers                           | `gamepadconnected`, `gamepaddisconnected`, one timer every 4 ms            | `useControllers`                               |
| Clock                                 | One `requestAnimationFrame` loop for everything                            | was `App.vue`, now `TrainingRuntime.vue`       |
| 3D                                    | One shared WebGL canvas, lost and restored context                         | `render/shared3d.ts`                           |
| Sound                                 | Web Audio                                                                  | `engine/audio/soundEngine.ts`                  |
| Full screen                           | Fullscreen API                                                             | `useFullscreen`                                |
| Saving on exit                        | `pagehide`                                                                 | both stores                                    |

## Storage

| Name                                       | Kind                 | Holds                                                                              | Changed     |
| ------------------------------------------ | -------------------- | ---------------------------------------------------------------------------------- | ----------- |
| `tekken-execution-lab/settings`            | localStorage         | Settings, key layouts, own drills, controllers, plans. Version 2                   | No          |
| `tekken-execution-lab`                     | IndexedDB, version 1 | Attempts, recordings, practice time                                                | No          |
| `execution-lab-<version>`                  | Cache storage        | The offline copy                                                                   | Same prefix |
| `tekken-execution-lab/settings/unreadable` | localStorage         | New: a copy of settings that could not be read, so they are never just overwritten | New         |

Files: a backup of everything, single replays, key layouts and drills, all JSON. The formats did not change.

## Assets and build

- `fighter.bin` (baked body) and `hand.bin` (rigged hand) are built into the scripts, so they also work in the single file.
- Own Vite plugin `build/pwa.ts` wrote the service worker. `modules/offline.ts` does that for Nuxt.
- `vite build --mode single` made the single file. `build/standalone` does now.
- `build/fighter` and `build/hand` bake the models. Same.
- `legacy` holds the first trainer. Same.

## Shortcuts

Space, R, T, Tab, M, F, G, P, Esc, arrow keys, Shift with arrow keys, Home and End. All are the same. New: keys are ignored on public pages, where nobody plays.

## Existing optimisations that had to survive

One clock for all drawing, one WebGL context for all 3D views, the Controller Lab and the fighter loaded on demand, automatic lowering of the graphics quality, time taken from the key event and not from the picture.

## State before the move

| Check                   | Result                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------ |
| Unit tests              | 755 of 755                                                                                             |
| Type check, both builds | Pass                                                                                                   |
| Browser tests           | 355 passed. 2 failed in the part `labown` while three groups ran at once, and passed when it ran alone |
