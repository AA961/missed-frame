import { describe, expect, it } from 'vitest'
import { BIT, type InputMask } from '@/types/input'
import type { PadProfile } from '@/types/lab'
import { defaultLab } from '@/types/lab'
import { defaultProfiles } from '@/engine/input/bindings'
import { FRAME_MS } from '@/engine/timing/constants'
import { PracticeSession, type SessionConfig } from '@/engine/session/practiceSession'
import type { Recording } from '@/engine/replay/recording'
import { buildReplay } from '@/engine/replay/replay'
import { STARTERS, cleanLayout, exportLayout, makeCustom, parseLayout } from '@/controllers/custom'
import { deviceById } from '@/controllers/registry'
import { buildSetup, padCodes, withPadCodes, type LabSetup } from '@/controllers/setup'
import { layoutProblems, mirrorParts, moveParts, reachOutline, snapShift, spreadParts, turnParts } from '@/controllers/layoutTools'
import { buildAttempt } from '@/engine/execution/attempt'
import { DrillCheck, buildCorrection } from '@/engine/execution/correction'
import { buildReference } from '@/engine/execution/execution'
import { LabPlayer, finalFrame } from '@/engine/execution/player'
import { placementSteps } from '@/engine/execution/placement'
import { neededParts, wrongParts } from '@/engine/execution/tags'
import { explainWithFingers } from '@/engine/coaching/fingerCoach'
import { applyFix, findConflicts } from '@/engine/hands/fingerConflicts'
import { HandPlan } from '@/engine/hands/motionPlan'
import { GamepadReader, findSignal, guessProfile, hatStep, type PadState } from '@/engine/input/gamepadReader'
import { InputRouter } from '@/engine/input/inputRouter'
import { hasAllDirections, moveSignals, standardSignals } from '@/engine/input/padSignals'
import { RhythmTracker } from '@/engine/analytics/rhythm'
import { defaultSettings, parseSettings } from '@/stores/settings'
import { techniqueById } from '@/techniques/library'

const bindings = defaultProfiles()[0].bindings
const setupOf = (id: string, more: Partial<Parameters<typeof buildSetup>[0]> = {}): LabSetup => buildSetup({ device: deviceById(id), bindings, side: 'p1', socd: 'neutral', ...more })
const keyboard = setupOf('keyboard-tkl')

/** Plays keys such as "KeyA+ 4 KeyA- 3" and returns what was recorded. */
const record = (techniqueId: string, text: string, changes: Partial<SessionConfig> = {}): Recording => {
  const technique = techniqueById(techniqueId)!
  const recordings: Recording[] = []
  const session = new PracticeSession({
    technique, routeId: technique.routes[0].id, character: 'kazuya', side: 'p1', bindings, socd: 'neutral', mode: 'rhythm', isTimed: false, speed: 1, tolerance: 2, overlapMs: 0, cancelWindow: [11, 13],
    stage: { mode: 'endless', metres: 12 }, hasOpponent: true, metronome: { isOn: false, source: 'technique', bpm: 120, accentEvery: 4, hasStereoCues: false, hasSound: true }, hasCountdown: false,
    scenario: { windupFrames: 24, minWaitFrames: 40, maxWaitFrames: 41 }, reactionPool: [], random: () => 0, ...changes,
  }, { onChange: () => undefined, onRep: () => undefined, onRecording: (item) => recordings.push(item), onSound: () => undefined, onWall: () => undefined }, 0)
  let now = 0
  session.start(0)
  for (const token of text.trim().split(/\s+/)) {
    if (/^\d+$/.test(token)) {
      for (let frame = 0; frame < Number(token); frame++) session.update((now += FRAME_MS))
    } else if (token.endsWith('+')) session.keyDown(token.slice(0, -1), now)
    else session.keyUp(token.slice(0, -1), now)
  }
  session.stop(now)
  return recordings.at(-1)!
}
const OPEN = 'KeyA+ 4 KeyA- 3 KeyA+ 11 '
const LOOP = 'KeyS+ 2 KeyS- 2 KeyD+ 2 KeyD- 11 '
const OVERLAP = 'KeyS+ 3 KeyD+ 2 KeyS- 1 KeyD- 8 KeyA- 5'

