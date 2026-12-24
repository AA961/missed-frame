// Turns MakeHuman's CC0 body data into the trainer's own fighter: posed fists, trousers, belt, gloves, hair and baked shade.
// Run with: sh build/fighter/fetch.sh <folder> && node build/fighter/bake.mjs <folder>
// Space: metres, x toward the opponent, y up, z to the fighter's right, feet on y = 0.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { makeHair, scalpAt } from './hair.mjs'
import { makeBelt, makeTrousers } from './clothes.mjs'
import { add, along, centre, cross, dot, inverseDistance, len, mix, scale, smooth, spinAround, sub, subdivide, unit, normalsOf } from './geometry.mjs'
import { bakeShade } from './shade.mjs'

const folder = process.argv[2]
const out = (path) => fileURLToPath(new URL(path, import.meta.url))
const text = (name) => readFileSync(`${folder}/${name}`, 'utf8')
const HEIGHT = 1.82

// The base body
const source = []
const quads = []
const groups = {}
let group = ''
for (const line of text('base.obj').split('\n')) {
  if (line.startsWith('v ')) source.push(line.split(/\s+/).slice(1, 4).map(Number))
  else if (line.startsWith('g ')) group = line.slice(2).trim()
  else if (line.startsWith('f ')) {
    const face = line.trim().split(/\s+/).slice(1).map((item) => Number(item.split('/')[0]) - 1)
    ;(groups[group] ??= []).push(face)
    if (group === 'body') quads.push(face)
  }
}
const TARGETS = {
  'caucasian-male-young': 0.55, 'asian-male-young': 0.45, 'universal-male-young-maxmuscle-averageweight': 0.6, 'universal-male-young-maxmuscle-minweight': 0.62,
  'male-young-maxmuscle-averageweight-idealproportions': 1, 'torso-vshape-incr': 0.55, 'torso-muscle-pectoral-incr': 0.5, 'torso-muscle-dorsi-incr': 0.6, 'stomach-tone-incr': 1,
  'neck-scale-horiz-incr': 0.35, 'neck-scale-depth-incr': 0.25, 'head-square': 0.45, 'head-scale-horiz-decr': 0.1, 'chin-width-incr': 0.35, 'chin-prominent-incr': 0.3, 'chin-bones-incr': 0.4,
  'eyebrows-angle-down': 0.6, 'eyebrows-trans-down': 0.5, 'eyebrows-trans-forward': 0.5, 'eyebrows-left-down': 0.5, 'eyebrows-right-down': 0.5,
  'l-hand-scale-incr': 0.4, 'r-hand-scale-incr': 0.4, 'l-upperarm-muscle-incr': 0.45, 'r-upperarm-muscle-incr': 0.45, 'l-upperarm-shoulder-muscle-incr': 0.35, 'r-upperarm-shoulder-muscle-incr': 0.35, 'l-lowerarm-muscle-incr': 0.5, 'r-lowerarm-muscle-incr': 0.5,
}
for (const [name, amount] of Object.entries(TARGETS)) {
  for (const line of text(`${name}.target`).split('\n')) {
    if (!line || line.startsWith('#')) continue
    const [index, x, y, z] = line.trim().split(/\s+/).map(Number)
    for (const [axis, value] of [x, y, z].entries()) source[index][axis] += value * amount
  }
}
const bodyIndex = [...new Set(quads.flat())]
const low = Math.min(...bodyIndex.map((index) => source[index][1]))
const high = Math.max(...bodyIndex.map((index) => source[index][1]))
const ratio = HEIGHT / (high - low)
const at = source.map(([x, y, z]) => [z * ratio, (y - low) * ratio, -x * ratio])
// Bones
const rig = JSON.parse(text('default.mhskel'))
// The hips stand on the origin.
const middle = centre(rig.joints[rig.bones['upperleg01.L'].head].map((index) => at[index]))[0]
for (const point of at) point[0] -= middle
const jointAt = (name) => centre(rig.joints[name].map((index) => at[index]))
const headOf = (bone) => jointAt(rig.bones[bone].head)
const tailOf = (bone) => jointAt(rig.bones[bone].tail)
const SIDES = ['L', 'R']
/** Name in the app, name in the source. The order is the bone index. */
const BONES = [['root', 'root'], ...[5, 4, 3, 2, 1].map((n) => [`spine${6 - n}`, `spine0${n}`]), ['neck1', 'neck01'], ['neck2', 'neck03'], ['head', 'head']]
for (const side of SIDES) {
  for (const [name, from] of [['clavicle', 'clavicle'], ['shoulder', 'shoulder01'], ['upperArm1', 'upperarm01'], ['upperArm2', 'upperarm02'], ['foreArm1', 'lowerarm01'], ['foreArm2', 'lowerarm02'], ['hand', 'wrist'], ['thigh1', 'upperleg01'], ['thigh2', 'upperleg02'], ['shin1', 'lowerleg01'], ['shin2', 'lowerleg02'], ['foot', 'foot'], ['toes', 'toe2-1']]) {
    BONES.push([`${name}${side}`, `${from}.${side}`])
  }
}
const TAILS = 2
const TAIL_BONES = 4
for (let tail = 1; tail <= TAILS; tail++) for (let part = 1; part <= TAIL_BONES; part++) BONES.push([`tail${tail}${part}`, null])
const boneIndex = Object.fromEntries(BONES.map(([name], index) => [name, index]))
const direct = Object.fromEntries(BONES.filter(([, from]) => from).map(([name, from]) => [from, name]))
const homeOf = (bone) => {
  if (direct[bone]) return direct[bone]
  const side = bone.slice(-1)
  if (bone === 'neck02') return 'neck1'
  if (bone.startsWith('pelvis')) return 'root'
  if (bone.startsWith('breast')) return 'spine4'
  if (bone.startsWith('finger') || bone.startsWith('metacarpal')) return `hand${side}`
  if (bone.startsWith('toe')) return `toes${side}`
  return 'head'
}
const { weights } = JSON.parse(text('default_weights.mhw'))
const fine = source.map(() => ({}))
for (const [bone, list] of Object.entries(weights)) for (const [index, weight] of list) if (weight > 0) fine[index][bone] = (fine[index][bone] ?? 0) + weight
const weightOf = (index) => {
  const merged = {}
  for (const [bone, weight] of Object.entries(fine[index])) merged[homeOf(bone)] = (merged[homeOf(bone)] ?? 0) + weight
  const total = Object.values(merged).reduce((sum, value) => sum + value, 0)
  if (!total) return { root: 1 }
  return Object.fromEntries(Object.entries(merged).map(([bone, weight]) => [bone, weight / total]))
}

