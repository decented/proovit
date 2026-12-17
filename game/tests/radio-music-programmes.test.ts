/**
 * The moods and the radio's stations (N-84): the pure composers in
 * app/audio/programmes.ts. Every note stays inside its bar and in G major,
 * each programme keeps its tempo, a seed gives the same music, Dance beat
 * really is percussive and the chore mood is sparser than the farm tune.
 */

import { describe, expect, it } from 'vitest'

import { BEATS_PER_BAR, barSeconds, scheduleProgramme, type MusicNote } from '@app/audio/music'
import { PROGRAMME_IDS, programmeFor, type MusicProgrammeId } from '@app/audio/programmes'

function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function compose(id: MusicProgrammeId, bars: number, seed: number): MusicNote[][] {
  const rng = seeded(seed)
  const c = programmeFor(id).composer()
  return Array.from({ length: bars }, (_, i) => c(i, rng))
}

const midiOf = (freq: number): number => Math.round(69 + 12 * Math.log2(freq / 440))
const pcOf = (freq: number): number => ((midiOf(freq) % 12) + 12) % 12
const G_MAJOR = new Set([7, 9, 11, 0, 2, 4, 6])
const pitched = (n: MusicNote): boolean => n.voice !== 'kick' && n.voice !== 'hat'
/** Note onsets that are heard as events: everything but the held pad. */
const onsets = (bars: MusicNote[][]): number => bars.flat().filter((n) => n.voice !== 'pad').length

describe('every programme', () => {
  for (const id of PROGRAMME_IDS) {
    describe(id, () => {
      const p = programmeFor(id)

      it('keeps every note inside its bar, with a sensible level', () => {
        for (const bar of compose(id, 64, 11)) {
          for (const n of bar) {
            expect(n.atBeats).toBeGreaterThanOrEqual(0)
            expect(n.atBeats).toBeLessThan(p.beatsPerBar)
            expect(n.durBeats).toBeGreaterThan(0)
            expect(n.atBeats + n.durBeats).toBeLessThanOrEqual(p.beatsPerBar + 1e-9)
            expect(n.gain).toBeGreaterThan(0)
            expect(n.gain).toBeLessThanOrEqual(1)
          }
        }
      })

      it('stays in G major, and below about 1.4 kHz', () => {
        for (const n of compose(id, 64, 5).flat().filter(pitched)) {
          expect(G_MAJOR.has(pcOf(n.freq)), `${id} ${n.voice} ${n.freq}`).toBe(true)
          expect(n.freq).toBeLessThan(1400)
          expect(n.freq).toBeGreaterThan(80)
        }
      })

      it('is deterministic from a seed, and differs with another', () => {
        expect(compose(id, 32, 7)).toEqual(compose(id, 32, 7))
        expect(compose(id, 32, 7)).not.toEqual(compose(id, 32, 8))
      })

      it('is never silent for long: every eight bars have something in them', () => {
        const bars = compose(id, 64, 3)
        for (let i = 0; i < 64; i += 8) {
          expect(bars.slice(i, i + 8).flat().length).toBeGreaterThan(0)
        }
      })

      it('queues bars at its own tempo', () => {
        const fake = new FakeCtx()
        const end = scheduleProgramme(fake as unknown as BaseAudioContext, new FakeNode() as unknown as AudioNode, 1, 6, seeded(1), p)
        expect(end).toBeCloseTo(1 + 6 * barSeconds(p.bpm, p.beatsPerBar), 6)
        expect(fake.started).toBeGreaterThan(0)
      })
    })
  }
})

describe('tempos', () => {
  it('match the brief', () => {
    expect(programmeFor('farm').bpm).toBe(72)
    const chore = programmeFor('chore').bpm
    expect(chore).toBeGreaterThanOrEqual(56)
    expect(chore).toBeLessThanOrEqual(60)
    const dance = programmeFor('dance').bpm
    expect(dance).toBeGreaterThanOrEqual(118)
    expect(dance).toBeLessThanOrEqual(124)
    const hoedown = programmeFor('hoedown').bpm
    expect(hoedown).toBeGreaterThanOrEqual(100)
    expect(hoedown).toBeLessThanOrEqual(110)
    expect(programmeFor('bedtime').bpm).toBeLessThan(programmeFor('farm').bpm)
    expect(programmeFor('bedtime').beatsPerBar).toBe(3)
  })
})

