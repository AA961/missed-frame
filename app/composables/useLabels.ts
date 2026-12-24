import { computed, type ComputedRef } from 'vue'
import { ATTACK_BITS, DIRECTION_BITS, inputsIn, isAttack, type InputMask, type RelInput, type Side } from '@/types/input'
import { arrowOf, dirOfMask, numpadOf } from '@/engine/input/direction'
import { keyFor, type Bindings } from '@/engine/input/bindings'
import type { NotationId } from '@/stores/settings'
import type { Mover } from '@/types/device'

export interface LabelSource {
  bindings: Bindings
  side: Side
  notation: NotationId
  /** Set when one thumb or hand gives all directions. A diagonal is then one place, not two keys. */
  mover?: Mover | null
}

export interface Labels {
  key: (input: RelInput) => string
  /** One input as the player chose to see it. */
  input: (input: RelInput) => string
  /** A held state, for example "S + D" or "df+2". */
  state: (mask: InputMask) => string
  /** The moment without any direction, in as little room as possible. */
  rest: string
}

const REL_NOTATION: Record<RelInput, string> = { up: 'u', down: 'd', back: 'b', fwd: 'f', '1': '1', '2': '2', '3': '3', '4': '4' }

export const makeLabels = ({ bindings, side, notation, mover }: LabelSource): Labels => {
  const isMirrored = side === 'p2'
  const key = (input: RelInput): string => keyFor(bindings, input, side)
  const attacksOf = (mask: InputMask): RelInput[] => inputsIn(mask & ATTACK_BITS)
  const withAttacks = (direction: string, mask: InputMask, joiner = '+'): string => {
    const attacks = attacksOf(mask).join('+')
    if (!attacks) return direction
    return direction ? `${direction}${joiner}${attacks}` : attacks
  }
  const tekken = (mask: InputMask): string => {
    const dir = dirOfMask(mask)
    if (mask === 0) return 'N'
    return withAttacks(dir === 'n' ? (mask & DIRECTION_BITS ? 'N' : '') : dir, mask)
  }
  const arrows = (mask: InputMask): string => (mask & DIRECTION_BITS ? arrowOf(dirOfMask(mask), isMirrored) : '')
  const keys = (mask: InputMask): string => (mover ? [arrows(mask), ...attacksOf(mask).map(key)].filter(Boolean) : inputsIn(mask).map(key)).join(' + ') || 'let go'
  const state = (mask: InputMask): string => {
    if (notation === 'tekken') return tekken(mask)
    if (notation === 'arrows') return withAttacks(arrowOf(dirOfMask(mask), isMirrored), mask, ' ')
    if (notation === 'numpad') return withAttacks(numpadOf(dirOfMask(mask)), mask)
    if (notation === 'both') return `${tekken(mask)} (${keys(mask)})`
    return keys(mask)
  }
  const input = (item: RelInput): string => {
    if (notation === 'keys' || notation === 'both' || isAttack(item) && notation === 'arrows') return notation === 'arrows' ? item : key(item)
    if (notation === 'arrows') return arrowOf(REL_NOTATION[item] as 'u', isMirrored)
    return REL_NOTATION[item]
  }
  return { key, input, state, rest: mover === 'thumb' ? 'let go' : '·' }
}

export const useLabels = (source: () => LabelSource): ComputedRef<Labels> => computed(() => makeLabels(source()))