// Fists. The relaxed hand is kept as the second shape.
const open = at.map((point) => [...point])
const palms = {}
for (const side of SIDES) {
  const bones = [1, 2, 3, 4, 5].map((finger) => [1, 2, 3].map((part) => `finger${finger}-${part}.${side}`))
  const base = bones.map(([first]) => headOf(first))
  const forward = unit(sub(centre([1, 2, 3, 4].map((finger) => tailOf(bones[finger][0]))), centre([1, 2, 3, 4].map((finger) => base[finger]))))
  const across = unit(sub(base[4], base[1]))
  let palm = unit(cross(forward, across))
  const inward = [0, -1, side === 'L' ? 1 : -1]
  if (dot(palm, inward) < 0) palm = scale(palm, -1)
  // Rotating around this axis takes the finger into the palm.
  const curlAxis = unit(cross(forward, palm))
  const CURL = [null, [72, 98, 62], [78, 98, 62], [82, 98, 62], [84, 96, 60]]
  const spreadFix = [0, 5, 1, -4, -9]
  palms[side] = palm
  const poses = {}
  for (const finger of [1, 2, 3, 4]) {
    let chain = []
    bones[finger].forEach((bone, part) => {
      chain = [...chain, { pivot: headOf(bone), axis: curlAxis, angle: (CURL[finger][part] * Math.PI) / 180 }]
      poses[bone] = part === 0 ? [{ pivot: headOf(bone), axis: palm, angle: ((side === 'L' ? 1 : -1) * spreadFix[finger] * Math.PI) / 180 }, ...chain] : chain
    })
  }
  const thumbTurn = side === 'L' ? 1 : -1
  let chain = []
  const THUMB = [[[forward, thumbTurn * -38], [curlAxis, 18], [palm, thumbTurn * -14]], [[palm, thumbTurn * -46], [curlAxis, 14]], [[palm, thumbTurn * -52]]]
  bones[0].forEach((bone, part) => {
    chain = [...chain, ...THUMB[part].map(([axis, degrees]) => ({ pivot: headOf(bone), axis, angle: (degrees * Math.PI) / 180 }))]
    poses[bone] = chain
  })
  // The last turn is applied first, so every joint moves with the ones before it.
  const posed = (point, steps) => steps.reduceRight((p, { pivot, axis, angle }) => add(pivot, spinAround(sub(p, pivot), axis, angle)), point)
  for (const index of bodyIndex) {
    const own = Object.entries(fine[index]).filter(([bone]) => poses[bone])
    if (!own.length) continue
    const total = Object.values(fine[index]).reduce((sum, value) => sum + value, 0)
    let moved = scale(open[index], 1 - own.reduce((sum, [, weight]) => sum + weight, 0) / total)
    for (const [bone, weight] of own) moved = along(moved, posed(open[index], poses[bone]), weight / total)
    at[index] = moved
  }
}