describe('chore mood', () => {
  it('is sparser than the farm tune (fewer note onsets, no bass)', () => {
    for (const seed of [1, 2, 3]) {
      const farm = onsets(compose('farm', 64, seed))
      const chore = onsets(compose('chore', 64, seed))
      expect(chore, `seed ${seed}`).toBeLessThan(farm * 0.6)
    }
    expect(compose('chore', 64, 4).flat().some((n) => n.voice === 'bass')).toBe(false)
  })

  it('has the farm tune’s chords: the same pad, bar for bar', () => {
    const farm = compose('farm', 16, 9)
    const chore = compose('chore', 16, 9)
    for (let i = 0; i < 16; i++) {
      const pad = (bar: MusicNote[]) => bar.filter((n) => n.voice === 'pad').map((n) => midiOf(n.freq))
      expect(pad(chore[i]!)).toEqual(pad(farm[i]!))
    }
  })

  it('plays at most two notes of tune in a bar', () => {
    for (const bar of compose('chore', 64, 12)) {
      expect(bar.filter((n) => n.voice === 'melody').length).toBeLessThanOrEqual(2)
    }
  })

  it('is slower and quieter than the farm tune', () => {
    const chore = programmeFor('chore')
    const farm = programmeFor('farm')
    expect(chore.bpm).toBeLessThan(farm.bpm)
    const loud = (id: MusicProgrammeId) => {
      const t = programmeFor(id).tone()
      return Math.max(...Object.values(t.voiceGainDb)) + t.trimDb
    }
    expect(loud('chore')).toBeLessThan(loud('farm'))
    expect(chore.tone().padCutoffHz).toBeLessThan(farm.tone().padCutoffHz)
  })
})

describe('chill', () => {
  it('is close to the chore mood: same chords, a held bass, a little more tune', () => {
    const chill = compose('chill', 64, 2)
    const chore = compose('chore', 64, 2)
    expect(chill.every((bar) => bar.filter((n) => n.voice === 'bass').length === 1)).toBe(true)
    const tune = (bars: MusicNote[][]) => bars.flat().filter((n) => n.voice === 'melody').length
    expect(tune(chill)).toBeGreaterThanOrEqual(tune(chore))
  })
})

describe('dance beat', () => {
  it('is percussive: a kick on every beat and hats on every off-beat', () => {
    for (const bar of compose('dance', 16, 4)) {
      const kicks = bar.filter((n) => n.voice === 'kick').map((n) => n.atBeats)
      expect(kicks).toEqual([0, 1, 2, 3])
      const offHats = bar.filter((n) => n.voice === 'hat' && n.atBeats % 1 === 0.5)
      expect(offHats.length).toBe(4)
    }
  })

  it('has a bouncy bass on the off-beats and more onsets than the farm tune', () => {
    for (const bar of compose('dance', 8, 6)) {
      const bass = bar.filter((n) => n.voice === 'bass')
      expect(bass.length).toBe(4)
      expect(bass.every((n) => n.atBeats % 1 === 0.5)).toBe(true)
    }
    expect(onsets(compose('dance', 32, 1))).toBeGreaterThan(onsets(compose('farm', 32, 1)) * 3)
  })
})

describe('hoedown', () => {
  it('is boom-chick: bass on one and three, a plucked chord on two and four', () => {
    for (const bar of compose('hoedown', 16, 8)) {
      expect(bar.filter((n) => n.voice === 'bass').map((n) => n.atBeats)).toEqual([0, 2])
      const chick = bar.filter((n) => n.voice === 'pluck' && Math.floor(n.atBeats) % 2 === 1 && n.atBeats % 1 < 0.1)
      expect(chick.length).toBeGreaterThanOrEqual(6)
    }
  })

  it('is played on plucked strings, not the marimba', () => {
    const voices = new Set(compose('hoedown', 16, 1).flat().map((n) => n.voice))
    expect(voices.has('pluck')).toBe(true)
    expect(voices.has('melody')).toBe(false)
  })
})

describe('bedtime', () => {
  it('is a music box in three: the box plays the chord on each beat and a tune above it', () => {
    for (const bar of compose('bedtime', 16, 3)) {
      const box = bar.filter((n) => n.voice === 'box')
      for (const beat of [0, 1, 2]) expect(box.some((n) => n.atBeats === beat)).toBe(true)
      expect(bar.some((n) => n.voice === 'kick' || n.voice === 'hat' || n.voice === 'bass')).toBe(false)
    }
  })

  it('is slow: no more than four box notes in a bar', () => {
    const tune = compose('bedtime', 32, 2).map((bar) => bar.filter((n) => n.voice === 'box' && n.freq > 700).length)
    expect(Math.max(...tune)).toBeLessThanOrEqual(BEATS_PER_BAR - 1)
  })
})

// ---------------------------------------------------------------------------
// A WebAudio stand-in rich enough for every voice (buffers included).
// ---------------------------------------------------------------------------

class FakeParam {
  value = 0
  setValueAtTime() { return this }
  linearRampToValueAtTime() { return this }
  exponentialRampToValueAtTime() { return this }
  setTargetAtTime() { return this }
  cancelScheduledValues() { return this }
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
  currentTime = 0
  sampleRate = 8000
  started = 0
  createGain() { return new FakeNode() }
  createOscillator() { this.started += 1; return new FakeNode() }
  createBiquadFilter() { return new FakeNode() }
  createBufferSource() { this.started += 1; return new FakeNode() }
  createBuffer(_ch: number, length: number) {
    const data = new Float32Array(length)
    return { getChannelData: () => data, length }
  }
}
