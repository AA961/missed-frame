import { BufferAttribute, BufferGeometry, Vector4 } from 'three'
import packed from '@/assets/fighter/fighter.bin?inline'
import meta from '@/assets/fighter/fighter.json'
import { BONE_NAMES } from '@/engine/simulation/skeleton'

export type PartName = 'skin' | 'gloveL' | 'gloveR' | 'guardL' | 'guardR' | 'trousers' | 'belt' | 'hair' | 'eye' | 'iris' | 'brow' | 'lips' | 'trim'
export const PART_NAMES = meta.parts as PartName[]

const unpack = (): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(packed.slice(packed.indexOf(',') + 1)), (letter) => letter.charCodeAt(0))

const LIMB_BONES: [RegExp, number, number][] = [
  [/^foreArm1/, 0, 0.55], [/^(foreArm2|hand)/, 0, 1], [/^shin1/, 2, 0.7], [/^(shin2|foot|toes)/, 2, 1],
]

let shared: BufferGeometry | null = null
/** The fighter's shape, unpacked once. Colours are added for each outfit. */
export const fighterGeometry = (): BufferGeometry => {
  if (shared) return shared
  const { buffer } = unpack()
  const { count, scale, layout } = meta
  const part = <T>(Type: new (buffer: ArrayBuffer, offset: number, length: number) => T, name: keyof typeof layout): T => new Type(buffer, layout[name][0], layout[name][1])
  const packedAt = part(Int16Array, 'position')
  const at = Float32Array.from(packedAt, (value) => value / scale)
  const openHand = new Float32Array(count * 3)
  const moves = part(Int16Array, 'open')
  part(Uint16Array, 'openIndex').forEach((vertex, slot) => {
    for (let axis = 0; axis < 3; axis++) openHand[vertex * 3 + axis] = moves[slot * 3 + axis] / scale
  })
  const bone = part(Uint8Array, 'bone')
  const weight = part(Uint8Array, 'weight')
  // Which arm or leg a point belongs to: left arm, right arm, left leg, right leg.
  const limb = new Float32Array(count * 4)
  const scratch = new Vector4()
  for (let vertex = 0; vertex < count; vertex++) {
    scratch.set(0, 0, 0, 0)
    for (let slot = 0; slot < 4; slot++) {
      const name = BONE_NAMES[bone[vertex * 4 + slot]]
      const rule = LIMB_BONES.find(([pattern]) => pattern.test(name))
      if (!rule) continue
      const index = rule[1] + (name.endsWith('R') ? 1 : 0)
      scratch.setComponent(index, scratch.getComponent(index) + (weight[vertex * 4 + slot] / 255) * rule[2])
    }
    scratch.toArray(limb, vertex * 4)
  }
  const geometry = new BufferGeometry()
  geometry.setIndex(new BufferAttribute(part(Uint16Array, 'index'), 1))
  geometry.setAttribute('position', new BufferAttribute(at, 3))
  geometry.setAttribute('normal', new BufferAttribute(part(Int8Array, 'normal'), 3, true))
  geometry.setAttribute('skinIndex', new BufferAttribute(bone, 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(weight, 4, true))
  geometry.setAttribute('info', new BufferAttribute(part(Uint8Array, 'info'), 4))
  geometry.setAttribute('openHand', new BufferAttribute(openHand, 3))
  geometry.setAttribute('limb', new BufferAttribute(limb, 4))
  shared = geometry
  return geometry
}