describe('a recorded attempt as hands', () => {
  const recording = record('kbd', OPEN + LOOP + OVERLAP)
  const before = JSON.stringify(recording)
  const attempt = buildAttempt(buildReplay(recording), keyboard)

  it('has every key press of the recording, at its own time', () => {
    const downs = recording.events.filter((event) => event.isDown)
    expect(attempt.mine.presses.length).toBe(downs.length)
    const starts = [...attempt.mine.presses].sort((a, b) => a.start - b.start).map((press) => press.start)
    downs.forEach((event, index) => expect(starts[index]).toBeCloseTo((event.t + recording.gridOffsetMs) / FRAME_MS, 3))
  })

  it('names the finger, the button and the right order in the correction', () => {
    const correction = buildCorrection(attempt, 0, keyboard)!
    expect(correction.mistake.code).toBe('overlap')
    const wrong = wrongParts(correction.mistake, keyboard)
    expect(wrong.tags.map((tag) => tag.control)).toContain('KeyS')
    expect(wrong.parts.find((part) => part.control === 'KeyS')?.finger).toBe('left-middle')
    const needed = neededParts(correction.needed, keyboard, correction.target)
    expect(needed.tags.map((tag) => `${tag.text} ${tag.control}`)).toContain('Lift KeyS')
    const words = explainWithFingers(correction.mistake, keyboard)
    expect(`${words.what} ${words.fix}`).toMatch(/middle finger/)
    expect(`${words.what} ${words.fix}`).toMatch(/\bS\b/)
  })

  it('never changes the recording', () => expect(JSON.stringify(recording)).toBe(before))

  it('is right when the correction is repeated in order, and starts over on a slip', () => {
    const correction = buildCorrection(attempt, 0, keyboard)!
    const states = correction.drill.map((item) => item.mask)
    const check = new DrillCheck(states)
    states.forEach((mask) => check.update(mask))
    expect(check.isDone).toBe(true)
    const slip = new DrillCheck([BIT.back, BIT.back | BIT.down, BIT.back] as InputMask[])
    slip.update(BIT.back)
    slip.update(BIT.back | BIT.fwd)
    expect(slip.slips).toBe(1)
    expect(slip.position).toBe(0)
  })
})

describe('the player of the demonstration', () => {
  const technique = techniqueById('ewgf')!
  const execution = buildReference({ ...keyboard, route: technique.routes[0], reps: 1 })
  it('stops on the frame before the punch and goes on from there', () => {
    const player = new LabPlayer(execution)
    player.isPlaying = true
    player.rate = 0.05
    player.freezeAt = finalFrame(execution)
    for (let index = 0; index < 4000 && player.isPlaying; index++) player.advance(16)
    expect(player.isPlaying).toBe(false)
    const punch = execution.presses.find((press) => press.inputs.includes('2'))!.start
    expect(player.t).toBeLessThan(punch)
    expect(punch - player.t).toBeLessThanOrEqual(1)
    player.stepFrame(1)
    expect(player.t).toBeGreaterThanOrEqual(punch)
  })
})

