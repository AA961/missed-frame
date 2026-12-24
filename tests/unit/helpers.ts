import { BIT, inputsIn, type RelEvent, type RelInput } from '@/types/input'
import type { CharacterId } from '@/types/technique'
import type { RepResult } from '@/types/result'
import { FRAME_MS } from '@/engine/timing/constants'
import { FrameGrid } from '@/engine/timing/frameGrid'
import { RunnerGroup } from '@/engine/recognition/runnerGroup'
import type { RunnerOptions, RunnerSignal } from '@/engine/recognition/sequenceRunner'
import { ReferenceTimeline } from '@/engine/recognition/reference'
import { methodsFor, routesFor, techniqueById } from '@/techniques/library'

const NAMES: Record<string, RelInput> = { u: 'up', d: 'down', b: 'back', f: 'fwd', '1': '1', '2': '2', '3': '3', '4': '4' }

/**
 * Scripted fingers. "+f@0 -f@3 +d+2@8" presses forward on frame 0, lets go on frame 3,
 * then presses down and 2 on frame 8. Fractions of a frame are allowed.
 */
export const script = (text: string, offsetMs = 1): RelEvent[] =>
  text
    .trim()
    .split(/\s+/)
    .flatMap((token) => {
      const [keys, at] = token.split('@')
      return [...keys.matchAll(/([+-])(\w)/g)].map(([, sign, key]) => ({
        t: Number(at) * FRAME_MS + offsetMs, input: NAMES[key], isDown: sign === '+', code: key,
      }))
    })

export const DEFAULTS: RunnerOptions = { isTimed: false, tolerance: 2, overlapMs: 0, shouldRetryStep: false }

export interface RunOutput {
  signals: RunnerSignal[]
  reps: RepResult[]
  oks: number
  codes: string[]
  group: RunnerGroup
}

export interface RunSetup {
  technique: string
  route?: string
  character?: CharacterId
  options?: Partial<RunnerOptions>
}

export const runEvents = (events: RelEvent[], setup: RunSetup, endPadding = 40): RunOutput => {
  const technique = techniqueById(setup.technique)
  if (!technique) throw new Error(`No technique ${setup.technique}`)
  const character = setup.character ?? 'kazuya'
  const all = routesFor(technique, character)
  const routes = setup.route ? all.filter((route) => route.id === setup.route) : [methodsFor(technique, character)[0]]
  const group = new RunnerGroup(routes, new FrameGrid(0), { ...DEFAULTS, ...setup.options }, technique.electric)
  const signals: RunnerSignal[] = []
  let frame = 0
  for (const event of events) {
    while ((frame + 1) * FRAME_MS < event.t) signals.push(...group.tick(++frame * FRAME_MS))
    signals.push(...group.handle(event))
  }
  for (let end = frame + endPadding; frame < end; ) signals.push(...group.tick(++frame * FRAME_MS))
  const reps = signals.flatMap((signal) => (signal.type === 'rep' || signal.type === 'mistake' ? [signal.result] : []))
  return { signals, reps, oks: reps.filter((rep) => rep.isOk).length, codes: reps.flatMap((rep) => (rep.mistake ? [rep.mistake.code] : [])), group }
}

export const run = (text: string, setup: RunSetup): RunOutput => runEvents(script(text), setup)

/** Plays the reference timeline back as if a perfect player pressed it. */
export const perfectEvents = (techniqueId: string, routeId: string, character: CharacterId, reps: number, startMs = 1): RelEvent[] => {
  const technique = techniqueById(techniqueId)
  const route = technique?.routes.find((item) => item.id === routeId)
  if (!route) throw new Error(`No route ${techniqueId}/${routeId} for ${character}`)
  return new ReferenceTimeline(route, reps).events.map((event) => ({
    t: startMs + event.frame * FRAME_MS, input: event.input, isDown: event.isDown, code: event.input,
  }))
}

export const heldAfter = (events: RelEvent[]): RelInput[] =>
  inputsIn(events.reduce((mask, event) => (event.isDown ? mask | BIT[event.input] : mask & ~BIT[event.input]), 0))
