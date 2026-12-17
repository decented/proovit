/**
 * Farm music composer — the pure half of app/audio/music.ts. A seeded rng
 * gives identical music; every note stays in the tune's key, range and bar.
 */

import { describe, expect, it } from 'vitest'

import {
  BEATS_PER_BAR,
  CHORD_CYCLE,
  PENTATONIC_FREQS,
  chordForBar,
  composeBar,
  createMusicState,
  type MusicNote,
} from '@app/audio/music'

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

function compose(bars: number, seed: number, restPhraseChance?: number): MusicNote[][] {
  const rng = seeded(seed)
  const state = createMusicState(restPhraseChance === undefined ? {} : { restPhraseChance })
  return Array.from({ length: bars }, (_, i) => composeBar(i, state, rng))
}

const midiOf = (freq: number): number => Math.round(69 + 12 * Math.log2(freq / 440))
const pcOf = (freq: number): number => ((midiOf(freq) % 12) + 12) % 12
const melody = (bar: MusicNote[]): MusicNote[] => bar.filter((n) => n.voice === 'melody')

describe('farm music composer', () => {
  it('follows the sixteen-bar G major chord cycle', () => {
    expect(CHORD_CYCLE).toEqual([
      'G', 'Em', 'C', 'D', 'G', 'Bm', 'C', 'G', 'C', 'G', 'C', 'D', 'Em', 'C', 'D', 'G',
    ])
    expect(chordForBar(0).name).toBe('G')
    expect(chordForBar(16).name).toBe('G')
    expect(chordForBar(17).name).toBe('Em')
  })

  it('gives identical output for the same seed and different output for another', () => {
    expect(compose(64, 7)).toEqual(compose(64, 7))
    expect(compose(64, 7)).not.toEqual(compose(64, 8))
  })

  it('keeps every melody note in G major pentatonic between G4 and E5, at most four a bar', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const bar of compose(64, seed)) {
        const m = melody(bar)
        expect(m.length).toBeLessThanOrEqual(4)
        for (const n of m) {
          expect(PENTATONIC_FREQS.some((f) => Math.abs(f - n.freq) < 1e-6)).toBe(true)
          expect(n.freq).toBeGreaterThanOrEqual(392 - 0.01) // G4
          expect(n.freq).toBeLessThanOrEqual(659.26 + 0.01) // E5
          expect(n.freq).toBeLessThan(700)
        }
      }
    }
  })

  it('keeps every note inside its bar', () => {
    for (const bar of compose(64, 11)) {
      for (const n of bar) {
        expect(n.atBeats).toBeGreaterThanOrEqual(0)
        expect(n.atBeats).toBeLessThan(BEATS_PER_BAR)
        expect(n.atBeats + n.durBeats).toBeLessThanOrEqual(BEATS_PER_BAR)
        expect(n.gain).toBeGreaterThan(0)
        expect(n.gain).toBeLessThanOrEqual(1)
      }
    }
  })

  it('plays the chord on the pad and the chord root in the bass', () => {
    compose(64, 3).forEach((bar, i) => {
      const chord = chordForBar(i)
      const pad = bar.filter((n) => n.voice === 'pad')
      expect(pad).toHaveLength(3)
      expect(new Set(pad.map((n) => pcOf(n.freq)))).toEqual(new Set(chord.pcs))
      for (const n of pad) {
        const midi = midiOf(n.freq)
        expect(midi).toBeGreaterThanOrEqual(52)
        expect(midi).toBeLessThanOrEqual(64)
      }
      const bass = bar.filter((n) => n.voice === 'bass')
      expect(bass.length === 1 || bass.length === 2).toBe(true)
      const first = bass.find((n) => n.atBeats === 0)!
      expect(pcOf(first.freq)).toBe(chord.rootPc)
      for (const n of bass) {
        expect(midiOf(n.freq)).toBeGreaterThanOrEqual(43) // G2
        expect(midiOf(n.freq)).toBeLessThanOrEqual(52) // E3
      }
    })
  })

  it('makes every phrase a rest when the chance is 1, and never when it is 0', () => {
    for (const bar of compose(64, 5, 1)) expect(melody(bar)).toHaveLength(0)
    for (const bar of compose(64, 5, 0)) expect(melody(bar).length).toBeGreaterThan(0)
    // Rests take the melody only: pad and bass are still there.
    for (const bar of compose(8, 5, 1)) {
      expect(bar.some((n) => n.voice === 'pad')).toBe(true)
      expect(bar.some((n) => n.voice === 'bass')).toBe(true)
    }
  })

  it('leaves some phrases without melody at the default chance', () => {
    const bars = compose(256, 9)
    const restPhrases = Array.from({ length: 64 }, (_, p) => bars.slice(p * 4, p * 4 + 4)).filter((b) =>
      b.every((bar) => melody(bar).length === 0),
    )
    expect(restPhrases.length).toBeGreaterThan(0)
    expect(restPhrases.length).toBeLessThan(64)
  })

  it('shapes a phrase: chord tone on beat one, bar three reuses bar one rhythm, bar four one long note', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const bars = compose(32, seed, 0)
      for (let p = 0; p < 8; p++) {
        const phrase = bars.slice(p * 4, p * 4 + 4)
        phrase.forEach((bar, k) => {
          const m = melody(bar)
          const first = m.find((n) => n.atBeats === 0)!
          expect(first).toBeDefined()
          expect(chordForBar(p * 4 + k).pcs).toContain(pcOf(first.freq))
        })
        const rhythm = (bar: MusicNote[]) => melody(bar).map((n) => [n.atBeats, n.durBeats])
        expect(rhythm(phrase[2]!)).toEqual(rhythm(phrase[0]!))
        expect(melody(phrase[3]!)).toHaveLength(1)
        expect(melody(phrase[3]!)[0]!.durBeats).toBeGreaterThan(1)
      }
    }
  })
})