describe('controllers', () => {
  const idle = (changes: Partial<PadState> = {}): PadState => ({ index: 0, id: 'Pad (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', mapping: 'standard', connected: true, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), ...changes })
  const withButton = (index: number, value = 1, base = idle()): PadState => ({ ...base, buttons: base.buttons.map((item, place) => (place === index ? { pressed: value > 0.5, value } : item)) })
  const reader = (profile: PadProfile) => {
    const log: string[] = []
    return { log, reader: new GamepadReader(profile, { onChange: (code, isDown) => log.push(`${code}${isDown ? '+' : '-'}`) }) }
  }

  it('knows a PlayStation pad by its number and keeps the name short', () => {
    expect(guessProfile(idle()).deviceId).toBe('ps-dual')
    expect(guessProfile({ id: '045e-02ea-Xbox Controller', mapping: 'standard' }).deviceId).toBe('xb-standard')
    expect(guessProfile({ id: 'USB Gamepad (Vendor: 0079 Product: 0011)', mapping: '' })).toMatchObject({ deviceId: 'generic-usb', name: 'USB Gamepad', signals: {} })
    expect(guessProfile({ id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', mapping: 'standard' }).name).toBe('Xbox 360 Controller')
    expect(guessProfile({ id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', mapping: 'standard' }).name).toBe('DualSense Wireless Controller')
  })

  it('sends each press once and lets go of everything when it is unplugged', () => {
    const { log, reader: pad } = reader(guessProfile(idle()))
    pad.read(idle(), 0)
    pad.read(withButton(2), 10)
    pad.read(withButton(2), 20)
    pad.read(withButton(13, 1, withButton(2)), 30)
    expect(log).toEqual(['pad/west+', 'pad/down+'])
    pad.releaseAll(40)
    expect(log.slice(2).sort()).toEqual(['pad/down-', 'pad/west-'])
    expect(pad.held.size).toBe(0)
  })

  it('ignores a button that was already down when the pad appeared, until its next press', () => {
    const { log, reader: pad } = reader(guessProfile(idle()))
    pad.read(withButton(2), 0)
    pad.read(withButton(2), 10)
    expect(log).toEqual([])
    pad.read(idle(), 20)
    pad.read(withButton(2), 30)
    expect(log).toEqual(['pad/west+'])
  })

  it('does not flicker at the threshold of the stick, and stays quiet inside the dead zone', () => {
    const { log, reader: pad } = reader(guessProfile(idle()))
    pad.read(idle(), 0)
    for (const [index, x] of [0.15, 0.49, 0.51, 0.48, 0.45, 0.51, 0.3].entries()) pad.read(idle({ axes: [x, 0, 0, 0] }), index + 1)
    expect(log).toEqual(['pad/right+', 'pad/right-'])
  })

  it('reads a d-pad that comes as one axis with eight steps', () => {
    expect([-1, -3 / 7, 1 / 7, 5 / 7, 3.28].map(hatStep)).toEqual([0, 2, 4, 6, null])
    const rest = idle({ mapping: '', axes: [0, 3.28] })
    const profile: PadProfile = { ...guessProfile(rest), hasStick: false, signals: {} }
    for (const [name, value] of [['up', -1], ['right', -3 / 7], ['down', 1 / 7], ['left', 5 / 7]] as const) profile.signals[name] = findSignal(rest, { ...rest, axes: [0, value] })!
    const { reader: pad } = reader(profile)
    pad.read(rest, 0)
    pad.read({ ...rest, axes: [0, -1 / 7] }, 10)
    expect([...pad.held].sort()).toEqual(['pad/down', 'pad/right'])
  })

  it('reaches the recognition exactly like keys, with the buttons the player chose', () => {
    const pad = setupOf('ps-dual', { actions: { '2': 'r1' } })
    const router = new InputRouter(withPadCodes(bindings, padCodes(pad)), 'p1')
    expect(router.keyDown('pad/r1', 0).map((event) => event.input)).toEqual(['2'])
    expect(router.keyDown('pad/right', 0).map((event) => event.input)).toEqual(['fwd'])
    expect(router.keyDown('KeyA', 0).map((event) => event.input)).toEqual(['back'])
  })

  it('keeps the signals when another picture is chosen', () => {
    const [ps, box] = [setupOf('ps-dual'), setupOf('leverless-standard')]
    const signals = standardSignals(ps)
    const profile = guessProfile(idle())
    expect(hasAllDirections({ ...profile, signals }, ps)).toBe(true)
    const moved = moveSignals(signals, ps, box)
    expect(moved.b1).toEqual(signals.west)
    expect(hasAllDirections({ ...profile, signals: moved }, box)).toBe(true)
    expect(hasAllDirections({ ...profile, signals: { left: signals.left } }, ps)).toBe(false)
  })
})

describe('finger plans', () => {
  const route = techniqueById('ewgf')!.routes[0]
  it('are free of conflicts as they come', () => {
    for (const id of ['keyboard-tkl', 'ps-dual', 'xb-standard', 'stick-viewlix', 'leverless-standard', 'mixbox-wasd']) expect(findConflicts(setupOf(id), route).filter((item) => item.isBlocking), id).toEqual([])
  })
  it('are refused when one finger would have to press two buttons at once, with a fix that works', () => {
    const bad = setupOf('keyboard-tkl', { fingers: { KeyD: 'left-middle' } })
    const [conflict] = findConflicts(bad, route)
    expect(conflict).toMatchObject({ kind: 'together', isBlocking: true })
    const fixed = { ...bad, fingers: applyFix(bad.fingers, conflict) }
    expect(findConflicts(fixed, route).filter((item) => item.isBlocking)).toEqual([])
  })
  it('are taught one finger at a time, then together', () => {
    const steps = placementSteps(keyboard)
    expect(steps[0].title).toBe('Left ring finger on A')
    expect(steps.at(-1)!.mask).toBe(BIT.down | BIT.fwd | BIT['2'])
    expect(placementSteps(setupOf('ps-dual'))[0].title).toMatch(/thumb/)
  })
})

describe('own controllers', () => {
  const layout = { id: 'custom-a', name: 'Mine', parts: STARTERS[0].make() }
  it('survive a trip through a file', () => {
    const back = parseLayout(exportLayout(layout))
    expect(back.parts.map(({ id, x, z, action }) => [id, x, z, action])).toEqual(layout.parts.map(({ id, x, z, action }) => [id, x, z, action]))
  })
  it('refuse files that are something else, and tidy up broken parts', () => {
    expect(() => parseLayout('{"format":"other"}')).toThrow(/not a controller layout/)
    expect(() => parseLayout('null')).toThrow()
    const odd = cleanLayout({ parts: [{ id: 'a', x: 900, z: 'no', size: -3, color: 'red', type: 'bomb' }, { id: 'a' }, null] }, 'custom-b')!
    expect(odd.parts).toHaveLength(2)
    expect(odd.parts[0]).toMatchObject({ x: 25, z: 0, size: 1, color: '', type: 'button' })
    expect(new Set(odd.parts.map((part) => part.id)).size).toBe(2)
  })
  it('start without warnings, and warn about parts that overlap or share a finger', () => {
    const problems = (parts: typeof layout.parts) => {
      const item = { ...layout, parts }
      return layoutProblems(item, buildSetup({ device: makeCustom(item), bindings, side: 'p1', socd: 'neutral' }))
    }
    for (const starter of STARTERS) expect(problems(starter.make()).filter((item) => item.isBlocking), starter.id).toEqual([])
    const [first, second, ...rest] = layout.parts
    expect(problems([first, { ...second, x: first.x + 0.4, z: first.z }, ...rest]).some((item) => item.id.startsWith('over/'))).toBe(true)
    expect(problems([{ ...first, finger: 'left-index' }, second, ...rest]).some((item) => item.id.startsWith('finger/'))).toBe(true)
    expect(problems([second, ...rest]).some((item) => item.id.startsWith('missing/'))).toBe(true)
  })
  it('snap in line, turn, spread and mirror without losing a part', () => {
    const [first, second] = layout.parts
    expect(snapShift([first], [second], [second.x - first.x + 0.3, 0], { hasGrid: false, hasGuides: true }).shift[0]).toBeCloseTo(second.x - first.x)
    const ids = new Set(layout.parts.slice(0, 3).map((part) => part.id))
    const turned = turnParts(turnParts(layout.parts, ids, 40), ids, -40)
    turned.forEach((part, index) => expect(Math.abs(part.x - layout.parts[index].x) + Math.abs(part.z - layout.parts[index].z)).toBeLessThan(0.6))
    expect(spreadParts(layout.parts, ids, 1.2)).toHaveLength(layout.parts.length)
    expect(moveParts(layout.parts, ids, [100, 0]).every((part) => part.x <= 25)).toBe(true)
    const mirrored = mirrorParts(layout.parts)
    const at = (parts: typeof mirrored, action: string) => parts.find((part) => part.action === action)!.x
    expect(at(mirrored, 'left')).toBeLessThan(at(mirrored, 'right'))
    expect(at(mirrored, '1')).toBeLessThan(at(mirrored, 'left'))
  })
  it('show where a finger reaches, and its own button is inside', () => {
    const technique = techniqueById('fingerSync')!
    const execution = buildReference({ ...keyboard, route: technique.routes[0], reps: 1 })
    const plan = new HandPlan({ device: keyboard.device, execution, controls: keyboard.controls, fingers: keyboard.fingers, grip: keyboard.grip })
    const key = keyboard.device.controls.find((item) => item.id === 'KeyA')!
    const outline = reachOutline(plan.poseAt(0).hands.left!, 'left-ring', key.at[1] + 0.6)
    const xs = outline.map(([x]) => x)
    expect(Math.min(...xs)).toBeLessThan(key.at[0])
    expect(Math.max(...xs)).toBeGreaterThan(key.at[0])
  })
})

describe('rhythm counts', () => {
  it('tell clean rounds from overlaps and early releases, and measure steadiness', () => {
    const recording = record('kbd', OPEN + LOOP.repeat(6) + OVERLAP)
    const tracker = new RhythmTracker()
    for (const mark of recording.marks) tracker.add(mark.result)
    const { clean, overlaps, longest, steadiness } = tracker.counts
    expect(clean).toBeGreaterThanOrEqual(5)
    expect(longest).toBe(clean)
    expect(overlaps).toBe(1)
    expect(steadiness).toBeGreaterThan(0.9)
  })
})

describe('settings of the lab', () => {
  it('are filled in for older files', () => {
    const { lab, ...older } = defaultSettings()
    expect(parseSettings(JSON.stringify(older)).lab).toEqual(lab)
  })
  it('never hold a value that cannot be drawn', () => {
    const lab = { ...defaultLab(), mode: 'party', deviceId: 'custom-gone', rate: 900, camera: 'moon', fingers: { 'keyboard-tkl': { KeyA: 'left-toe', KeyS: 'left-index' } }, pads: [{ id: 'x', signals: { left: { type: 'laser', index: 1 } } }, 5], layouts: [{ id: 'custom-x', parts: [] }], hand: { ...defaultLab().hand, style: 'lizard', opacity: 'no' } }
    const clean = parseSettings(JSON.stringify({ ...defaultSettings(), lab })).lab
    expect(clean).toMatchObject({ mode: 'watch', deviceId: 'keyboard-tkl', rate: 1, camera: 'auto', layouts: [], fingers: { 'keyboard-tkl': { KeyS: 'left-index' } } })
    expect(clean.hand).toMatchObject({ style: 'tan', opacity: 1 })
    expect(clean.pads).toEqual([{ id: 'x', name: 'Controller', deviceId: 'generic-usb', hasStick: false, signals: {}, deadZone: 0.2, threshold: 0.5 }])
  })
})
