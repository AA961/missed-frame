# Feature checklist

Checked on the built website, unless a line says otherwise. "Original test" is a browser or unit test that existed before the move and passes on the website and on the single file.

| Feature                                                                             | Status                                  | Proof                                                                           |
| ----------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------- |
| **Practice**                                                                        |                                         |                                                                                 |
| Technique, character, method, mode, side, timing, speed                             | Passed                                  | Original tests `practice`, `modes`, `library`                                   |
| Korean backdash, wavedash, electrics, all other techniques                          | Passed                                  | Original tests, `engineRuns.test.ts` against the old engine                     |
| Learn, Rhythm, Precision, Free, Follow, Shadow, Challenge, Reaction, Endurance      | Passed                                  | Original test `modes`                                                           |
| Stages: walls, wall to wall, infinite, reset                                        | Passed                                  | Original tests `practice`, `start`                                              |
| Coach, mistakes, timing panel, steps, statistics                                    | Passed                                  | Original tests                                                                  |
| Count-down                                                                          | Passed                                  | Original test `modes`                                                           |
| Metronome                                                                           | Partially verified                      | Same sound order as before. Not listened to                                     |
| Layouts: beginner, advanced, focus                                                  | Passed                                  | Original test `screen`                                                          |
| Full screen, menu hides while playing                                               | Passed                                  | Original test `screen`                                                          |
| **Replay**                                                                          |                                         |                                                                                 |
| Slow playback, steps by input and frame, next mistake, loop, split view, auto pause | Passed                                  | Original test `replay`                                                          |
| Save, favourite, export, import                                                     | Passed                                  | Original test `replay`                                                          |
| Recordings made with the original app                                               | Passed                                  | New test `legacy`                                                               |
| **Controller Lab**                                                                  |                                         |                                                                                 |
| Watch, Practise, Compare, Learn, Rhythm, Controllers, Set up                        | Passed                                  | Original tests `lab`, `labhands`, `labown`, `labpad`, `labkeep`                 |
| Every keyboard, pad, stick, leverless and mixbox picture                            | Passed                                  | Original tests                                                                  |
| Own controllers, wizard, layout designer, finger plan                               | Passed                                  | Original tests `labown`, `labpad`                                               |
| Camera: drag, reset, presets, lock                                                  | Passed                                  | Original test `lab`                                                             |
| Graphics levels, hands without WebGL, flat drawing                                  | Passed                                  | Original tests, new test `webgl`                                                |
| **Controllers**                                                                     |                                         |                                                                                 |
| Detection, switching by itself, unplugging, method for a d-pad                      | Passed with **simulated** controllers   | Original tests `controllers`, `thumb`                                           |
| A real PlayStation or Xbox controller                                               | Requires physical hardware verification | Not possible here                                                               |
| **Other pages**                                                                     |                                         |                                                                                 |
| Library, search, own drills                                                         | Passed                                  | Original test `library`                                                         |
| Challenges, sessions, own plans                                                     | Passed                                  | Original test `modes`, new test `legacy`                                        |
| Analytics                                                                           | Passed                                  | Original test `data`                                                            |
| Settings: keys, practice, stage, sound, look, data                                  | Passed                                  | Original tests `bindings`, `data`, `screen`                                     |
| Mechanics and limits                                                                | Passed                                  | Original test `data`, integration tests                                         |
| Shortcuts                                                                           | Passed                                  | Original tests, new test `routes`                                               |
| **Data**                                                                            |                                         |                                                                                 |
| Old settings, results, recordings, plans                                            | Passed                                  | New test `legacy`                                                               |
| Backup in both directions between website and single file                           | Passed                                  | New test `exchange`                                                             |
| Settings that cannot be read are kept aside                                         | Passed                                  | New test `legacy`                                                               |
| **Offline**                                                                         |                                         |                                                                                 |
| Every page without a network                                                        | Passed                                  | New test `offline`                                                              |
| An update waits during practice                                                     | Passed                                  | New test `update`                                                               |
| Single HTML file                                                                    | Passed                                  | Original tests                                                                  |
| **New**                                                                             |                                         |                                                                                 |
| Address for every page, reload, Back and Forward                                    | Passed                                  | New test `routes`                                                               |
| Links that set the trainer up, without saving over your choices                     | Passed                                  | New tests `links`, `navigation.test.ts`                                         |
| Start page, guides, characters, sitemap, robots, 404, 301                           | Passed                                  | Integration tests                                                               |
| 20 rounds through the pages without a second key listener, clock or timer           | Passed                                  | New test `listeners`                                                            |
| **Sizes**                                                                           |                                         |                                                                                 |
| 1366×768, 1440×900, 1920×1080, tablet, mobile                                       | Passed                                  | Original tests `desktop`, `tablet`, `labsizes`, and a comparison of screenshots |
