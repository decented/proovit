/**
 * Farm music engine and the two mute preferences: the scheduler, the
 * WebAudioCues wiring (gesture, mutes, visibility) and save compatibility of
 * the optional musicMuted / effectsMuted fields.
 *
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { WebAudioCues } from '@app/audio/cues'
import { FarmMusic, barSeconds, scheduleBars, createMusicState } from '@app/audio/music'
import { PreferencesStore, defaultPreferences } from '@app/accessibility/prefs'
import type { AccessibilityPreferences } from '@core/types'
import { feel } from '@tuning/index'

class FakeParam {
  value = 0
  calls: { fn: string; args: number[] }[] = []
  private rec(fn: string, args: number[]): this {
    this.calls.push({ fn, args })
    return this
  }
  setValueAtTime(...a: number[]) { return this.rec('setValueAtTime', a) }
  linearRampToValueAtTime(...a: number[]) { return this.rec('linearRamp', a) }
  exponentialRampToValueAtTime(...a: number[]) { return this.rec('expRamp', a) }
  setTargetAtTime(...a: number[]) { return this.rec('setTarget', a) }
  cancelScheduledValues(...a: number[]) { return this.rec('cancel', a) }
}

class FakeNode {
  gain = new FakeParam()
  frequency = new FakeParam()
  type = ''
  connect() { return this }
  disconnect() {}
  start() {}
  stop() {}
}

class FakeCtx {
  state: 'suspended' | 'running' | 'closed' = 'suspended'
  currentTime = 0
  destination = new FakeNode()
  oscillators = 0
  gains: FakeNode[] = []
  createGain() { const n = new FakeNode(); this.gains.push(n); return n }
  createOscillator() { this.oscillators += 1; return new FakeNode() }
  createBiquadFilter() { return new FakeNode() }
  resume() { this.state = 'running'; return Promise.resolve() }
  close() { this.state = 'closed'; return Promise.resolve() }
}

const asCtx = (c: FakeCtx) => c as unknown as BaseAudioContext
const asNode = (n: FakeNode) => n as unknown as AudioNode

describe('FarmMusic scheduler', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('scheduleBars queues notes with no timer and returns the end time', () => {
    const ctx = new FakeCtx()
    let seed = 0
    const rng = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280)
    const end = scheduleBars(asCtx(ctx), asNode(new FakeNode()), 2, 4, rng, { state: createMusicState() })
    expect(end).toBeCloseTo(2 + 4 * barSeconds(), 6)
    expect(ctx.oscillators).toBeGreaterThan(4 * 4)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('queues bars only inside the horizon, from the audio clock', () => {
    const ctx = new FakeCtx()
    ctx.state = 'running'
    const music = new FarmMusic(asCtx(ctx), asNode(new FakeNode()), () => 0.5)
    music.start()
    const first = ctx.oscillators
    expect(first).toBeGreaterThan(0)
    // Time has not moved on the audio clock: waking again queues nothing.
    vi.advanceTimersByTime(1000)
    expect(ctx.oscillators).toBe(first)
    // Move the audio clock to within the horizon of the next bar.
    ctx.currentTime = feel.music.startDelayS + barSeconds() - feel.music.horizonS / 2
    vi.advanceTimersByTime(feel.music.schedulerIntervalMs)
    expect(ctx.oscillators).toBeGreaterThan(first)
    music.dispose()
  })

  it('fades in on start, ducks to the task level, and fades out on stop', () => {
    const ctx = new FakeCtx()
    ctx.state = 'running'
    const music = new FarmMusic(asCtx(ctx), asNode(new FakeNode()), () => 0.5)
    const bus = ctx.gains[0]!
    expect(music.isRunning).toBe(false)
    music.start()
    expect(music.isRunning).toBe(true)
    expect(bus.gain.calls.at(-1)).toEqual({ fn: 'setTarget', args: [1, 0, feel.music.fadeInS / 3] })
    music.setDucked(true)
    expect(bus.gain.calls.at(-1)!.args[0]).toBe(feel.music.taskLevel)
    music.setDucked(false)
    expect(bus.gain.calls.at(-1)!.args[0]).toBe(1)
    music.stop()
    expect(music.isRunning).toBe(false)
    expect(bus.gain.calls.at(-1)!.args[0]).toBe(0)
    // Stopped: the timer is gone and nothing more is queued.
    const n = ctx.oscillators
    ctx.currentTime = 100
    vi.advanceTimersByTime(5000)
    expect(ctx.oscillators).toBe(n)
    music.dispose()
  })

  it('starts at the task level if ducked before it starts', () => {
    const ctx = new FakeCtx()
    ctx.state = 'running'
    const music = new FarmMusic(asCtx(ctx), asNode(new FakeNode()), () => 0.5)
    music.setDucked(true)
    music.start()
    expect(ctx.gains[0]!.gain.calls.at(-1)!.args[0]).toBe(feel.music.taskLevel)
    music.dispose()
  })
})

describe('WebAudioCues music and sound switches', () => {
  let ctx: FakeCtx
  let target: EventTarget

  const prefs = (partial: Partial<AccessibilityPreferences> = {}): AccessibilityPreferences => ({
    ...defaultPreferences(),
    ...partial,
  })

  async function unlocked(p: AccessibilityPreferences, startMusic = true): Promise<WebAudioCues> {
    const cues = new WebAudioCues()
    cues.attachUnlock(target)
    cues.setPreferences(p)
    if (startMusic) cues.startMusic()
    target.dispatchEvent(new Event('pointerdown'))
    await Promise.resolve()
    await Promise.resolve()
    return cues
  }

  beforeEach(() => {
    vi.useFakeTimers()
    ctx = new FakeCtx()
    target = new EventTarget()
    vi.stubGlobal('AudioContext', class { constructor() { return ctx as unknown as object } })
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    delete (document as unknown as Record<string, unknown>).visibilityState
  })

  it('plays no music before the first gesture, then starts after it', async () => {
    const cues = new WebAudioCues()
    cues.attachUnlock(target)
    cues.setPreferences(prefs())
    cues.startMusic()
    expect(cues.musicPlaying).toBe(false)
    target.dispatchEvent(new Event('pointerdown'))
    await Promise.resolve()
    await Promise.resolve()
    expect(cues.musicPlaying).toBe(true)
    cues.dispose()
  })

  it('stays silent when music is muted, everything is muted, or the music volume is 0', async () => {
    for (const p of [{ musicMuted: true }, { muteAll: true }, { musicVolume: 0 }]) {
      ctx = new FakeCtx()
      const cues = await unlocked(prefs(p))
      expect(cues.musicPlaying, JSON.stringify(p)).toBe(false)
      cues.dispose()
    }
  })

  it('follows the preferences as they change, without touching the volume', async () => {
    const cues = await unlocked(prefs())
    expect(cues.musicPlaying).toBe(true)
    cues.setPreferences(prefs({ musicMuted: true, musicVolume: 0.6 }))
    expect(cues.musicPlaying).toBe(false)
    cues.setPreferences(prefs({ musicMuted: false, musicVolume: 0.6 }))
    expect(cues.musicPlaying).toBe(true)
    cues.setPreferences(prefs({ muteAll: true }))
    expect(cues.musicPlaying).toBe(false)
    cues.dispose()
  })

  it('stops when the tab is hidden and restarts when it is visible again', async () => {
    const cues = await unlocked(prefs())
    expect(cues.musicPlaying).toBe(true)
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(cues.musicPlaying).toBe(false)
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(cues.musicPlaying).toBe(true)
    cues.dispose()
    // The listener is gone with the cues.
    document.dispatchEvent(new Event('visibilitychange'))
    expect(cues.musicPlaying).toBe(false)
  })

  it('stopMusic stops and dispose clears the scheduler', async () => {
    const cues = await unlocked(prefs())
    cues.stopMusic()
    expect(cues.musicPlaying).toBe(false)
    cues.setPreferences(prefs())
    expect(cues.musicPlaying).toBe(false)
    cues.dispose()
  })

  it('effectsMuted silences the cues; absent plays them', async () => {
    const cues = await unlocked(prefs(), false)
    const before = ctx.oscillators
    cues.correct()
    expect(ctx.oscillators).toBeGreaterThan(before)

    cues.setPreferences(prefs({ effectsMuted: true }))
    const muted = ctx.oscillators
    cues.correct()
    cues.gentleRetry()
    cues.purchase()
    cues.ui()
    cues.animal('goat-bleat')
    expect(ctx.oscillators).toBe(muted)

    cues.setPreferences(prefs({ effectsMuted: false }))
    cues.correct()
    expect(ctx.oscillators).toBeGreaterThan(muted)
    cues.dispose()
  })

  it('effectsMuted does not stop the music, and musicMuted does not silence the cues', async () => {
    const cues = await unlocked(prefs({ effectsMuted: true }))
    expect(cues.musicPlaying).toBe(true)
    cues.setPreferences(prefs({ musicMuted: true }))
    const n = ctx.oscillators
    cues.correct()
    expect(ctx.oscillators).toBeGreaterThan(n)
    cues.dispose()
  })
})

describe('mute preferences are save-compatible', () => {
  it('are absent from the defaults and read as unmuted', () => {
    const p: AccessibilityPreferences = defaultPreferences()
    expect('musicMuted' in p).toBe(false)
    expect('effectsMuted' in p).toBe(false)
    expect(p.musicMuted ?? false).toBe(false)
    expect(p.effectsMuted ?? false).toBe(false)
  })

  it('load from an old profile unchanged, and keep the volume when muted', () => {
    const old = defaultPreferences()
    const store = new PreferencesStore(old)
    expect(store.get().musicMuted).toBeUndefined()
    store.set({ musicMuted: true })
    expect(store.get().musicMuted).toBe(true)
    expect(store.get().musicVolume).toBe(old.musicVolume)
    store.set({ musicMuted: false, effectsMuted: true })
    expect(store.get().effectsVolume).toBe(old.effectsVolume)
    expect(store.get().effectsMuted).toBe(true)
  })
})
