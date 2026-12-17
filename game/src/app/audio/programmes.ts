/**
 * The moods and the radio's stations (N-84). Each is a programme: a tempo, a
 * tone (voices, levels and filters from `feel.music.programmes`) and a pure
 * composer that turns a bar number and an rng into notes, exactly like the
 * farm tune's `composeBar`. Nothing here touches WebAudio; music.ts plays the
 * notes, so every programme is testable, seedable and renders offline.
 *
 *  - farm:    today's farm tune (music.ts), unchanged.
 *  - chore:   the same key and chords, slower, darker and sparse, no bass. It
 *             sits under a chore or a maths game and under speech.
 *  - chill:   the chore mood with a soft held bass and a little more tune.
 *  - dance:   about 120 bpm, a soft kick, hats and a bouncy bass.
 *  - hoedown: plucked banjo-like rolls over a boom-chick bass.
 *  - bedtime: a slow music-box lullaby in three time.
 */

import type { RadioStationId } from '@core/types'
import { feel } from '@tuning/index'
import {
  CHORDS,
  FARM_PROGRAMME,
  PENTATONIC_MIDI,
  bassRootMidi,
  chordForBar,
  farmTone,
  fold,
  midiToFreq,
  padMidi,
  type BarComposer,
  type Chord,
  type MusicNote,
  type Programme,
  type Tone,
} from './music'

/** Everything the player can play: the two moods and the five stations. */
export type MusicProgrammeId = 'farm' | 'chore' | RadioStationId

export const PROGRAMME_IDS: readonly MusicProgrammeId[] = ['farm', 'chore', 'dance', 'chill', 'hoedown', 'bedtime']

