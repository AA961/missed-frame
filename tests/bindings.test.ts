import { describe, expect, it } from 'vitest'
import { assignBinding, defaultProfiles, findConflict, keyFor, toAbsolute, type Bindings } from '@/engine/input/bindings'
import { InputRouter } from '@/engine/input/inputRouter'
import { parseSettings, defaultSettings } from '@/stores/settings'

const profile = (id: string): Bindings => structuredClone(defaultProfiles().find((item) => item.id === id)!.bindings)
const press = (router: InputRouter, code: string, t = 0): string[] => router.keyDown(code, t).map((event) => event.input)

describe('key bindings', () => {
  it('maps the default layout on both sides', () => {
    const p1 = new InputRouter(profile('mine'), 'p1')
    const p2 = new InputRouter(profile('mine'), 'p2')
    expect([press(p1, 'KeyA'), press(p1, 'KeyD'), press(p1, 'KeyS'), press(p1, 'KeyI')]).toEqual([['back'], ['fwd'], ['down'], ['2']])
    expect([press(p2, 'KeyA'), press(p2, 'KeyD'), press(p2, 'KeyS'), press(p2, 'KeyI')]).toEqual([['fwd'], ['back'], ['down'], ['2']])
  })

  it.each([
    ['arrows', 'ArrowLeft', 'back'],
    ['arrows', 'KeyS', '2'],
    ['numpad', 'Numpad5', '2'],
    ['numpad', 'KeyD', 'fwd'],
    ['leverless', 'Space', 'up'],
  ])('reads the %s layout: %s is %s', (id, code, input) => {
    expect(press(new InputRouter(profile(id), 'p1'), code)).toEqual([input])
  })

  it('uses a changed key at once and forgets the old one', () => {
    const next = assignBinding(profile('mine'), '2', 'KeyL', 0)
    const router = new InputRouter(next, 'p1')
    expect(press(router, 'KeyL')).toEqual(['2'])
    expect(press(router, 'KeyI')).toEqual([])
    expect(keyFor(next, '2', 'p1')).toBe('L')
  })

  it('finds conflicts and can swap or replace', () => {
    const bindings = profile('mine')
    expect(findConflict(bindings, '1', 'KeyI')).toEqual({ code: 'KeyI', action: '2' })
    const swapped = assignBinding(bindings, '1', 'KeyI', 0, 'swap')
    expect([swapped['1'], swapped['2']]).toEqual([['KeyI'], ['KeyU']])
    const replaced = assignBinding(bindings, '1', 'KeyI', 0, 'replace')
    expect([replaced['1'], replaced['2']]).toEqual([['KeyI'], []])
    expect([bindings['1'], bindings['2']]).toEqual([['KeyU'], ['KeyI']])
  })

  it('does not treat a shortcut and a move on one key as a conflict', () => {
    expect(findConflict(profile('mine'), 'up', 'KeyT')).toBeNull()
  })

  it('presses every button of a combination key and releases them together', () => {
    const router = new InputRouter(assignBinding(profile('mine'), '1+2', 'KeyO', 0), 'p1')
    expect(press(router, 'KeyO')).toEqual(['1', '2'])
    expect(router.keyUp('KeyO', 9).map((event) => [event.input, event.isDown])).toEqual([['1', false], ['2', false]])
  })

  it('holds an input until the last of several keys is up', () => {
    const router = new InputRouter(assignBinding(profile('mine'), 'down', 'ArrowDown', 1), 'p1')
    expect(press(router, 'KeyS')).toEqual(['down'])
    expect(press(router, 'ArrowDown')).toEqual([])
    expect(router.keyUp('KeyS', 5)).toEqual([])
    expect(router.keyUp('ArrowDown', 6).map((event) => event.input)).toEqual(['down'])
  })

  it('names screen directions for each side', () => {
    expect([toAbsolute('back', 'p1'), toAbsolute('back', 'p2')]).toEqual(['left', 'right'])
  })
})

describe('saved settings', () => {
  it('survive a round trip', () => {
    const settings = defaultSettings()
    settings.profiles[0].bindings['2'] = ['KeyL', 'Numpad5']
    settings.side = 'p2'
    settings.routes.kbd = 'traditional'
    const restored = parseSettings(JSON.stringify(settings))
    expect(restored.profiles[0].bindings['2']).toEqual(['KeyL', 'Numpad5'])
    expect([restored.side, restored.routes.kbd]).toEqual(['p2', 'traditional'])
  })

  it('fill gaps and drop values of the wrong kind', () => {
    const restored = parseSettings(JSON.stringify({ version: 1, side: 'p2', speed: 'fast', sound: { master: 0.2 }, profiles: [{ id: 'x', name: 'Old', bindings: { up: ['KeyE'] } }], profileId: 'gone' }))
    expect(restored.speed).toBe(defaultSettings().speed)
    expect(restored.sound).toEqual({ ...defaultSettings().sound, master: 0.2 })
    expect(restored.profileId).toBe('x')
    expect([restored.profiles[0].bindings.up, restored.profiles[0].bindings.down]).toEqual([['KeyE'], ['KeyS']])
  })

  it('upgrade a file without a version', () => {
    expect(parseSettings('{"side":"p2"}')).toMatchObject({ version: 2, side: 'p2' })
  })

  it('start with Korean backdash, no walls, high graphics and the hands in view', () => {
    const usual = defaultSettings()
    expect([usual.techniqueId, usual.stageMode, usual.arena.quality, usual.lab.hasPracticeHands]).toEqual(['kbd', 'endless', 'high', true])
  })

  it('move older settings to the new start once and keep everything else', () => {
    const old = { version: 1, side: 'p2', techniqueId: 'wavedash', stageMode: 'walls', mode: 'challenge', speed: 0.8, arena: { quality: 'medium', stage: 'rooftop' }, lab: { hasPracticeHands: false, keyDeviceId: 'keyboard-60' }, bests: { a: 4 } }
    const next = parseSettings(JSON.stringify(old))
    expect([next.techniqueId, next.stageMode, next.mode, next.arena.quality, next.lab.hasPracticeHands]).toEqual(['kbd', 'endless', 'rhythm', 'high', true])
    expect([next.side, next.speed, next.arena.stage, next.lab.keyDeviceId, next.bests.a]).toEqual(['p2', 0.8, 'rooftop', 'keyboard-60', 4])
    // What the player picks from then on stays.
    Object.assign(next, { techniqueId: 'wavedash', stageMode: 'walls' })
    next.lab.hasPracticeHands = false
    const again = parseSettings(JSON.stringify(next))
    expect([again.techniqueId, again.stageMode, again.lab.hasPracticeHands]).toEqual(['wavedash', 'walls', false])
  })

  it('forget a shown controller that no longer exists', () => {
    const settings = defaultSettings()
    settings.lab.shownDeviceId = 'custom-gone'
    expect(parseSettings(JSON.stringify(settings)).lab.shownDeviceId).toBe('')
    settings.lab.shownDeviceId = 'stick-korean'
    expect(parseSettings(JSON.stringify(settings)).lab.shownDeviceId).toBe('stick-korean')
  })
})
