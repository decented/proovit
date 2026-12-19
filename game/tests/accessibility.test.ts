/**
 * Accessibility service tests — chooseAccessRoute evidence gating and
 * cooldowns (brief D4/D5/D14.4), icon-registry completeness for the
 * shared COMMON list, preference defaults (reduced-motion media query).
 */

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AccessibilityPreferences, AccessObservation } from '@core/types'
import {
  chooseAccessRoute,
  declineOffer,
  meetsEvidenceMinimums,
  type AccessRouteContext,
} from '@app/accessibility/accessRoute'
import { hasIcon, ICON_IDS, iconSvg } from '@app/accessibility/icons'
import { defaultPreferences } from '@app/accessibility/prefs'
import { InputAdapter, resolveControlMode } from '@app/accessibility/inputAdapter'
import { WebAudioCues } from '@app/audio/cues'
import { feel, learning } from '@tuning/index'

const DAY_MS = 86_400_000

it('retries sound on the next gesture and handles leaving during the pending unlock', async () => {
  let rejectPending!: (err: Error) => void
  const resume = vi.fn()
    .mockRejectedValueOnce(new Error('Gesture refused'))
    .mockImplementationOnce(() => new Promise<void>((_, reject) => { rejectPending = reject }))
  vi.stubGlobal('AudioContext', class {
    state = 'suspended'
    resume = resume
    createGain() { return {gain:{}, connect() {}} }
    async close() { this.state = 'closed'; rejectPending(new Error('Closed before resume completed')) }
  })
  try {
    const target = new EventTarget()
    const cues = new WebAudioCues()
    cues.attachUnlock(target)
    target.dispatchEvent(new Event('keydown'))
    await Promise.resolve()
    target.dispatchEvent(new Event('pointerdown'))
    cues.dispose()
    await Promise.resolve()
    target.dispatchEvent(new Event('keydown'))
    expect(resume).toHaveBeenCalledTimes(2)
  } finally {
    vi.unstubAllGlobals()
  }
})

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function prefsFixture(partial: Partial<AccessibilityPreferences> = {}): AccessibilityPreferences {
  return { ...defaultPreferences(), reducedMotion: false, ...partial }
}

function observation(partial: Partial<AccessObservation> = {}): AccessObservation {
  return {
    probability: 0.6,
    confidence: 0.75,
    evidenceCount: 6,
    distinctTasks: learning.accessibility.accessEvidenceMinTasks,
    distinctOccasions: learning.accessibility.accessEvidenceMinOccasions,
    lastUpdatedDay: 10,
    ...partial,
  }
}

function ctxFixture(partial: Partial<AccessRouteContext> = {}): AccessRouteContext {
  return {
    nowUtcMs: 1_700_000_000_000,
    declinedUntilUtc: {},
    recentDragCancellations: learning.accessibility.dragNearMissOfferThreshold,
    recentInstructionReplays: learning.accessibility.replayOfferThreshold,
    ...partial,
  }
}

const dragDemand = { motor: 2 as const }

// ---------------------------------------------------------------------------
// chooseAccessRoute — evidence gating
// ---------------------------------------------------------------------------