export function isProgrammeId(v: unknown): v is MusicProgrammeId {
  return typeof v === 'string' && (PROGRAMME_IDS as readonly string[]).includes(v)
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

const mod = (n: number, m: number): number => ((n % m) + m) % m

/** Indices into `scale` (MIDI notes) whose pitch class belongs to the chord. */
function chordToneIndices(scale: readonly number[], chord: { pcs: readonly number[] }): number[] {
  const out: number[] = []
  scale.forEach((m, i) => {
    if (chord.pcs.includes(mod(m, 12))) out.push(i)
  })
  return out
}

/** A chord tone, biased towards the one nearest the last note. */
function nearTone(tones: readonly number[], last: number, rng: () => number): number {
  const sorted = [...tones].sort((a, b) => Math.abs(a - last) - Math.abs(b - last) || a - b)
  const r = rng()
  return sorted[Math.min(sorted.length - 1, Math.floor(r * r * sorted.length))] as number
}

/** One scale step up or down from `idx`, staying in the scale. */
function stepFrom(idx: number, size: number, rng: () => number): number {
  const dir = rng() < 0.5 ? -1 : 1
  let next = idx + dir
  if (next < 0 || next >= size) next = idx - dir
  return Math.max(0, Math.min(size - 1, next))
}

function note(midi: number, atBeats: number, durBeats: number, voice: MusicNote['voice'], gain: number): MusicNote {
  return { freq: midiToFreq(midi), atBeats, durBeats, voice, gain }
}

// ---------------------------------------------------------------------------
// Chore mood and Chill
// ---------------------------------------------------------------------------

export interface ChoreComposerOptions {
  /** Chance that a whole four-bar phrase has no tune. */
  restPhraseChance: number
  /** Chill adds a soft bass held under each bar; the chore mood has none. */
  heldBass: boolean
}

/**
 * The farm tune slowed to a walk: the same sixteen-bar chords on a darker
 * pad, and at most two notes of tune in a bar, often fewer. Phrases still
 * breathe in fours and end on one long note.
 */
export function createChoreComposer(opts: ChoreComposerOptions): BarComposer {
  let phrase = Number.NaN
  let rest = false
  let last = 2
  return (bar, rng) => {
    const notes: MusicNote[] = []
    const pos = mod(bar, 4)
    const ph = Math.floor(bar / 4)
    if (ph !== phrase) {
      phrase = ph
      // The opening phrase always has its tune, so a chore never starts on
      // a bare pad that could be mistaken for silence.
      const r = rng()
      rest = ph !== 0 && r < opts.restPhraseChance
    }
    for (const m of padMidi(bar)) notes.push(note(m, 0, 4, 'pad', 1))
    if (opts.heldBass) notes.push(note(bassRootMidi(bar), 0, 4, 'bass', 0.8))
    if (rest) return notes

    const tones = chordToneIndices(PENTATONIC_MIDI, chordForBar(bar))
    const n = PENTATONIC_MIDI.length
    const play = (idx: number, at: number, dur: number, gain: number): void => {
      last = idx
      notes.push(note(PENTATONIC_MIDI[idx] as number, at, dur, 'melody', gain))
    }
    const first = nearTone(tones, last, rng)
    switch (pos) {
      case 0:
        play(first, 0, 2, 0.85)
        if (rng() < 0.45) play(stepFrom(first, n, rng), 2, 2, 0.65)
        break
      case 1:
        // The second bar often just listens.
        if (rng() < 0.5) play(first, 1, 3, 0.7)
        break
      case 2:
        play(first, 0, 2, 0.8)
        if (rng() < 0.3) play(stepFrom(first, n, rng), 2, 2, 0.6)
        break
      default:
        play(first, 0, 4, 0.8)
    }
    return notes
  }
}

// ---------------------------------------------------------------------------
// Dance beat
// ---------------------------------------------------------------------------

const DANCE_CYCLE: readonly string[] = ['G', 'Em', 'C', 'D']

/**
 * Four on the floor, hats on the off-beats (and a few soft sixteenths), a
 * bass bouncing on the "and"s, and a short riff that keeps for a phrase.
 */
export function createDanceComposer(): BarComposer {
  let phrase = Number.NaN
  let riff: { slot: number; degree: number }[] = []
  return (bar, rng) => {
    const notes: MusicNote[] = []
    const chord = CHORDS[DANCE_CYCLE[mod(bar, 4)] as string] as Chord
    const ph = Math.floor(bar / 4)
    if (ph !== phrase) {
      phrase = ph
      // Four or five eighth-note slots, always including the downbeat.
      // Drawn from the slots still free, so even a stuck rng cannot loop.
      const free = [1, 2, 3, 4, 5, 6, 7]
      const slots = [0]
      const count = 4 + (rng() < 0.5 ? 1 : 0)
      while (slots.length < count) {
        const i = Math.min(free.length - 1, Math.floor(rng() * free.length))
        slots.push(free.splice(i, 1)[0] as number)
      }
      riff = slots.sort((a, b) => a - b).map((slot) => ({ slot, degree: Math.floor(rng() * 3) }))
    }

    for (let beat = 0; beat < 4; beat++) {
      notes.push({ freq: 0, atBeats: beat, durBeats: 0.5, voice: 'kick', gain: 1 })
      notes.push({ freq: 0, atBeats: beat + 0.5, durBeats: 0.25, voice: 'hat', gain: 0.9 })
      if (rng() < 0.35) notes.push({ freq: 0, atBeats: beat + 0.75, durBeats: 0.25, voice: 'hat', gain: 0.4 })
    }

    // The bass bounces: root on the "and" of each beat, up an octave on two and four.
    const root = fold(chord.rootPc, 43, 55)
    for (let beat = 0; beat < 4; beat++) {
      const up = beat % 2 === 1
      notes.push(note(up ? root + 12 : root, beat + 0.5, 0.4, 'bass', up ? 0.75 : 0.95))
    }

    for (const pc of chord.pcs) notes.push(note(fold(pc, 55, 67), 0, 4, 'pad', 0.8))

    // The riff: chord tones by degree, so it follows the chords. The last
    // bar of a phrase plays only its first half.
    const tones = chordToneIndices(PENTATONIC_MIDI, chord)
    const half = mod(bar, 4) === 3
    for (const { slot, degree } of riff) {
      if (half && slot >= 4) continue
      const idx = tones[Math.min(degree, tones.length - 1)] as number
      notes.push(note(PENTATONIC_MIDI[idx] as number, slot / 2, 0.5, 'melody', slot === 0 ? 0.9 : 0.7))
    }
    return notes
  }
}

// ---------------------------------------------------------------------------
// Hoedown
// ---------------------------------------------------------------------------

const HOEDOWN_CYCLE: readonly string[] = ['G', 'C', 'G', 'D', 'G', 'C', 'D', 'G']

/** Banjo rolls: which chord tone (low, middle, high) each eighth plays. */
const ROLLS: readonly (readonly number[])[] = [
  [0, 1, 2, 0, 1, 2, 0, 1], // forward
  [2, 1, 0, 2, 1, 0, 2, 1], // backward
  [0, 2, 1, 2, 0, 2, 1, 2], // alternating
]

/** The banjo's own pentatonic run, G4 to G5, for the odd fill. */
const RUN_MIDI: readonly number[] = [67, 69, 71, 74, 76, 79]

/**
 * Boom-chick: the bass on one and three (root, then the fifth), a plucked
 * chord on two and four, and a banjo rolling through the chord in eighths.
 */
export function createHoedownComposer(): BarComposer {
  let phrase = Number.NaN
  let roll = ROLLS[0] as readonly number[]
  return (bar, rng) => {
    const notes: MusicNote[] = []
    const chord = CHORDS[HOEDOWN_CYCLE[mod(bar, 8)] as string] as Chord
    const ph = Math.floor(bar / 4)
    if (ph !== phrase) {
      phrase = ph
      roll = ROLLS[Math.floor(rng() * ROLLS.length) % ROLLS.length] as readonly number[]
    }

    const root = fold(chord.rootPc, 43, 55)
    let fifth = root + 7
    if (fifth > 55) fifth -= 12
    notes.push(note(root, 0, 0.9, 'bass', 1))
    notes.push(note(fifth, 2, 0.9, 'bass', 0.85))

    // The "chick": a quick strum of the chord, low to high.
    for (const beat of [1, 3]) {
      ;[...chord.pcs]
        .map((pc) => fold(pc, 55, 67))
        .sort((a, b) => a - b)
        .forEach((m, i) => notes.push(note(m, beat + i * 0.04, 0.45, 'pluck', 0.42)))
    }

    const tones = chord.pcs.map((pc) => fold(pc, 67, 79)).sort((a, b) => a - b)
    const end = mod(bar, 8) === 7
    const fill = !end && rng() < 0.25
    for (let slot = 0; slot < 8; slot++) {
      const at = slot / 2
      if (end && slot >= 4) {
        // The phrase ends on a held root.
        if (slot === 4) notes.push(note(fold(chord.rootPc, 67, 79), 2, 2, 'pluck', 0.85))
        continue
      }
      const midi =
        fill && slot >= 4 ? (RUN_MIDI[slot - 2] as number) : (tones[roll[slot] as number] as number)
      notes.push(note(midi, at, Math.min(1, 4 - at), 'pluck', slot % 2 === 0 ? 0.85 : 0.6))
    }
    return notes
  }
}

// ---------------------------------------------------------------------------
// Bedtime
// ---------------------------------------------------------------------------

const BEDTIME_CYCLE: readonly string[] = ['G', 'C', 'G', 'D', 'G', 'C', 'D', 'G']
/** The music box's tune: the pentatonic an octave up, G5 to E6. */
const BOX_MIDI: readonly number[] = PENTATONIC_MIDI.map((m) => m + 12)
/** Rhythms for a bar of three: [start, length] in beats. */
const LULL_CELLS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 1], [1, 1], [2, 1]],
  [[0, 2], [2, 1]],
  [[0, 1], [1, 2]],
]
export const BEDTIME_BEATS = 3

