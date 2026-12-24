export const SOUND_CHANNELS = ['master', 'environment', 'movement', 'input', 'metronome', 'effects'] as const
export type SoundChannel = (typeof SOUND_CHANNELS)[number]
export type SoundLevels = Record<SoundChannel, number>

export type SoundName =
  | 'keyDown' | 'keyUp' | 'correct' | 'wrong' | 'step' | 'dash' | 'backdash' | 'wave' | 'uppercut' | 'electric' | 'perfectElectric' | 'block' | 'hit'
  | 'tick' | 'accent' | 'soft' | 'countdown' | 'go' | 'win' | 'record'

interface ToneSpec {
  type: OscillatorType
  from: number
  to?: number
  length: number
  gain: number
  delay?: number
}
interface NoiseSpec {
  length: number
  gain: number
  from: number
  to: number
  delay?: number
}
interface SoundSpec {
  channel: Exclude<SoundChannel, 'master'>
  tones?: ToneSpec[]
  noises?: NoiseSpec[]
}

const tone = (type: OscillatorType, from: number, length: number, gain: number, to?: number, delay?: number): ToneSpec => ({ type, from, length, gain, to, delay })
const noise = (from: number, to: number, length: number, gain: number, delay?: number): NoiseSpec => ({ from, to, length, gain, delay })

/** Every sound is synthesised from a few tones and filtered noise. No samples are used. */
const SOUNDS: Record<SoundName, SoundSpec> = {
  keyDown: { channel: 'input', noises: [noise(2600, 1500, 0.018, 0.16)] },
  keyUp: { channel: 'input', noises: [noise(1700, 1100, 0.014, 0.07)] },
  correct: { channel: 'input', tones: [tone('sine', 740, 0.09, 0.12), tone('sine', 1110, 0.12, 0.09, undefined, 0.05)] },
  wrong: { channel: 'input', tones: [tone('triangle', 196, 0.16, 0.2, 130)] },
  step: { channel: 'movement', noises: [noise(420, 160, 0.06, 0.2)] },
  dash: { channel: 'movement', noises: [noise(500, 1400, 0.16, 0.16)] },
  backdash: { channel: 'movement', noises: [noise(1300, 380, 0.17, 0.18)] },
  wave: { channel: 'movement', noises: [noise(300, 900, 0.2, 0.2), noise(420, 160, 0.06, 0.2, 0.14)] },
  uppercut: { channel: 'effects', tones: [tone('sine', 160, 0.18, 0.4, 60)], noises: [noise(900, 200, 0.12, 0.3)] },
  electric: { channel: 'effects', tones: [tone('sine', 180, 0.22, 0.45, 48), tone('sawtooth', 2200, 0.16, 0.05, 300)], noises: [noise(6000, 1800, 0.28, 0.28), noise(4200, 5600, 0.1, 0.18, 0.09)] },
  perfectElectric: {
    channel: 'effects',
    tones: [tone('sine', 180, 0.26, 0.5, 42), tone('sawtooth', 2600, 0.18, 0.05, 260), tone('sine', 988, 0.4, 0.12, undefined, 0.09), tone('sine', 1480, 0.5, 0.1, undefined, 0.16)],
    noises: [noise(7000, 1600, 0.34, 0.3)],
  },
  block: { channel: 'effects', tones: [tone('triangle', 240, 0.09, 0.25, 170)], noises: [noise(1800, 700, 0.07, 0.24)] },
  hit: { channel: 'effects', tones: [tone('sine', 130, 0.14, 0.4, 55)], noises: [noise(700, 180, 0.12, 0.34)] },
  tick: { channel: 'metronome', tones: [tone('triangle', 880, 0.045, 0.22)] },
  accent: { channel: 'metronome', tones: [tone('triangle', 1320, 0.07, 0.34)] },
  soft: { channel: 'metronome', tones: [tone('triangle', 620, 0.04, 0.16)] },
  countdown: { channel: 'metronome', tones: [tone('sine', 660, 0.1, 0.3)] },
  go: { channel: 'metronome', tones: [tone('sine', 1320, 0.22, 0.34)] },
  win: { channel: 'effects', tones: [tone('triangle', 659, 0.14, 0.2), tone('triangle', 880, 0.14, 0.2, undefined, 0.12), tone('triangle', 1318, 0.4, 0.22, undefined, 0.24)] },
  record: { channel: 'effects', tones: [tone('triangle', 784, 0.12, 0.18), tone('triangle', 1175, 0.3, 0.2, undefined, 0.1)] },
}