describe('chooseAccessRoute evidence gating', () => {
  it('offers tap-to-place only when evidence minimums are met', () => {
    const route = chooseAccessRoute(
      dragDemand,
      prefsFixture(),
      { drag: observation() },
      ctxFixture(),
    )
    expect(route.offers.map((o) => o.id)).toContain('tapToPlace')
  })

  it('never offers below the distinct-task minimum', () => {
    const route = chooseAccessRoute(
      dragDemand,
      prefsFixture(),
      {
        drag: observation({
          distinctTasks: learning.accessibility.accessEvidenceMinTasks - 1,
        }),
      },
      ctxFixture(),
    )
    expect(route.offers).toEqual([])
  })

  it('never offers below the distinct-occasion minimum', () => {
    const route = chooseAccessRoute(
      dragDemand,
      prefsFixture(),
      {
        drag: observation({
          distinctOccasions: learning.accessibility.accessEvidenceMinOccasions - 1,
        }),
      },
      ctxFixture(),
    )
    expect(route.offers).toEqual([])
  })

  it('never offers from observations alone without the recent-trouble threshold', () => {
    const route = chooseAccessRoute(
      dragDemand,
      prefsFixture(),
      { drag: observation() },
      ctxFixture({
        recentDragCancellations: learning.accessibility.dragNearMissOfferThreshold - 1,
        recentInstructionReplays: 0,
      }),
    )
    expect(route.offers).toEqual([])
  })

  it('never offers with no observations at all (single events trigger nothing)', () => {
    const route = chooseAccessRoute(dragDemand, prefsFixture(), {}, ctxFixture())
    expect(route.offers).toEqual([])
  })

  it('does not offer tap-to-place when the task has no meaningful motor demand', () => {
    const route = chooseAccessRoute(
      { motor: 1 },
      prefsFixture(),
      { drag: observation() },
      ctxFixture({ recentInstructionReplays: 0 }),
    )
    expect(route.offers).toEqual([])
  })

  it('offers a demonstration after repeated instruction replays with evidence', () => {
    const route = chooseAccessRoute(
      {},
      prefsFixture(),
      { spokenInstruction: observation() },
      ctxFixture({ recentDragCancellations: 0 }),
    )
    expect(route.offers.map((o) => o.id)).toEqual(['showDemonstration'])
    expect(route.offerDemonstration).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// chooseAccessRoute — cooldown and explicit preferences
// ---------------------------------------------------------------------------

describe('chooseAccessRoute cooldown and preference precedence', () => {
  it('respects the decline cooldown', () => {
    const now = 1_700_000_000_000
    const declined = declineOffer({}, 'tapToPlace', now)
    const during = chooseAccessRoute(
      dragDemand,
      prefsFixture(),
      { drag: observation() },
      ctxFixture({ nowUtcMs: now + DAY_MS, declinedUntilUtc: declined }),
    )
    expect(during.offers.map((o) => o.id)).not.toContain('tapToPlace')

    const after = chooseAccessRoute(
      dragDemand,
      prefsFixture(),
      { drag: observation() },
      ctxFixture({
        nowUtcMs: now + (learning.accessibility.offerCooldownDays + 1) * DAY_MS,
        declinedUntilUtc: declined,
      }),
    )
    expect(after.offers.map((o) => o.id)).toContain('tapToPlace')
  })

  it('explicit preference wins: tap-to-place already on is never re-offered', () => {
    const route = chooseAccessRoute(
      dragDemand,
      prefsFixture({ tapToPlace: true }),
      { drag: observation() },
      ctxFixture(),
    )
    expect(route.inputMode).toBe('tapToPlace')
    expect(route.offers.map((o) => o.id)).not.toContain('tapToPlace')
    expect(route.adaptationReasonsActive).toContain('explicitPreference')
  })

  it('keyboardMouse preference routes input to keyboard', () => {
    const route = chooseAccessRoute(
      dragDemand,
      prefsFixture({ inputMode: 'keyboardMouse' }),
      {},
      ctxFixture(),
    )
    expect(route.inputMode).toBe('keyboard')
  })

  it('speech/caption/reduced-motion routing follows explicit preferences', () => {
    const route = chooseAccessRoute(
      {},
      prefsFixture({ instructionSpeech: false, captions: true, reducedMotion: true, muteAll: false }),
      {},
      ctxFixture(),
    )
    expect(route.useSpeech).toBe(false)
    expect(route.useCaptions).toBe(true)
    expect(route.reducedMotion).toBe(true)
  })

  it('muteAll silences speech regardless of the speech preference', () => {
    const route = chooseAccessRoute({}, prefsFixture({ muteAll: true }), {}, ctxFixture())
    expect(route.useSpeech).toBe(false)
  })
})

describe('meetsEvidenceMinimums', () => {
  it('is false for undefined observations', () => {
    expect(meetsEvidenceMinimums(undefined)).toBe(false)
  })
  it('is true exactly at the minimums', () => {
    expect(meetsEvidenceMinimums(observation())).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Icon registry
// ---------------------------------------------------------------------------

/** The fixed shared COMMON icon list. */
const COMMON_ICON_LIST = [
  'arrow-right', 'arrow-left', 'swap', 'check', 'cross-soft', 'moon', 'lantern', 'sound',
  'expand', 'coin', 'star', 'pause', 'menu', 'play', 'gear', 'parent-lock', 'feed-bucket',
  'water-drop', 'broom', 'egg', 'goat', 'rabbit', 'chicken', 'duck', 'guinea-pig', 'sheep', 'donkey', 'shop',
  'catalogue', 'wardrobe', 'home', 'hand', 'walk', 'gate', 'box', 'plus', 'minus',
  'undo', 'exit', 'replay', 'sun', 'sunrise', 'sunset', 'basket', 'bag', 'sparkle',
  'heart', 'tick-circle', 'joystick', 'keyboard', 'touch', 'book', 'note',
]

describe('icon registry', () => {
  it('covers every id in the COMMON list', () => {
    for (const id of COMMON_ICON_LIST) {
      expect(hasIcon(id), `missing icon: ${id}`).toBe(true)
    }
    expect(ICON_IDS.length).toBe(COMMON_ICON_LIST.length)
  })

  it('renders single-colour stroke SVG markup for known ids', () => {
    for (const id of COMMON_ICON_LIST) {
      const svg = iconSvg(id)
      expect(svg).toContain('<svg')
      expect(svg).toContain('currentColor')
      expect(svg).toContain('aria-hidden="true"')
    }
  })

  it('falls back to a neutral circle for unknown ids instead of failing', () => {
    const svg = iconSvg('not-an-icon')
    expect(svg).toContain('<circle')
  })
})

// ---------------------------------------------------------------------------
// Preference defaults
// ---------------------------------------------------------------------------

describe('preference defaults', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('defaults reducedMotion from the prefers-reduced-motion media query', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
    }))
    expect(defaultPreferences().reducedMotion).toBe(true)
  })

  it('defaults reducedMotion off when the media query does not match', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    expect(defaultPreferences().reducedMotion).toBe(false)
  })

  it('defaults reducedMotion off where matchMedia does not exist', () => {
    expect(defaultPreferences().reducedMotion).toBe(false)
  })

  it('takes volume defaults from feel.sound and safe universal defaults', () => {
    const prefs = defaultPreferences()
    expect(prefs.instructionSpeech).toBe(true)
    expect(prefs.captions).toBe(true)
    expect(prefs.textScale).toBe(1.0)
    expect(prefs.tapToPlace).toBe(false)
    expect(prefs.inputMode).toBe('auto')
    expect(prefs.musicVolume).toBe(feel.sound.musicDefault)
    expect(prefs.effectsVolume).toBe(feel.sound.effectsDefault)
    expect(prefs.speechVolume).toBe(feel.sound.speechDefault)
  })
})

// ---------------------------------------------------------------------------
// Control-mode resolution
// ---------------------------------------------------------------------------

describe('InputAdapter control-mode wiring (the Control Mode setting is consumed)', () => {
  it('auto mode follows live pointer evidence and notifies listeners', () => {
    const adapter = new InputAdapter()
    const seen: string[] = []
    adapter.onControlModeChange((m) => seen.push(m))
    adapter.notePointerType('touch')
    expect(adapter.controlMode).toBe('touch')
    adapter.notePointerType('mouse')
    expect(adapter.controlMode).toBe('keyboardMouse')
    expect(seen).toEqual(['touch', 'keyboardMouse'])
  })

  it('a manual mode beats pointer evidence until the setting returns to auto', () => {
    const adapter = new InputAdapter()
    adapter.setPreference('keyboardMouse')
    adapter.notePointerType('touch')
    expect(adapter.controlMode).toBe('keyboardMouse')
    adapter.setPreference('auto')
    expect(adapter.controlMode).toBe('touch') // last pointer evidence resumes
  })

  it('keyboard use in auto mode implies keyboardMouse affordances', () => {
    const adapter = new InputAdapter()
    adapter.notePointerType('touch')
    adapter.noteKeyboardUse()
    expect(adapter.controlMode).toBe('keyboardMouse')
  })
})

describe('resolveControlMode', () => {
  it('manual override wins over pointer evidence', () => {
    expect(resolveControlMode('touch', 'mouse')).toBe('touch')
    expect(resolveControlMode('keyboardMouse', 'touch')).toBe('keyboardMouse')
  })
  it('auto resolves from the last pointer type', () => {
    expect(resolveControlMode('auto', 'touch')).toBe('touch')
    expect(resolveControlMode('auto', 'mouse')).toBe('keyboardMouse')
    expect(resolveControlMode('auto', null)).toBe('keyboardMouse')
  })
})