// One mesh from all parts
export const PARTS = ['skin', 'gloveL', 'gloveR', 'guardL', 'guardR', 'trousers', 'belt', 'hair', 'eye', 'iris', 'brow', 'lips', 'trim']
const mesh = { at: [], open: [], weights: [], part: [], lag: [], shade: [], faces: [] }
const append = (piece) => {
  const from = mesh.at.length
  piece.at.forEach((point, index) => {
    mesh.at.push(point)
    mesh.open.push(piece.open?.[index] ?? point)
    mesh.weights.push(piece.weights[index])
    mesh.part.push(typeof piece.part === 'string' ? piece.part : piece.part[index])
    mesh.lag.push(piece.lag?.[index] ?? 0)
    mesh.shade.push(piece.shade?.[index] ?? 1)
  })
  for (const face of piece.faces) mesh.faces.push(face.map((index) => index + from))
}
const joints = Object.fromEntries(BONES.filter(([, from]) => from).map(([name, from]) => [name, headOf(from)]))
for (const side of SIDES) {
  joints[`handEnd${side}`] = tailOf(`finger3-1.${side}`)
  joints[`palm${side}`] = palms[side]
  joints[`toeEnd${side}`] = tailOf(`toe2-3.${side}`)
}
joints.crown = tailOf('head')
joints.eyeL = centre([...new Set(groups['helper-l-eye'].flat())].map((index) => at[index]))
joints.eyeR = centre([...new Set(groups['helper-r-eye'].flat())].map((index) => at[index]))

joints.eyeMiddle = centre([joints.eyeL, joints.eyeR])

const body = (() => {
  const map = new Map(bodyIndex.map((index, position) => [index, position]))
  return {
    at: bodyIndex.map((index) => at[index]), open: bodyIndex.map((index) => open[index]), weights: bodyIndex.map(weightOf), fine: bodyIndex.map((index) => fine[index]),
    faces: quads.map((face) => face.map((index) => map.get(index))),
  }
})()
const context = { joints, body }
const trousers = makeTrousers(context)
const belt = makeBelt(context, trousers, { TAILS, TAIL_BONES })
Object.assign(joints, belt.joints)

