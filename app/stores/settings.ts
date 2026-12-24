import { defineStore } from 'pinia'
import { computed, reactive, shallowRef, watch } from 'vue'
import type { Side, SocdMode } from '@/types/input'
import { defaultLab, type LabSettings } from '@/types/lab'
import { cleanLab } from './labSettings'
import { giveBack, lend, stillLent, type Loan, type LoanKey } from './loans'
import type { CharacterId, Technique } from '@/types/technique'
import type { ArenaSettings } from '@/render/arena'
import type { MetronomeConfig, StageMode } from '@/engine/session/practiceSession'
import type { ScenarioSettings } from '@/engine/session/scenario'
import type { SoundLevels } from '@/engine/audio/soundEngine'
import { defaultProfiles, type Bindings, type ControlProfile } from '@/engine/input/bindings'
import { buildRoutes, techniqueById, techniquesFor } from '@/techniques/library'
import type { ModeId } from '@/techniques/modes'
import type { Plan } from '@/techniques/plans'

export const THEMES = ['graphite', 'midnight', 'crimson', 'gold', 'mono'] as const
export type ThemeId = (typeof THEMES)[number]
export const LAYOUTS = ['beginner', 'advanced', 'focus'] as const
export type LayoutId = (typeof LAYOUTS)[number]
export const NOTATIONS = ['keys', 'tekken', 'arrows', 'both', 'numpad'] as const
export type NotationId = (typeof NOTATIONS)[number]

/** What the player typed in the builder. The routes are rebuilt from the text when it loads. */
export interface CustomDrill {
  id: string
  name: string
  lines: string[]
  characters: CharacterId[]
  purpose: string
  electricButton: '1' | '2' | '3' | null
}

export interface Settings {
  version: number
  profileId: string
  profiles: ControlProfile[]
  character: CharacterId
  side: Side
  techniqueId: string
  routes: Record<string, string>
  mode: ModeId
  isTimed: boolean
  speed: number
  tolerance: number
  overlapMs: number
  cancelFrom: number
  cancelTo: number
  socd: SocdMode
  notation: NotationId
  layout: LayoutId
  keyboard: 'compact' | 'full'
  theme: ThemeId
  arena: ArenaSettings
  hasOpponent: boolean
  stageMode: StageMode
  /** Starting practice also opens full screen. */
  hasAutoFullscreen: boolean
  stageMetres: number
  metronome: MetronomeConfig
  hasCountdown: boolean
  hasGuide: boolean
  hasLane: boolean
  hasInputHistory: boolean
  hasCoaching: boolean
  shouldPauseOnMistake: boolean
  /** Opens the replay on its own after every mistake. */
  hasInstantReplay: boolean
  sound: SoundLevels
  autoSpeed: { isOn: boolean; after: number; step: number; minAccuracy: number }
  autoSide: { mode: 'off' | 'alternate' | 'random' | 'weak'; after: number }
  replayRate: number
  scenario: ScenarioSettings
  enduranceSeconds: number
  reactionPool: string[]
  bests: Record<string, number>
  finishedPlans: Record<string, number>
  customDrills: CustomDrill[]
  customPlans: Plan[]
  lab: LabSettings
}

const SETTINGS_KEY = 'tekken-execution-lab/settings'
/** Settings that could not be read are put aside here before new ones take their place. */
const UNREADABLE_KEY = `${SETTINGS_KEY}/unreadable`
const SETTINGS_VERSION = 2

export const defaultSettings = (): Settings => ({
  version: SETTINGS_VERSION,
  profileId: 'mine',
  profiles: defaultProfiles(),
  character: 'kazuya', side: 'p1', techniqueId: 'kbd', routes: {}, mode: 'rhythm', isTimed: false, speed: 0.6, tolerance: 2, overlapMs: 35,
  cancelFrom: 11, cancelTo: 13, socd: 'neutral', notation: 'keys', layout: 'beginner', keyboard: 'compact', theme: 'graphite',
  arena: {
    stage: 'dojo', quality: 'high', zoom: 1, brightness: 0.9, isCameraFixed: false, hasParticles: true, hasShake: true, hasGrid: true, hasTrails: true, hasLimbMarks: true, ghostOpacity: 0.45,
    isMotionReduced: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  },
  hasOpponent: true, stageMode: 'endless', stageMetres: 12, hasAutoFullscreen: true,
  metronome: { isOn: false, source: 'technique', bpm: 120, accentEvery: 4, hasStereoCues: false, hasSound: true },
  hasCountdown: false, hasGuide: true, hasLane: true, hasInputHistory: true, hasCoaching: true, shouldPauseOnMistake: true, hasInstantReplay: false,
  sound: { master: 0.7, environment: 0, movement: 0.6, input: 0.4, metronome: 0.8, effects: 0.8 },
  autoSpeed: { isOn: false, after: 10, step: 0.05, minAccuracy: 0.6 },
  autoSide: { mode: 'off', after: 10 },
  replayRate: 0.1,
  scenario: { windupFrames: 26, minWaitFrames: 70, maxWaitFrames: 170 },
  enduranceSeconds: 60,
  reactionPool: ['forwardDash', 'backdash', 'sidestepUp', 'sidestepDown', 'crouch', 'crouchDash'],
  bests: {}, finishedPlans: {}, customDrills: [], customPlans: [], lab: defaultLab(),
})

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