export class SoundEngine {
  private context: AudioContext | null = null
  private channels = new Map<SoundChannel, GainNode>()
  private noiseBuffer: AudioBuffer | null = null
  private wind: AudioBufferSourceNode | null = null
  private levels: SoundLevels

  constructor(levels: SoundLevels) {
    this.levels = levels
  }

  /** Browsers only allow sound after a key press or click, so call this from one. */
  unlock(): void {
    if (!this.context) {
      if (typeof AudioContext === 'undefined') return
      this.context = new AudioContext({ latencyHint: 'interactive' })
      this.build(this.context)
    }
    if (this.context.state === 'suspended') void this.context.resume()
  }

  setLevels(levels: SoundLevels): void {
    this.levels = levels
    for (const [name, node] of this.channels) node.gain.value = levels[name]
    this.updateWind()
  }

  /** Plays now, or at a moment given in `performance.now()` time. */
  play(name: SoundName, atMs?: number, pan = 0): void {
    const { context } = this
    if (!context || context.state !== 'running') return
    const spec = SOUNDS[name]
    if (this.levels.master === 0 || this.levels[spec.channel] === 0) return
    const wait = atMs === undefined ? 0 : (atMs - performance.now()) / 1000
    const at = context.currentTime + Math.max(0, wait)
    const output = this.outputFor(context, spec.channel, pan)
    for (const item of spec.tones ?? []) this.playTone(context, item, at, output)
    for (const item of spec.noises ?? []) this.playNoise(context, item, at, output)
  }

  dispose(): void {
    void this.context?.close()
    this.context = null
    this.wind = null
    this.channels.clear()
  }

  private build(context: AudioContext): void {
    const master = context.createGain()
    const limiter = context.createDynamicsCompressor()
    master.connect(limiter).connect(context.destination)
    this.channels.set('master', master)
    for (const name of SOUND_CHANNELS) {
      if (name === 'master') continue
      const gain = context.createGain()
      gain.connect(master)
      this.channels.set(name, gain)
    }
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1
    this.noiseBuffer = buffer
    this.setLevels(this.levels)
  }

  private outputFor(context: AudioContext, channel: SoundChannel, pan: number): AudioNode {
    const gain = this.channels.get(channel) as GainNode
    if (pan === 0) return gain
    const panner = context.createStereoPanner()
    panner.pan.value = pan
    panner.connect(gain)
    return panner
  }

  private envelope(context: AudioContext, gain: number, at: number, length: number, output: AudioNode): GainNode {
    const node = context.createGain()
    node.gain.setValueAtTime(0.0001, at)
    node.gain.exponentialRampToValueAtTime(gain, at + 0.004)
    node.gain.exponentialRampToValueAtTime(0.0001, at + length)
    node.connect(output)
    return node
  }

  private playTone(context: AudioContext, spec: ToneSpec, start: number, output: AudioNode): void {
    const at = start + (spec.delay ?? 0)
    const oscillator = context.createOscillator()
    oscillator.type = spec.type
    oscillator.frequency.setValueAtTime(spec.from, at)
    if (spec.to) oscillator.frequency.exponentialRampToValueAtTime(spec.to, at + spec.length)
    oscillator.connect(this.envelope(context, spec.gain, at, spec.length, output))
    oscillator.start(at)
    oscillator.stop(at + spec.length + 0.02)
  }

  private playNoise(context: AudioContext, spec: NoiseSpec, start: number, output: AudioNode): void {
    const at = start + (spec.delay ?? 0)
    const source = context.createBufferSource()
    source.buffer = this.noiseBuffer
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 0.9
    filter.frequency.setValueAtTime(spec.from, at)
    filter.frequency.exponentialRampToValueAtTime(spec.to, at + spec.length)
    source.connect(filter).connect(this.envelope(context, spec.gain, at, spec.length, output))
    source.start(at, Math.random() * 0.5, spec.length + 0.02)
  }

  /** A quiet wind loop for the stage. */
  private updateWind(): void {
    const { context } = this
    if (!context) return
    const isWanted = this.levels.environment > 0 && this.levels.master > 0
    if (isWanted && !this.wind) {
      const source = context.createBufferSource()
      source.buffer = this.noiseBuffer
      source.loop = true
      const filter = context.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 260
      const gain = context.createGain()
      gain.gain.value = 0.12
      source.connect(filter).connect(gain).connect(this.channels.get('environment') as GainNode)
      source.start()
      this.wind = source
    } else if (!isWanted && this.wind) {
      this.wind.stop()
      this.wind = null
    }
  }
}