/**
 * A lullaby in three: the box plays the chord low (root, third, fifth, one
 * to a beat) under a simple tune that moves by step and ends each four-bar
 * phrase on one long note. A very soft pad underneath.
 */
export function createBedtimeComposer(): BarComposer {
  let phrase = Number.NaN
  let cells: [number, number] = [0, 1]
  let last = 2
  return (bar, rng) => {
    const notes: MusicNote[] = []
    const chord = CHORDS[BEDTIME_CYCLE[mod(bar, 8)] as string] as Chord
    const pos = mod(bar, 4)
    const ph = Math.floor(bar / 4)
    if (ph !== phrase) {
      phrase = ph
      const a = Math.floor(rng() * LULL_CELLS.length) % LULL_CELLS.length
      cells = [a, (a + 1 + Math.floor(rng() * (LULL_CELLS.length - 1))) % LULL_CELLS.length]
    }

    for (const pc of chord.pcs) notes.push(note(fold(pc, 55, 67), 0, BEDTIME_BEATS, 'pad', 1))
    const [rootPc, thirdPc, fifthPc] = chord.pcs
    notes.push(note(fold(rootPc, 55, 67), 0, 1, 'box', 0.55))
    notes.push(note(fold(thirdPc, 60, 72), 1, 1, 'box', 0.35))
    notes.push(note(fold(fifthPc, 60, 72), 2, 1, 'box', 0.35))

    const tones = chordToneIndices(BOX_MIDI, chord)
    const n = BOX_MIDI.length
    if (pos === 3) {
      last = nearTone(tones, last, rng)
      notes.push(note(BOX_MIDI[last] as number, 0, BEDTIME_BEATS, 'box', 0.85))
      return notes
    }
    const cell = LULL_CELLS[pos === 1 ? cells[1] : cells[0]] as (typeof LULL_CELLS)[number]
    let idx = nearTone(tones, last, rng)
    cell.forEach(([at, dur], i) => {
      if (i > 0) idx = stepFrom(idx, n, rng)
      notes.push(note(BOX_MIDI[idx] as number, at, dur, 'box', i === 0 ? 0.85 : 0.65))
    })
    last = idx
    return notes
  }
}

