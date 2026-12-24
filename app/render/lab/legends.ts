import { BufferAttribute, BufferGeometry, CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'
import type { ControlDef } from '@/types/device'

const CELL = 128
const COLUMNS = 16
const FONT = "'Saira Condensed', 'Arial Narrow', sans-serif"

type Draw = (ctx: CanvasRenderingContext2D, size: number) => void
const outline = (path: (ctx: CanvasRenderingContext2D, r: number) => void, color: string): Draw => (ctx, size) => {
  ctx.strokeStyle = color
  ctx.lineWidth = size * 0.085
  ctx.lineJoin = 'round'
  ctx.beginPath()
  path(ctx, size * 0.27)
  ctx.stroke()
}
/** Plain shapes for the four symbols, drawn here so no font or logo is needed. */
export const SYMBOLS: Record<string, Draw> = {
  '□': outline((ctx, r) => ctx.rect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8), '#e58bc0'),
  '△': outline((ctx, r) => { ctx.moveTo(0, -r); ctx.lineTo(r, r * 0.75); ctx.lineTo(-r, r * 0.75); ctx.closePath() }, '#58c9a8'),
  '✕': outline((ctx, r) => { ctx.moveTo(-r * 0.85, -r * 0.85); ctx.lineTo(r * 0.85, r * 0.85); ctx.moveTo(r * 0.85, -r * 0.85); ctx.lineTo(-r * 0.85, r * 0.85) }, '#8fb0ef'),
  '○': outline((ctx, r) => ctx.arc(0, 0, r, 0, Math.PI * 2), '#ef7d7d'),
}

/** All labels of a device in one picture. */
export class Legends {
  readonly texture: CanvasTexture
  private readonly cells = new Map<string, number>()
  private readonly rows: number

  constructor(controls: readonly ControlDef[]) {
    const labels = [...new Set(controls.map((item) => item.label).filter(Boolean))]
    labels.forEach((label, index) => this.cells.set(label, index))
    this.rows = Math.max(1, Math.ceil(labels.length / COLUMNS))
    const canvas = document.createElement('canvas')
    canvas.width = CELL * COLUMNS
    canvas.height = CELL * this.rows
    const ctx = canvas.getContext('2d')!
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const [label, index] of this.cells) {
      ctx.save()
      ctx.translate(((index % COLUMNS) + 0.5) * CELL, (Math.floor(index / COLUMNS) + 0.5) * CELL)
      if (SYMBOLS[label]) SYMBOLS[label](ctx, CELL)
      else {
        const size = label.length <= 1 ? 74 : label.length <= 2 ? 60 : label.length <= 4 ? 46 : 34
        ctx.font = `600 ${size}px ${FONT}`
        ctx.fillStyle = '#fff'
        ctx.fillText(label, 0, 3, CELL - 6)
      }
      ctx.restore()
    }
    this.texture = new CanvasTexture(canvas)
    this.texture.colorSpace = SRGBColorSpace
    this.texture.minFilter = LinearMipmapLinearFilter
    this.texture.anisotropy = 4
  }

  /** A small sign that lies just above the top of a control. */
  sign(control: ControlDef, size: number): BufferGeometry | null {
    const index = this.cells.get(control.label)
    if (index === undefined) return null
    const s = size / 2
    const [u, v] = [(index % COLUMNS) / COLUMNS, 1 - Math.floor(index / COLUMNS) / this.rows]
    const [du, dv] = [1 / COLUMNS, 1 / this.rows]
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-s, 0.012, -s, s, 0.012, -s, -s, 0.012, s, s, 0.012, s]), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array([u, v, u + du, v, u, v - dv, u + du, v - dv]), 2))
    geometry.setIndex([0, 2, 1, 1, 2, 3])
    return geometry
  }

  dispose(): void {
    this.texture.dispose()
  }
}
