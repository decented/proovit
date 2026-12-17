/**
 * The music's wiring (N-84): which programme plays where (musicPlan), the
 * radio through the evening, the director's crossfade and speech dip, the
 * cues remembering a programme set before the first gesture, and the music
 * switch in the minigame shell.
 *
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { WebAudioCues } from '@app/audio/cues'
import { MusicDirector } from '@app/audio/director'
import {
  DEFAULT_RADIO,
  createRadioTuner,
  planMusic,
  readMusicForce,
  readRadioChoice,
  tunerAtPhase,
  tunerPick,
  type MusicSituation,
} from '@app/audio/musicPlan'
import { isProgrammeId } from '@app/audio/programmes'
import { defaultPreferences } from '@app/accessibility/prefs'
import type { ValidatedTaskInstance } from '@core/types'
import type { MinigameHost } from '@ui/minigames/contract'
import { createMinigameShell } from '@ui/minigames/shared/overlay-shell'
import { createRadio } from '@ui/overlays/radio'
import { feel } from '@tuning/index'

const farm = (over: Partial<MusicSituation> = {}): MusicSituation => ({
  radioShown: false,
  radio: DEFAULT_RADIO,
  phase: 'day',
  holder: 'farm',
  ...over,
})

describe('planMusic: which programme plays where', () => {
  it('plays the farm tune on the farm with jobs to do', () => {
    expect(planMusic(farm())).toEqual({ programme: 'farm', silenced: false })
  })

  it('moves to the chore mood when a chore with the switch opens, and back when it closes', () => {
    expect(planMusic(farm({ holder: 'task' }))).toEqual({ programme: 'chore', silenced: false })
    expect(planMusic(farm({ holder: 'farm' }))).toEqual({ programme: 'farm', silenced: false })
  })

  it('falls silent under anything with no switch, as before (N-37)', () => {
    expect(planMusic(farm({ holder: 'silent' }))).toEqual({ programme: 'farm', silenced: true })
    expect(planMusic(farm({ holder: 'silent', radioShown: true, radio: 'dance' }))).toEqual({ programme: 'dance', silenced: true })
  })

  it('ignores the radio until it is out, then plays its station instead of the farm tune', () => {
    expect(planMusic(farm({ radio: 'hoedown' })).programme).toBe('farm')
    expect(planMusic(farm({ radioShown: true, radio: 'hoedown' })).programme).toBe('hoedown')
    expect(planMusic(farm({ radioShown: true, radio: 'farm' })).programme).toBe('farm')
  })

  it('is quiet with the radio off, under a game too', () => {
    expect(planMusic(farm({ radioShown: true, radio: 'off' })).programme).toBeNull()
    expect(planMusic(farm({ radioShown: true, radio: 'off', holder: 'task' })).programme).toBeNull()
  })

  it('dips any station to the chore mood under a game', () => {
    expect(planMusic(farm({ radioShown: true, radio: 'dance', holder: 'task' })).programme).toBe('chore')
  })

  it('is silent at night, whatever else is going on', () => {
    for (const holder of ['farm', 'task', 'silent'] as const) {
      expect(planMusic(farm({ phase: 'night', holder, radioShown: true, radio: 'dance' })).programme).toBeNull()
    }
    expect(planMusic(farm({ phase: 'night', force: 'dance' })).programme).toBeNull()
  })

  it('lets a dev audition force a programme, but not under a no-switch screen', () => {
    expect(planMusic(farm({ force: 'hoedown', holder: 'task' }))).toEqual({ programme: 'hoedown', silenced: false })
    expect(planMusic(farm({ force: 'hoedown', holder: 'silent' })).silenced).toBe(true)
    expect(readMusicForce('?music=bedtime', isProgrammeId)).toBe('bedtime')
    expect(readMusicForce('?music=loud', isProgrammeId)).toBeNull()
    expect(readMusicForce('', isProgrammeId)).toBeNull()
  })
})

describe('the radio choice and the evening', () => {
  it('reads an old profile (no field) or an unknown id as the farm tune; Off stays Off', () => {
    expect(readRadioChoice(undefined)).toBe('farm')
    expect(readRadioChoice('polka')).toBe('farm')
    expect(readRadioChoice(3)).toBe('farm')
    expect(readRadioChoice('off')).toBe('off')
    expect(readRadioChoice('chill')).toBe('chill')
  })

  it('turns to Bedtime once when the sunset begins, without changing the saved choice', () => {
    let t = createRadioTuner('dance')
    t = tunerAtPhase(t, 'day')
    expect(t.live).toBe('dance')
    t = tunerAtPhase(t, 'sunset')
    expect(t).toMatchObject({ live: 'bedtime', chosen: 'dance' })
    // The child picks something else during the sunset: it holds.
    t = tunerPick(t, 'hoedown')
    t = tunerAtPhase(t, 'sunset')
    expect(t).toMatchObject({ live: 'hoedown', chosen: 'hoedown' })
  })

  it('starts on Bedtime when a session opens mid-sunset', () => {
    expect(tunerAtPhase(createRadioTuner('farm'), 'sunset').live).toBe('bedtime')
  })

  it('leaves Off off at sunset', () => {
    expect(tunerAtPhase(createRadioTuner('off'), 'sunset').live).toBe('off')
  })

  it('with no limit there is no sunset, so the station just plays', () => {
    let t = createRadioTuner('chill')
    for (let i = 0; i < 5; i++) t = tunerAtPhase(t, 'day')
    expect(t.live).toBe('chill')
  })

  it('puts the music out at night from the goodnight card on', () => {
    const t = tunerAtPhase(tunerAtPhase(createRadioTuner('dance'), 'sunset'), 'night')
    expect(planMusic(farm({ radioShown: true, radio: t.live, phase: 'night' })).programme).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// The director, on a WebAudio stand-in
// ---------------------------------------------------------------------------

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
  playbackRate = new FakeParam()
  type = ''
  buffer: unknown = null
  connect() { return this }
  disconnect() {}
  start() {}
  stop() {}
}

class FakeCtx {
  state: 'suspended' | 'running' | 'closed' = 'suspended'
  currentTime = 0
  sampleRate = 8000
  destination = new FakeNode()
  started = 0
  gains: FakeNode[] = []
  createGain() { const n = new FakeNode(); this.gains.push(n); return n }
  createOscillator() { this.started += 1; return new FakeNode() }
  createBiquadFilter() { return new FakeNode() }
  createBufferSource() { this.started += 1; return new FakeNode() }
  createBuffer(_c: number, length: number) { const d = new Float32Array(length); return { getChannelData: () => d, length } }
  resume() { this.state = 'running'; return Promise.resolve() }
  close() { this.state = 'closed'; return Promise.resolve() }
}

const lastTarget = (n: FakeNode): number | undefined =>
  n.gain.calls.filter((c) => c.fn === 'setTarget').at(-1)?.args[0]

describe('MusicDirector', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  function director() {
    const ctx = new FakeCtx()
    ctx.state = 'running'
    const d = new MusicDirector(ctx as unknown as BaseAudioContext, new FakeNode() as unknown as AudioNode, () => 0.5)
    const stage = ctx.gains[0]!
    return { ctx, d, stage }
  }

  it('crossfades: the old programme fades over the crossfade while it keeps playing, then stops', () => {
    const { ctx, d } = director()
    d.setAudible(true)
    expect(d.playing).toBe(true)
    const farmBus = ctx.gains[1]!
    d.setProgramme('chore')
    const choreBus = ctx.gains.find((g, i) => i > 1 && g.gain.calls.some((c) => c.fn === 'setTarget' && c.args[0] === 1))!
    expect(lastTarget(farmBus)).toBe(0)
    expect(farmBus.gain.calls.at(-1)!.args[2]).toBeCloseTo(feel.music.crossfadeS / 3)
    expect(lastTarget(choreBus)).toBe(1)
    expect(d.programme).toBe('chore')
    expect(d.playing).toBe(true)
    // The outgoing bars keep coming during the fade…
    const before = ctx.started
    ctx.currentTime = 5
    vi.advanceTimersByTime(feel.music.schedulerIntervalMs)
    expect(ctx.started).toBeGreaterThan(before)
    // …and stop once it is over.
    vi.advanceTimersByTime(feel.music.crossfadeS * 1500)
    const after = ctx.started
    ctx.currentTime = 40
    d.setProgramme(null)
    vi.advanceTimersByTime(feel.music.crossfadeS * 1500 + 500)
    ctx.currentTime = 80
    vi.advanceTimersByTime(1000)
    expect(ctx.started).toBeLessThanOrEqual(after + 40)
    expect(d.playing).toBe(false)
    d.dispose()
  })

  it('survives quick changes of mind and ends on the last one', () => {
    const { d } = director()
    d.setAudible(true)
    for (const id of ['dance', 'hoedown', 'farm', 'bedtime', 'farm'] as const) d.setProgramme(id)
    expect(d.programme).toBe('farm')
    expect(d.playing).toBe(true)
    vi.advanceTimersByTime(10_000)
    expect(d.playing).toBe(true)
    d.dispose()
  })

  it('dips under speech and comes back after; falls silent where there is no switch', () => {
    const { d, stage } = director()
    d.setAudible(true)
    d.setSpeaking(true)
    expect(lastTarget(stage)).toBe(feel.music.speechLevel)
    d.setSpeaking(false)
    expect(lastTarget(stage)).toBe(1)
    d.setSilenced(true)
    expect(lastTarget(stage)).toBe(feel.music.taskLevel)
    d.setSpeaking(true)
    expect(lastTarget(stage)).toBe(feel.music.taskLevel)
    d.dispose()
  })

  it('plays nothing for a null programme, and nothing at all while not audible', () => {
    const { d } = director()
    d.setProgramme(null)
    d.setAudible(true)
    expect(d.playing).toBe(false)
    d.setProgramme('dance')
    expect(d.playing).toBe(true)
    d.setAudible(false)
    expect(d.playing).toBe(false)
    d.dispose()
  })
})

describe('WebAudioCues and the programme', () => {
  let ctx: FakeCtx
  const target = new EventTarget()
  beforeEach(() => {
    vi.useFakeTimers()
    ctx = new FakeCtx()
    vi.stubGlobal('AudioContext', class { constructor() { return ctx as unknown as object } })
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    delete (document as unknown as Record<string, unknown>).visibilityState
  })

  it('remembers a programme set before the first gesture, and Off is not playing', async () => {
    const cues = new WebAudioCues()
    cues.attachUnlock(target)
    cues.setPreferences(defaultPreferences())
    cues.setMusicProgramme(null)
    cues.startMusic()
    target.dispatchEvent(new Event('pointerdown'))
    await Promise.resolve()
    await Promise.resolve()
    expect(cues.musicPlaying).toBe(false)
    cues.setMusicProgramme('bedtime')
    expect(cues.musicPlaying).toBe(true)
    // The global music switch still rules every programme.
    cues.setPreferences({ ...defaultPreferences(), musicMuted: true })
    expect(cues.musicPlaying).toBe(false)
    cues.dispose()
  })
})

// ---------------------------------------------------------------------------
// The music switch in the minigame shell
// ---------------------------------------------------------------------------

const task = {
  instanceId: 't:1', templateId: 'feed-share-equal', templateVersion: '1', generatorBuild: 'test', seed: 1,
  intent: { cueItemId: 'x#story', atomId: 'x', familyId: 'f', promptForm: 'story', targetRepresentation: 'animal-manipulative', stage: 'M1', purpose: 'due', schedulerReason: 'test', selectionReasonCodes: [], predictedRecall: null, previousIntervalSeconds: null, contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false },
  locale: 'en-GB', variables: { total: 6, recipients: 2, each: 3 }, canonicalExpression: '6 / 2', canonicalAnswer: 3,
  acceptedEquivalents: ['3'], representation: 'animal-manipulative', symbolicAlongside: false, unknownSlot: 'each',
  promptTextKey: 'minigame.sharing.prompt.each', promptSlots: {}, scenarioBinding: { itemKind: 'scoop', onScreenCounts: {} },
  minigameId: 'equal-sharing', demands: { motor: 1 }, interactionDemand: 'drag', difficultyBand: 1,
  predictedDifficulty: { value: 0.4, se: 1, provisional: true }, contextFamily: 'feeding-share', contentHash: 'h',
} as unknown as ValidatedTaskInstance

function shellWith(music?: MinigameHost['music']) {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const noop = () => undefined
  const host = {
    root,
    audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop },
    cues: new Proxy({}, { get: () => noop }),
    t: (key: string) => key,
    reducedMotion: true,
    tapToPlace: false,
    ...(music ? { music } : {}),
  } as unknown as MinigameHost
  const shell = createMinigameShell({
    task, host,
    cb: { onCommit: noop, onErrorClassified: noop, onHintRequested: noop, onExit: noop, onDecline: noop },
    commitKey: 'minigame.sharing.commit', promptKey: 'minigame.sharing.prompt.each',
  })
  return { root, shell }
}

describe('the music switch in the shell chores and games share', () => {
  it('is absent without a music switch on the host', () => {
    const { root, shell } = shellWith()
    expect(root.querySelector('.mg-music')).toBeNull()
    shell.destroy()
  })

  it('sits in the prompt bar, flips the music and shows its state like the HUD button', () => {
    let muted = false
    const { root, shell } = shellWith({ muted: () => muted, toggle: () => { muted = !muted } })
    const btn = root.querySelector<HTMLButtonElement>('.mg-prompt .mg-music')!
    expect(btn).not.toBeNull()
    expect(btn.getAttribute('aria-pressed')).toBe('false')
    expect(btn.getAttribute('aria-label')).toBe('hud.music.turnOff')
    btn.click()
    expect(muted).toBe(true)
    expect(btn.getAttribute('aria-pressed')).toBe('true')
    expect(btn.getAttribute('aria-label')).toBe('hud.music.turnOn')
    expect(btn.querySelector('svg')).not.toBeNull()
    shell.destroy()
  })
})

// ---------------------------------------------------------------------------
// The radio dialogue
// ---------------------------------------------------------------------------

describe('the radio dialogue', () => {
  const audio = { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: () => undefined, attachHoldToHear: () => undefined }

  it('offers five stations and Off, shows the one playing, and picks freely', () => {
    const picked: string[] = []
    const radio = createRadio({ audio, live: 'farm', sunset: false, onPick: (c) => picked.push(c), onClose: () => undefined })
    const buttons = [...radio.el.querySelectorAll<HTMLButtonElement>('.la-radio__station')]
    expect(buttons.length).toBe(6)
    expect(buttons.filter((b) => b.getAttribute('aria-pressed') === 'true').length).toBe(1)
    buttons[1]!.click()
    buttons[5]!.click()
    expect(picked).toEqual(['dance', 'off'])
    expect(radio.el.querySelector<HTMLElement>('.la-radio__sunset')!.hidden).toBe(true)
    radio.setStation('bedtime', true)
    expect(radio.el.querySelector<HTMLElement>('.la-radio__sunset')!.hidden).toBe(false)
    expect(buttons[4]!.getAttribute('aria-pressed')).toBe('true')
    // Nothing on it looks like a timer or a price.
    expect(radio.el.textContent ?? '').not.toMatch(/\d+\s*(s|sec|min)|£|coins?/i)
    radio.destroy()
  })
})

describe('every minigame view mounts inside the shared shell', () => {
  it('so every chore and maths game carries the music switch', async () => {
    const { readdirSync, readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const dir = join(process.cwd(), 'src/ui/minigames/views')
    const views = readdirSync(dir).filter((f) => f.endsWith('.ts'))
    expect(views.length).toBeGreaterThan(10)
    for (const f of views) {
      expect(readFileSync(join(dir, f), 'utf8'), f).toMatch(/createMinigameShell\(/)
    }
  })
})

describe('a station comes back from its first bar', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('makes a fresh player for a mood that had fully stopped, but keeps the farm tune going', () => {
    const ctx = new FakeCtx()
    ctx.state = 'running'
    const d = new MusicDirector(ctx as unknown as BaseAudioContext, new FakeNode() as unknown as AudioNode, () => 0.5)
    d.setAudible(true)
    d.setProgramme('chore')
    vi.advanceTimersByTime(feel.music.crossfadeS * 2000)
    const gainsBefore = ctx.gains.length
    d.setProgramme('farm')
    vi.advanceTimersByTime(feel.music.crossfadeS * 2000)
    d.setProgramme('chore')
    // A new chore player means a new bus.
    expect(ctx.gains.length).toBeGreaterThan(gainsBefore + 1)
    expect(d.playing).toBe(true)
    d.dispose()
  })
})