// ---------------------------------------------------------------------------
// The programme table
// ---------------------------------------------------------------------------

type ProgrammeKey = keyof typeof feel.music.programmes

interface ProgrammeTuning extends Partial<Omit<Tone, 'voiceGainDb'>> {
  bpm: number
  beatsPerBar: number
  trimDb: number
  voiceGainDb: Tone['voiceGainDb']
  restPhraseChance?: number
}

function tuningFor(key: ProgrammeKey): ProgrammeTuning {
  return feel.music.programmes[key] as unknown as ProgrammeTuning
}

/**
 * The farm tune's tone with this programme's overrides. Its voice levels
 * replace the farm's outright, so a voice it does not name stays silent.
 */
function toneFor(key: ProgrammeKey): Tone {
  const { bpm: _bpm, beatsPerBar: _beats, restPhraseChance: _rest, ...over } = tuningFor(key)
  return { ...farmTone(), ...over }
}

function programme(key: ProgrammeKey, composer: () => BarComposer): Programme {
  return {
    id: key,
    get bpm() {
      return tuningFor(key).bpm
    },
    get beatsPerBar() {
      return tuningFor(key).beatsPerBar
    },
    tone: () => toneFor(key),
    composer,
  }
}

const TABLE: Record<MusicProgrammeId, Programme> = {
  farm: FARM_PROGRAMME,
  chore: programme('chore', () =>
    createChoreComposer({ restPhraseChance: tuningFor('chore').restPhraseChance ?? 0.4, heldBass: false }),
  ),
  chill: programme('chill', () =>
    createChoreComposer({ restPhraseChance: tuningFor('chill').restPhraseChance ?? 0.15, heldBass: true }),
  ),
  dance: programme('dance', createDanceComposer),
  hoedown: programme('hoedown', createHoedownComposer),
  bedtime: programme('bedtime', createBedtimeComposer),
}

export function programmeFor(id: MusicProgrammeId): Programme {
  return TABLE[id]
}
