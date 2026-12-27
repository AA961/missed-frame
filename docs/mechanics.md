# Mechanics used by the trainer

None of this is official Bandai Namco data. The app shows the same list under Settings, "Mechanics and limits". The values live in `src/engine/timing/constants.ts`.

How sure we are:

- **verified**: written in a frame data wiki and checked for this app.
- **community**: measured or agreed on by players. No official number exists.
- **target**: a practice target chosen for this app.
- **approximate**: chosen so the simulation looks and feels right.

## Values

| What                                            | Value                                          | How sure    | Source                                                                      |
| ----------------------------------------------- | ---------------------------------------------- | ----------- | --------------------------------------------------------------------------- |
| Game speed                                      | 60 frames per second, 16.67 ms each            | verified    | [Mishima Dojo: Frames and judging](https://mishimaryu.com/en/guide/frames/) |
| Electric                                        | Down-forward and the punch on the same frame   | verified    | [Wavu Wiki: Kazuya movelist](https://wavu.wiki/t/Kazuya_movelist)           |
| Fastest electric, full motion                   | i14: 11 frame attack after 3 motion frames     | verified    | [Wavu Wiki: Kazuya movelist](https://wavu.wiki/t/Kazuya_movelist)           |
| Fastest electric, Kazuya and Devil Jin shortcut | i13: 11 frame attack after 2 motion frames     | verified    | [Wavu Wiki: Kazuya movelist](https://wavu.wiki/t/Kazuya_movelist)           |
| Crouch dash                                     | Recovers in full crouch at frame 20            | verified    | [Wavu Wiki: Kazuya movelist](https://wavu.wiki/t/Kazuya_movelist)           |
| Wind God Fist window                            | Punch 1 to 19 frames after down-forward        | community   | [Tekken History: PEWGF trainer](https://tekkenhistory.com/en/pewgf)         |
| Backdash cancel                                 | Frame 11 to 13, best at 12 to 13               | community   | [Mishima Dojo: Backdash](https://mishimaryu.com/en/guide/backdash/)         |
| Full backdash                                   | 0.638 m average of five Mishima-style fighters | community   | [Mishima Dojo: Backdash](https://mishimaryu.com/en/guide/backdash/)         |
| Backdash without a cancel                       | 26 frames, still being checked by the source   | community   | [Mishima Dojo: Backdash](https://mishimaryu.com/en/guide/backdash/)         |
| Throw break window                              | About 20 frames                                | community   | [tekken8.pages.dev: throw breaks](https://tekken8.pages.dev/)               |
| Double tap window                               | 20 frames                                      | target      | Training value chosen for this app                                          |
| Length of each tap in a drill                   | Shown on every technique page                  | target      | Training value chosen for this app                                          |
| Dash, run, sidestep and crouch dash distance    | Chosen to look right                           | approximate | Training value chosen for this app                                          |

## How each result is decided

- **Korean backdash.** Back, neutral, back, then down-back, back, neutral, repeated. With back held on a keyboard, that is: tap S, let go, tap D, let go. S and D must not overlap. An overlap of up to 35 ms is forgiven, and the allowance is a slider.
- **Wavedash.** Forward, neutral, down, down-forward, then a forward cancel. Forward goes down while down is still held, which is the opposite of the Korean backdash.
- **Wind God Fist.** Correct motion, with the punch 1 to 19 frames after down-forward.
- **Electric.** The punch and down-forward start in the same 60 Hz frame. One frame late is a Wind God Fist. One frame early is no crouch dash attack.
- **Perfect Electric.** An electric with the shortest motion the character has. A slower motion is never called perfect.
- **Order only.** With timing checks off, the trainer judges the order of keys. It says "correct" and still shows the measured frames, but gives no timing awards. An electric stays an electric only when the punch really lands on the same frame.

## Limits

- This is a trainer, not the game. Movement, distance and the training partner are simulated.
- A browser sees a key a few milliseconds after you press it.
- The game starts its own frames at its own moment, so a press on the edge between two frames can land differently there.
- Below full speed, one trainer frame lasts longer than a game frame. Slowed results are stored apart from full speed.
- Moves in the crouch dash group are checked by input only. Hits, block stun and combos are not simulated.
- Snap tap and similar keyboard features change what left and right do together and can break the hold-back Korean backdash.

## Hands and controllers

- **Hands are worked out, not recorded.** A technique says which inputs are down in which frame. The controller says which button that is, the finger plan says which finger, and the joints are solved so that the fingertip meets the button in that frame.
- **One finger, one place.** A finger that has to be on two buttons at once is reported as a conflict in the finger plan.
- **Left and right together.** A d-pad, a stick and most fight pads cannot hold both. There, the Korean backdash uses the method "Release back": down-back, back, neutral, back. Mishima Dojo notes that lifting straight from down-back breaks the flow, so timing checks count that as a mistake.
- **A controller that is not connected is only a picture.** The hands on it follow the keys you really press, and the page says that it is not connected.
- **The fighter is original.** Its moves are drawn to show the hand or leg of each button. They are not copies of the game's animations, and their frames are not the game's frame data.
- **Real fingers are unknown.** A keyboard or controller only reports buttons. Finger names in the coaching come from the finger plan.
- **Controllers are read many times a second.** A browser gives no events for controller buttons, so the trainer asks for their state every few milliseconds. The browser itself refreshes that state a little more slowly, so a controller press can be a few milliseconds less exact than a key press.

## Waiting for a second source

- **Perfect Electric after a counter hit d/f+2 (Kazuya).** One community guide gives an exact 45 frame delay. We found no second source, so there is no scoring.
- **f, d, df+2 for Reina, Devil Jin, Jin and Heihachi.** Sources disagree on who can skip neutral. It is enabled for Kazuya only.
- **f, n, df+2 for Jin.** Wavu Wiki lists that shortcut for his 1, not his 2.
- **Hellsweep follow-ups.** Each fighter has a different string and delay window. The drill covers the first hit.
- **Backdash distance for each character.** The public tables are not included in the pages we could read.