// Skin, gloves, guards and the painted parts of the face
const normals = normalsOf(body.at, body.faces)
const face = { ...joints }
const eyeGap = Math.abs(joints.eyeL[2] - joints.eyeR[2]) / 2
/** Ears stand out from the side of the head. */
const isEar = (index) => {
  const [x, y, z] = body.at[index]
  const eye = joints.eyeMiddle
  return Math.abs(z) > 0.069 && x < eye[0] - 0.06 && x > eye[0] - 0.135 && y < eye[1] + 0.036
}
const partOfBody = (index) => {
  const point = body.at[index]
  const own = body.weights[index]
  for (const side of SIDES) {
    const hand = own[`hand${side}`] ?? 0
    const fore = own[`foreArm2${side}`] ?? 0
    if (hand + fore > 0.5) {
      const tip = Object.entries(body.fine[index]).reduce((sum, [bone, weight]) => sum + (/^finger[2-5]-[23]|^finger1-3/.test(bone) ? weight : 0), 0)
      const wrist = joints[`hand${side}`]
      const reach = dot(sub(body.open[index], wrist), unit(sub(wrist, joints[`foreArm1${side}`])))
      if (reach > -0.1 && tip < 0.5) return `glove${side}`
    }
    const foot = (own[`foot${side}`] ?? 0) + (own[`shin2${side}`] ?? 0) + (own[`toes${side}`] ?? 0)
    if (foot > 0.5 && point[1] < 0.36) {
      const isSole = point[1] < 0.012 && point[0] > joints[`foot${side}`][0]
      const isToe = point[0] > joints[`toes${side}`][0] - 0.022
      if (!isSole && !isToe) return `guard${side}`
    }
  }
  if ((own.head ?? 0) > 0.6) {
    if (scalpAt(point, joints) > 0.5 && !isEar(index)) return 'hair'
    if (Object.entries(body.fine[index]).reduce((sum, [bone, weight]) => sum + (bone.startsWith('oris') ? weight : 0), 0) > 0.8) return 'lips'
    for (const eye of [face.eyeL, face.eyeR]) {
      const across = (Math.abs(point[2]) - eyeGap) / 0.028
      const lift = point[1] - eye[1] - 0.0225 - across * 0.002 + Math.abs(across) * across * 0.001
      if (Math.sign(point[2]) === Math.sign(eye[2]) && Math.abs(across) < 0.98 && Math.abs(lift) < 0.0052 && point[0] > eye[0] - 0.02) return 'brow'
    }
  }
  return 'skin'
}
const parts = body.at.map((_, index) => partOfBody(index))
const THICK = { gloveL: 0.0045, gloveR: 0.0045, guardL: 0.004, guardR: 0.004, brow: 0.0016, hair: 0.0045 }
const grown = body.at.map((point, index) => along(point, normals[index], THICK[parts[index]] ?? 0))
const openNormals = normalsOf(body.open, body.faces)
const grownOpen = body.open.map((point, index) => along(point, openNormals[index], THICK[parts[index]] ?? 0))
const isCovered = body.at.map((point, index) => trousers.covers(point, body.weights[index]))
// Hollows a little darker and ridges a little lighter, which draws the muscles.
const neighbours = body.at.map(() => new Set())
for (const item of body.faces) item.forEach((a, corner) => {
  const b = item[(corner + 1) % item.length]
  neighbours[a].add(b)
  neighbours[b].add(a)
})
let relief = body.at.map((point, index) => {
  const around = [...neighbours[index]].map((other) => body.at[other])
  const size = around.reduce((sum, other) => sum + len(sub(other, point)), 0) / around.length
  return dot(sub(centre(around), point), normals[index]) / size
})
for (let round = 0; round < 2; round++) relief = relief.map((value, index) => (value + [...neighbours[index]].reduce((sum, other) => sum + relief[other], 0) / neighbours[index].size) / 2)
const jaw = (point) => {
  const eye = joints.eyeMiddle
  return smooth(eye[1] - 0.045, eye[1] - 0.075, point[1]) * smooth(eye[0] - 0.1, eye[0] - 0.05, point[0])
}
const paint = body.at.map((point, index) => {
  if (parts[index] !== 'skin') return 1
  const isFace = (body.weights[index].head ?? 0) > 0.5
  return Math.min(1, Math.max(0.5, 0.93 - relief[index] * (isFace ? 0.6 : 2.4))) * (isFace ? 1 - 0.13 * jaw(point) : 1)
})
append({ at: grown, open: grownOpen, weights: body.weights, part: parts, shade: paint, faces: body.faces.filter((item) => !item.every((index) => isCovered[index])) })
append(trousers)
append(belt)
append(makeHair(context, normals))