type Migration = (data: Record<string, unknown>) => Record<string, unknown>
/** MIGRATIONS[n] turns version n into version n + 1. */
const MIGRATIONS: Record<number, Migration> = {
  0: (data) => ({ ...data, version: 1 }),
  // The new starting point replaces the old one once. Whatever the player picks afterwards stays.
  1: (data) => ({
    ...data, version: 2, techniqueId: 'kbd', stageMode: 'endless', mode: data.mode === 'challenge' || data.mode === 'custom' ? 'rhythm' : data.mode,
    arena: { ...(isRecord(data.arena) ? data.arena : {}), quality: 'high' }, lab: { ...(isRecord(data.lab) ? data.lab : {}), hasPracticeHands: true },
  }),
}

/** Fills gaps from the defaults and drops values of the wrong kind, so an old or edited file cannot break the app. */
const mergeInto = <T>(base: T, saved: unknown): T => {
  if (Array.isArray(base)) return (Array.isArray(saved) ? saved : base) as T
  if (isRecord(base)) {
    if (!isRecord(saved)) return base
    const isOpenMap = Object.keys(base).length === 0
    if (isOpenMap) return saved as T
    return Object.fromEntries(Object.entries(base).map(([key, value]) => [key, mergeInto(value, saved[key])])) as T
  }
  return (typeof saved === typeof base ? saved : base) as T
}

export const parseSettings = (text: string): Settings => {
  let data = JSON.parse(text) as Record<string, unknown>
  for (let version = Number(data.version ?? 0); version < SETTINGS_VERSION; version++) data = MIGRATIONS[version](data)
  const defaults = defaultSettings()
  const settings = mergeInto(defaults, data)
  settings.lab = cleanLab(settings.lab)
  const [template] = defaultProfiles()
  settings.profiles = settings.profiles.map((profile) => ({ ...profile, bindings: mergeInto<Bindings>(template.bindings, profile.bindings) }))
  if (!settings.profiles.some((profile) => profile.id === settings.profileId)) settings.profileId = settings.profiles[0]?.id ?? 'mine'
  if (settings.profiles.length === 0) settings.profiles = defaultProfiles()
  return settings
}

const readStored = (): string | null => {
  try {
    return localStorage.getItem(SETTINGS_KEY)
  } catch {
    return null
  }
}
const load = (): Settings => {
  if (import.meta.server) throw new Error('Settings only exist in the browser')
  const text = readStored()
  if (!text) return defaultSettings()
  try {
    return parseSettings(text)
  } catch {
    keepUnreadable(text)
    return defaultSettings()
  }
}
const keepUnreadable = (text: string): void => {
  try {
    localStorage.setItem(UNREADABLE_KEY, text)
  } catch {
    // No room for a copy. The original stays until a setting is changed.
  }
}

export const toTechnique = (drill: CustomDrill): Technique | null => {
  try {
    return {
      id: drill.id, name: drill.name, abbr: 'custom', category: 'custom', difficulty: 3, characters: drill.characters, purpose: drill.purpose || 'Your own drill.',
      routes: buildRoutes(drill.lines.map((text, index) => ({ id: `line${index + 1}`, name: drill.lines.length > 1 ? `Route ${index + 1}` : 'Your sequence', text, confidence: 'target' as const }))),
      ...(drill.electricButton ? { electric: { goal: 'electric' as const, button: drill.electricButton, startup: 11, moveName: 'Normal version', electricName: 'Same frame' } } : {}),
      mistakes: [], tips: [], confidence: 'target', sources: ['trainer'], isCustom: true,
    }
  } catch {
    return null
  }
}

export const useSettings = defineStore('settings', () => {
  const state = reactive<Settings>(load())
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Only real changes are written, so a page that could not read the old settings never replaces them on its way out. */
  let hasChanges = false
  /** Choices that came with a link. They count now, but the player's own ones are what gets saved. */
  const loans = shallowRef<readonly Loan[]>([])
  const borrow = (change: () => void): void => {
    loans.value = lend(state, loans.value, change)
  }

  const saveNow = (): void => {
    clearTimeout(timer)
    hasChanges = false
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(giveBack(state, loans.value)))
    } catch {
      // Storage can be full or blocked. The app keeps working without it.
    }
  }
  watch(state, () => {
    // A choice the player changed again is their own from now on.
    if (loans.value.length) loans.value = stillLent(state, loans.value)
    hasChanges = true
    clearTimeout(timer)
    timer = setTimeout(saveNow, 250)
  }, { deep: true })
  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => hasChanges && saveNow())

  const profile = computed<ControlProfile>(() => state.profiles.find((item) => item.id === state.profileId) ?? state.profiles[0])
  const bindings = computed<Bindings>(() => profile.value.bindings)
  const customTechniques = computed<Technique[]>(() => state.customDrills.map(toTechnique).filter((item): item is Technique => item !== null))
  const available = computed<Technique[]>(() => techniquesFor(state.character, customTechniques.value))
  const technique = computed<Technique>(() => available.value.find((item) => item.id === state.techniqueId) ?? available.value.find((item) => item.id === 'kbd') ?? available.value[0])
  const nameOf = (id: string): string => techniqueById(id, customTechniques.value)?.name ?? 'Deleted drill'

  const replaceAll = (next: Settings): void => {
    // The lab keeps a reference to its part of the settings, so that part is filled in place.
    const { lab, ...rest } = next
    Object.assign(state, rest)
    Object.assign(state.lab, lab)
  }
  const setBindings = (next: Bindings): void => {
    const target = state.profiles.find((item) => item.id === state.profileId)
    if (target) target.bindings = next
  }
  return { state, profile, bindings, customTechniques, available, technique, nameOf, replaceAll, setBindings, saveNow, borrow, borrowed: computed<ReadonlySet<LoanKey>>(() => new Set(loans.value.map((loan) => loan.key))) }
})