// Eyes: a white ball with a dark ring that looks at the opponent.
for (const eye of [joints.eyeL, joints.eyeR]) {
  const RINGS = 9
  const SEGMENTS = 14
  const radius = 0.0128
  const ball = { at: [], weights: [], part: [], faces: [], shade: [] }
  for (let ring = 0; ring <= RINGS; ring++) {
    const turn = [0, 0.16, 0.2, 0.44, 0.5, 0.75, 1, 1.25, 1.45, 1.6][ring]
    for (let segment = 0; segment < SEGMENTS; segment++) {
      const angle = (segment / SEGMENTS) * Math.PI * 2
      ball.at.push([eye[0] + Math.cos(turn) * radius, eye[1] + Math.sin(turn) * Math.cos(angle) * radius, eye[2] + Math.sin(turn) * Math.sin(angle) * radius])
      ball.weights.push({ head: 1 })
      ball.part.push(ring <= 3 ? 'iris' : 'eye')
      ball.shade.push(ring <= 1 ? 0.12 : 1)
      if (ring) ball.faces.push([(ring - 1) * SEGMENTS + segment, (ring - 1) * SEGMENTS + ((segment + 1) % SEGMENTS), ring * SEGMENTS + ((segment + 1) % SEGMENTS), ring * SEGMENTS + segment].reverse())
    }
  }
  append(ball)
}

// Shade, clean-up and output
const triangles = mesh.faces.flatMap((item) => item.slice(2).map((_, index) => [item[0], item[index + 1], item[index + 2]]))
const { shade, seen } = bakeShade(mesh.at, triangles)
const kept = triangles.filter((triangle) => triangle.some((index) => seen[index]))
const order = [...new Set(kept.flat())]
const place = new Map(order.map((index, position) => [index, position]))
// Lit from the shape as it is drawn, with hard edges only where parts meet.
const finalNormals = normalsOf(mesh.at, triangles)
const POSITION = 8000
const count = order.length
const positions = new Int16Array(count * 3)
const normalData = new Int8Array(count * 3)
const boneData = new Uint8Array(count * 4)
const weightData = new Uint8Array(count * 4)
const info = new Uint8Array(count * 4)
const handList = []
order.forEach((index, position) => {
  for (let axis = 0; axis < 3; axis++) {
    positions[position * 3 + axis] = Math.round(mesh.at[index][axis] * POSITION)
    normalData[position * 3 + axis] = Math.round(finalNormals[index][axis] * 127)
  }
  const list = Object.entries(mesh.weights[index]).filter(([, weight]) => weight > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const total = list.reduce((sum, [, weight]) => sum + weight, 0)
  let left = 255
  list.forEach(([bone, weight], slot) => {
    if (boneIndex[bone] === undefined) throw new Error(`No bone ${bone}`)
    const value = slot === list.length - 1 ? left : Math.min(left, Math.round((weight / total) * 255))
    left -= value
    boneData[position * 4 + slot] = boneIndex[bone]
    weightData[position * 4 + slot] = value
  })
  info.set([PARTS.indexOf(mesh.part[index]), Math.round(Math.min(1, shade[index]) * 255), Math.round(Math.min(1, mesh.shade[index]) * 255), Math.round(Math.min(1, mesh.lag[index]) * 255)], position * 4)
  if (len(sub(mesh.open[index], mesh.at[index])) > 0.0004) handList.push(position)
})
const openData = new Int16Array(handList.length * 3)
handList.forEach((position, slot) => {
  for (let axis = 0; axis < 3; axis++) openData[slot * 3 + axis] = Math.round((mesh.open[order[position]][axis] - mesh.at[order[position]][axis]) * POSITION)
})
const chunks = { index: Uint16Array.from(kept.flat().map((index) => place.get(index))), position: positions, open: openData, openIndex: Uint16Array.from(handList), normal: normalData, bone: boneData, weight: weightData, info }
if (count > 65535) throw new Error('Too many points')
const layout = {}
let offset = 0
const buffers = []
for (const [name, array] of Object.entries(chunks)) {
  layout[name] = [offset, array.length]
  const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
  const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4)
  bytes.copy(padded)
  buffers.push(padded)
  offset += padded.length
}
const round = (point) => point.map((value) => Math.round(value * 1e5) / 1e5)
writeFileSync(out('../../src/assets/fighter/fighter.bin'), Buffer.concat(buffers))
writeFileSync(out('../../src/assets/fighter/fighter.json'), `${JSON.stringify({ count, scale: POSITION, layout, parts: PARTS, bones: BONES.map(([name]) => name), joints: Object.fromEntries(Object.entries(joints).map(([name, point]) => [name, round(point)])) })}\n`)
console.log(`${count} points, ${kept.length} triangles, ${(offset / 1024).toFixed(0)} KB`)
void [inverseDistance, mix, smooth, subdivide]
