/**
 * Farm music — quiet, slow, generated (style guide §4; decisions.md A-6,
 * N-37 and N-84: fully synthesised like the cues, no recorded assets).
 *
 * Three parts:
 *  - a pure composer (`composeBar`) that turns a bar number, a little state
 *    and an rng into notes. No WebAudio, so it is testable and seedable;
 *  - the voices (`scheduleNote`): each note becomes a few oscillators (or a
 *    short generated buffer) on any BaseAudioContext, live or offline;
 *  - a player (`MusicPlayer`, `FarmMusic`) that queues bars against the audio
 *    clock, plus `scheduleBars`/`scheduleProgramme` for offline rendering.
 *
 * The farm tune: G major, 4/4, a sixteen-bar chord cycle. A held pad, a soft
 * bass and a sparse marimba-ish melody in the G major pentatonic. The other
 * moods and the radio's stations (programmes.ts) are composed the same way
 * and played by the same voices. Every level and time constant lives in
 * `feel.music`.
 */

import { feel } from '@tuning/index'

// ---------------------------------------------------------------------------
// Composer (pure)
// ---------------------------------------------------------------------------

/**
 * The farm tune uses the first three. The radio adds a soft kick and hats
 * (Dance beat), a plucked string (Hoedown) and a music-box tine (Bedtime).
 */
export type MusicVoice = 'pad' | 'bass' | 'melody' | 'kick' | 'hat' | 'pluck' | 'box'

export interface MusicNote {
  /** Hz. */
  freq: number
  /** Start, in beats from the start of the bar (0 to < beats in the bar). */
  atBeats: number
  /** Length, in beats. `atBeats + durBeats` never passes the end of the bar. */
  durBeats: number
  voice: MusicVoice
  /** Relative level within the voice, 0..1. The voice's dB level is applied by the scheduler. */
  gain: number
}

export const BEATS_PER_BAR = 4

export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

/** A pitch class placed in [low, highExclusive) as a MIDI note. */
export function fold(pc: number, low: number, highExclusive: number): number {
  let m = pc % 12
  while (m < low) m += 12
  while (m >= highExclusive) m -= 12
  return m
}

export interface Chord {
  name: string
  /** Pitch class of the root, 0 = C. */
  rootPc: number
  /** Root, third, fifth as pitch classes. */
  pcs: readonly [number, number, number]
}

export const CHORDS: Record<string, Chord> = {
  G: { name: 'G', rootPc: 7, pcs: [7, 11, 2] },
  Em: { name: 'Em', rootPc: 4, pcs: [4, 7, 11] },
  C: { name: 'C', rootPc: 0, pcs: [0, 4, 7] },
  D: { name: 'D', rootPc: 2, pcs: [2, 6, 9] },
  Bm: { name: 'Bm', rootPc: 11, pcs: [11, 2, 6] },
}

/** Sixteen bars: G Em C D | G Bm C G | C G C D | Em C D G. */
export const CHORD_CYCLE: readonly string[] = [
  'G', 'Em', 'C', 'D',
  'G', 'Bm', 'C', 'G',
  'C', 'G', 'C', 'D',
  'Em', 'C', 'D', 'G',
]

export function chordForBar(barIndex: number): { name: string; rootPc: number; pcs: readonly number[] } {
  const n = CHORD_CYCLE.length
  const name = CHORD_CYCLE[((barIndex % n) + n) % n] as string
  return CHORDS[name] as Chord
}

/** G major pentatonic, G4 to E5 (nothing above about 660 Hz). */
export const PENTATONIC_MIDI: readonly number[] = [67, 69, 71, 74, 76]
export const PENTATONIC_FREQS: readonly number[] = PENTATONIC_MIDI.map(midiToFreq)

/** The pad sits in E3 to D4 or so: each chord tone folded into this window. */
const PAD_LOW = 52
const PAD_HIGH = 64
/** The bass lives between G2 and E3. */
const BASS_LOW = 43
const BASS_HIGH = 52

/** Pitches the pad plays for a bar (MIDI), lowest first. */
export function padMidi(barIndex: number): number[] {
  return chordForBar(barIndex)
    .pcs.map((pc) => fold(pc, PAD_LOW, PAD_HIGH))
    .sort((a, b) => a - b)
}

export function bassRootMidi(barIndex: number): number {
  return fold(chordForBar(barIndex).rootPc, BASS_LOW, BASS_HIGH + 1)
}

/** The fifth below or above the root, if it stays in the bass range; else null. */
function bassFifthMidi(barIndex: number): number | null {
  const root = bassRootMidi(barIndex)
  let fifth = root + 7
  if (fifth > BASS_HIGH) fifth -= 12
  return fifth >= BASS_LOW && fifth <= BASS_HIGH ? fifth : null
}

/** Rhythm cells: [start, length] pairs in beats. At most four notes; all start on beat one. */
const CELLS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 2], [2, 2]],
  [[0, 1], [1, 1], [2, 2]],
  [[0, 1.5], [1.5, 0.5], [2, 2]],
  [[0, 2], [2, 1], [3, 1]],
  [[0, 1], [2, 1], [3, 1]],
  [[0, 3], [3, 1]],
  [[0, 1], [1, 1], [2, 1], [3, 1]],
]

/** How long the closing note of a phrase rings, in beats. */
const LONG_NOTE_BEATS = 3

export interface MusicState {
  /** Chance that a whole four-bar phrase has no melody. */
  restPhraseChance: number
  /** Phrase (four bars) the state currently describes; -1 before the first bar. */
  phrase: number
  /** This phrase carries no melody. */
  rest: boolean
  /** Rhythm cells for bars one and two of this phrase (bar three reuses the first). */
  cells: [number, number]
  /** Pentatonic index of the last melody note (pitch memory across bars). */
  lastIdx: number
  /** Pitches of bar one, so bar three can differ. */
  firstBarPitches: number[]
}

export function createMusicState(opts: { restPhraseChance?: number } = {}): MusicState {
  return {
    restPhraseChance: opts.restPhraseChance ?? feel.music.restPhraseChance,
    phrase: -1,
    rest: false,
    cells: [0, 1],
    lastIdx: 2,
    firstBarPitches: [],
  }
}

/** Pentatonic indices whose pitch class belongs to the chord. */
function chordToneIndices(barIndex: number): number[] {
  const pcs = chordForBar(barIndex).pcs
  const out: number[] = []
  PENTATONIC_MIDI.forEach((m, i) => {
    if (pcs.includes(m % 12)) out.push(i)
  })
  return out
}

function pickCell(rng: () => number, not?: number): number {
  let i = Math.floor(rng() * CELLS.length) % CELLS.length
  if (not !== undefined && i === not) i = (i + 1 + Math.floor(rng() * (CELLS.length - 1))) % CELLS.length
  return i
}

/** A chord tone, biased towards the one nearest the last note. */
function pickChordTone(tones: number[], last: number, rng: () => number): number {
  const sorted = [...tones].sort((a, b) => Math.abs(a - last) - Math.abs(b - last) || a - b)
  const r = rng()
  return sorted[Math.min(sorted.length - 1, Math.floor(r * r * sorted.length))] as number
}

function stepFrom(idx: number, rng: () => number): number {
  const repeat = rng() < feel.music.melodyRepeatChance
  const dir = rng() < 0.5 ? -1 : 1
  const size = rng() < feel.music.melodyLeapChance ? 2 : 1
  if (repeat) return idx
  let next = idx + dir * size
  if (next < 0 || next >= PENTATONIC_MIDI.length) next = idx - dir * size
  return Math.max(0, Math.min(PENTATONIC_MIDI.length - 1, next))
}

function barPitches(count: number, tones: number[], state: MusicState, rng: () => number): number[] {
  const out: number[] = []
  let idx = pickChordTone(tones, state.lastIdx, rng)
  out.push(idx)
  for (let i = 1; i < count; i++) {
    idx = stepFrom(idx, rng)
    out.push(idx)
  }
  return out
}

function sameSequence(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

/**
 * The notes of one bar. Call with consecutive bar numbers; the state carries
 * the phrase plan. Uses only `rng`, so a seeded rng gives the same music and
 * `Math.random` never repeats exactly.
 */
export function composeBar(barIndex: number, state: MusicState, rng: () => number): MusicNote[] {
  const notes: MusicNote[] = []
  const pos = ((barIndex % 4) + 4) % 4
  const phrase = Math.floor(barIndex / 4)

  // Plan the phrase: rest or not, and the two rhythm cells.
  if (pos === 0 || state.phrase !== phrase) {
    state.phrase = phrase
    state.rest = rng() < state.restPhraseChance
    const first = pickCell(rng)
    state.cells = [first, pickCell(rng, first)]
    state.firstBarPitches = []
  }

  // Pad: one sustained chord per bar.
  for (const m of padMidi(barIndex)) {
    notes.push({ freq: midiToFreq(m), atBeats: 0, durBeats: BEATS_PER_BAR, voice: 'pad', gain: 1 })
  }

  // Bass: the root on beat one, sometimes the fifth on beat three.
  const withFifth = rng() < feel.music.bassFifthChance
  const fifth = withFifth ? bassFifthMidi(barIndex) : null
  const rootMidi = bassRootMidi(barIndex)
  if (fifth === null) {
    notes.push({ freq: midiToFreq(rootMidi), atBeats: 0, durBeats: BEATS_PER_BAR - 0.25, voice: 'bass', gain: 1 })
  } else {
    notes.push({ freq: midiToFreq(rootMidi), atBeats: 0, durBeats: 2, voice: 'bass', gain: 1 })
    notes.push({ freq: midiToFreq(fifth), atBeats: 2, durBeats: 2, voice: 'bass', gain: 0.8 })
  }

  // Melody.
  if (!state.rest) {
    const tones = chordToneIndices(barIndex)
    if (pos === 3) {
      const idx = pickChordTone(tones, state.lastIdx, rng)
      state.lastIdx = idx
      notes.push({
        freq: PENTATONIC_FREQS[idx] as number,
        atBeats: 0,
        durBeats: LONG_NOTE_BEATS,
        voice: 'melody',
        gain: 0.85,
      })
    } else {
      const cell = CELLS[pos === 1 ? state.cells[1] : state.cells[0]] as (typeof CELLS)[number]
      let pitches = barPitches(cell.length, tones, state, rng)
      if (pos === 2) {
        // Same rhythm as bar one, new pitches.
        for (let tries = 0; tries < 4 && sameSequence(pitches, state.firstBarPitches); tries++) {
          pitches = barPitches(cell.length, tones, state, rng)
        }
      }
      if (pos === 0) state.firstBarPitches = pitches
      state.lastIdx = pitches[pitches.length - 1] as number
      cell.forEach(([at, dur], i) => {
        const strong = at === 0
        notes.push({
          freq: PENTATONIC_FREQS[pitches[i] as number] as number,
          atBeats: at,
          durBeats: dur,
          voice: 'melody',
          gain: (strong ? 0.8 : 0.6) + 0.2 * rng(),
        })
      })
    }
  }
  return notes
}


// ---------------------------------------------------------------------------
// Voices (synthesis)
// ---------------------------------------------------------------------------

/**
 * How a programme's voices sound: levels, envelopes and filters. The farm
 * tune's values are `feel.music` itself; the other programmes override a few
 * (programmes.ts). Read when each bar is queued, so a tuning change is heard
 * at the next bar.
 */
export interface Tone {
  /** Per-voice level in dB, before the trim and the music channel volume. A voice with no level is silent. */
  voiceGainDb: Partial<Record<MusicVoice, number>>
  /** Whole-programme level in dB: evens out loudness between programmes. */
  trimDb: number
  padAttackS: number
  padReleaseS: number
  padCutoffHz: number
  padDetuneCents: number
  bassAttackS: number
  bassReleaseS: number
  bassCutoffHz: number
  melodyAttackS: number
  melodyDecayS: readonly [number, number]
  melodyPartialGain: number
  kickStartHz: number
  kickEndHz: number
  kickDecayS: number
  hatCutoffHz: number
  hatDecayS: number
  pluckCutoffHz: number
  /** Loss per pass of the plucked string: lower dies away faster. */
  pluckLoss: number
  /** Longest a plucked note can ring, seconds. */
  pluckRingS: number
  boxDecayS: number
}

/** The farm tune's tone: the registry as it stands. */
export function farmTone(): Tone {
  const m = feel.music
  return {
    voiceGainDb: m.voiceGainDb,
    trimDb: m.trimDb,
    padAttackS: m.padAttackS,
    padReleaseS: m.padReleaseS,
    padCutoffHz: m.padCutoffHz,
    padDetuneCents: m.padDetuneCents,
    bassAttackS: m.bassAttackS,
    bassReleaseS: m.bassReleaseS,
    bassCutoffHz: m.bassCutoffHz,
    melodyAttackS: m.melodyAttackS,
    melodyDecayS: m.melodyDecayS,
    melodyPartialGain: m.melodyPartialGain,
    kickStartHz: m.kickStartHz,
    kickEndHz: m.kickEndHz,
    kickDecayS: m.kickDecayS,
    hatCutoffHz: m.hatCutoffHz,
    hatDecayS: m.hatDecayS,
    pluckCutoffHz: m.pluckCutoffHz,
    pluckLoss: m.pluckLoss,
    pluckRingS: m.pluckRingS,
    boxDecayS: m.boxDecayS,
  }
}

function dbToLinear(db: number): number {
  return 10 ** (db / 20)
}

/** Seconds in one beat / one bar at the tuned tempo. */
export function beatSeconds(bpm: number = feel.music.bpm): number {
  return 60 / bpm
}

export function barSeconds(bpm: number = feel.music.bpm, beatsPerBar: number = BEATS_PER_BAR): number {
  return beatsPerBar * beatSeconds(bpm)
}

function osc(ctx: BaseAudioContext, type: OscillatorType, freq: number): OscillatorNode {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.value = freq
  return o
}

/** A cheap seeded generator, so generated buffers are the same every run. */
function lcg(seed: number): () => number {
  let a = Math.floor(seed) >>> 0 || 1
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0
    return a / 4294967296
  }
}

// Generated buffers are made once per context (hats' noise, each plucked
// pitch) and only by the programmes that use them, so the farm tune never
// needs more of a context than oscillators, gains and filters.
const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>()
const pluckBuffers = new WeakMap<BaseAudioContext, Map<string, PluckString>>()

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseBuffers.get(ctx)
  if (!buf) {
    const length = Math.ceil(ctx.sampleRate * 0.5)
    buf = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buf.getChannelData(0)
    const rand = lcg(0x5eed)
    for (let i = 0; i < length; i++) data[i] = rand() * 2 - 1
    noiseBuffers.set(ctx, buf)
  }
  return buf
}

/**
 * A plucked string by Karplus-Strong, worked out into a buffer: a burst of
 * noise round a loop one period long, averaged on each pass so the bright
 * edge dies first, as a banjo's does. Computed here rather than as a delay
 * feedback loop, because a loop inside the audio graph cannot be shorter than
 * one render block and so cannot tune above about 350 Hz.
 */
interface PluckString {
  buffer: AudioBuffer
  /** Playback rate that corrects the whole-sample loop to the exact pitch. */
  rate: number
}

function pluckBuffer(ctx: BaseAudioContext, freq: number, loss: number, ringS: number): PluckString {
  let cache = pluckBuffers.get(ctx)
  if (!cache) {
    cache = new Map()
    pluckBuffers.set(ctx, cache)
  }
  const key = `${freq.toFixed(2)}:${loss}:${ringS}`
  const hit = cache.get(key)
  if (hit) return hit
  const sr = ctx.sampleRate
  // The averaging adds half a sample of delay, so the loop is half a sample shorter.
  const period = Math.max(2, Math.round(sr / freq - 0.5))
  const length = Math.ceil(sr * ringS)
  const buf = ctx.createBuffer(1, length, sr)
  const y = buf.getChannelData(0)
  const rand = lcg(Math.round(freq * 100))
  // A slightly smoothed burst: less hiss in the attack, still a clear twang.
  let prev = 0
  for (let i = 0; i < period && i < length; i++) {
    const r = rand() * 2 - 1
    y[i] = 0.6 * r + 0.4 * prev
    prev = r
  }
  for (let i = period; i < length; i++) {
    y[i] = loss * 0.5 * ((y[i - period] as number) + (y[i - period - 1] ?? 0))
  }
  // Fade the last few milliseconds so a note never ends in a click.
  const tail = Math.min(length, Math.round(sr * 0.01))
  for (let i = 0; i < tail; i++) y[length - 1 - i] = (y[length - 1 - i] as number) * (i / tail)
  // The loop sounds at sr / (period + 0.5); nudge the playback rate to the asked pitch.
  const made = { buffer: buf, rate: freq / (sr / (period + 0.5)) }
  cache.set(key, made)
  return made
}

/** Queue one note against the context clock. */
function scheduleNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  n: MusicNote,
  barStart: number,
  beatSec: number,
  tone: Tone,
): void {
  const levelDb = tone.voiceGainDb[n.voice]
  if (levelDb === undefined) return
  const start = barStart + n.atBeats * beatSec
  const dur = n.durBeats * beatSec
  const peak = dbToLinear(levelDb + tone.trimDb) * n.gain

  const env = ctx.createGain()
  env.gain.setValueAtTime(0, start)
  env.connect(out)

  switch (n.voice) {
    case 'pad':
      return padVoice(ctx, env, n.freq, start, dur, peak, tone)
    case 'bass':
      return bassVoice(ctx, env, n.freq, start, dur, peak, tone)
    case 'melody':
      return marimbaVoice(ctx, env, n.freq, start, dur, peak, tone)
    case 'kick':
      return kickVoice(ctx, env, start, peak, tone)
    case 'hat':
      return hatVoice(ctx, env, start, peak, tone)
    case 'pluck':
      return pluckVoice(ctx, env, n.freq, start, dur, peak, tone)
    case 'box':
      return boxVoice(ctx, env, n.freq, start, peak, tone)
  }
}

/** Two slightly detuned partials, slow swell, long release. */
function padVoice(ctx: BaseAudioContext, env: GainNode, freq: number, start: number, dur: number, peak: number, t: Tone): void {
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = t.padCutoffHz
  lp.connect(env)
  const end = start + dur
  env.gain.setTargetAtTime(peak, start, t.padAttackS / 3)
  env.gain.setTargetAtTime(0, end, t.padReleaseS / 3)
  const cents = t.padDetuneCents
  const a = osc(ctx, 'sine', freq * 2 ** (cents / 1200))
  const b = osc(ctx, 'triangle', freq * 2 ** (-cents / 1200))
  const half = ctx.createGain()
  half.gain.value = 0.5
  half.connect(lp)
  a.connect(half)
  b.connect(half)
  for (const o of [a, b]) {
    o.start(start)
    o.stop(end + t.padReleaseS * 2)
  }
}

/** A round sine with a little triangle edge, low-passed. */
function bassVoice(ctx: BaseAudioContext, env: GainNode, freq: number, start: number, dur: number, peak: number, t: Tone): void {
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = t.bassCutoffHz
  lp.connect(env)
  const end = start + dur
  env.gain.setTargetAtTime(peak, start, t.bassAttackS / 3)
  env.gain.setTargetAtTime(0, end, t.bassReleaseS / 3)
  const body = osc(ctx, 'sine', freq)
  const edge = osc(ctx, 'triangle', freq)
  const edgeGain = ctx.createGain()
  edgeGain.gain.value = 0.25
  body.connect(lp)
  edge.connect(edgeGain)
  edgeGain.connect(lp)
  for (const o of [body, edge]) {
    o.start(start)
    o.stop(end + t.bassReleaseS * 2)
  }
}

/** Marimba-ish: fast attack, exponential decay, a faint upper partial. */
function marimbaVoice(ctx: BaseAudioContext, env: GainNode, freq: number, start: number, dur: number, peak: number, t: Tone): void {
  const [decayLo, decayHi] = t.melodyDecayS
  const decay = Math.min(decayHi, Math.max(decayLo, dur))
  const floor = 0.0001
  const top = Math.max(peak, floor)
  env.gain.setValueAtTime(floor, start)
  env.gain.exponentialRampToValueAtTime(top, start + t.melodyAttackS)
  env.gain.exponentialRampToValueAtTime(floor, start + t.melodyAttackS + decay)
  const body = osc(ctx, 'sine', freq)
  const partial = osc(ctx, 'sine', freq * 4)
  const partialGain = ctx.createGain()
  partialGain.gain.setValueAtTime(t.melodyPartialGain, start)
  partialGain.gain.exponentialRampToValueAtTime(0.0001, start + t.melodyAttackS + decay * 0.4)
  body.connect(env)
  partial.connect(partialGain)
  partialGain.connect(env)
  for (const o of [body, partial]) {
    o.start(start)
    o.stop(start + t.melodyAttackS + decay + 0.05)
  }
}

/** A soft kick: a sine that drops in pitch and dies quickly. No click on top. */
function kickVoice(ctx: BaseAudioContext, env: GainNode, start: number, peak: number, t: Tone): void {
  const o = osc(ctx, 'sine', t.kickStartHz)
  o.frequency.setValueAtTime(t.kickStartHz, start)
  o.frequency.exponentialRampToValueAtTime(t.kickEndHz, start + 0.12)
  env.gain.setValueAtTime(0.0001, start)
  env.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0001), start + 0.005)
  env.gain.exponentialRampToValueAtTime(0.0001, start + t.kickDecayS)
  o.connect(env)
  o.start(start)
  o.stop(start + t.kickDecayS + 0.05)
}

/** A hat: a tick of high-passed noise. */
function hatVoice(ctx: BaseAudioContext, env: GainNode, start: number, peak: number, t: Tone): void {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx)
  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = t.hatCutoffHz
  src.connect(hp)
  hp.connect(env)
  env.gain.setValueAtTime(0.0001, start)
  env.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0001), start + 0.002)
  env.gain.exponentialRampToValueAtTime(0.0001, start + t.hatDecayS)
  src.start(start)
  src.stop(start + t.hatDecayS + 0.02)
}

/** A plucked string (banjo-like): the string rings, then is damped at the note's end. */
function pluckVoice(ctx: BaseAudioContext, env: GainNode, freq: number, start: number, dur: number, peak: number, t: Tone): void {
  const src = ctx.createBufferSource()
  const string = pluckBuffer(ctx, freq, t.pluckLoss, t.pluckRingS)
  src.buffer = string.buffer
  src.playbackRate.value = string.rate
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = t.pluckCutoffHz
  src.connect(lp)
  lp.connect(env)
  const end = start + Math.min(dur, t.pluckRingS)
  env.gain.setValueAtTime(peak, start)
  env.gain.setTargetAtTime(0, end, 0.04)
  src.start(start)
  src.stop(Math.min(start + t.pluckRingS, end + 0.2))
}

/**
 * A music-box tine: a pure tone with a faint octave and a quick, slightly
 * out-of-tune shimmer above it, ringing on whatever the note's length.
 */
function boxVoice(ctx: BaseAudioContext, env: GainNode, freq: number, start: number, peak: number, t: Tone): void {
  const decay = t.boxDecayS
  env.gain.setValueAtTime(0.0001, start)
  env.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0001), start + 0.004)
  env.gain.exponentialRampToValueAtTime(0.0001, start + decay)
  const body = osc(ctx, 'sine', freq)
  const octave = osc(ctx, 'sine', freq * 2)
  const octaveGain = ctx.createGain()
  octaveGain.gain.value = 0.16
  const shimmer = osc(ctx, 'sine', freq * 5.4)
  const shimmerGain = ctx.createGain()
  shimmerGain.gain.setValueAtTime(0.07, start)
  shimmerGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
  body.connect(env)
  octave.connect(octaveGain)
  octaveGain.connect(env)
  shimmer.connect(shimmerGain)
  shimmerGain.connect(env)
  for (const o of [body, octave, shimmer]) {
    o.start(start)
    o.stop(start + decay + 0.05)
  }
}

// ---------------------------------------------------------------------------
// Programmes and scheduling
// ---------------------------------------------------------------------------

/** Composes consecutive bars; holds its own phrase state. */
export type BarComposer = (barIndex: number, rng: () => number) => MusicNote[]

/** A piece the player can play: a mood or a radio station. */
export interface Programme {
  id: string
  bpm: number
  beatsPerBar: number
  tone(): Tone
  /** A fresh composer, starting from bar 0's state. */
  composer(): BarComposer
}

/** Today's farm tune, unchanged. */
export const FARM_PROGRAMME: Programme = {
  id: 'farm',
  get bpm() {
    return feel.music.bpm
  },
  beatsPerBar: BEATS_PER_BAR,
  tone: farmTone,
  composer() {
    const state = createMusicState()
    return (bar, rng) => composeBar(bar, state, rng)
  },
}

/** Queue every note of one composed bar. */
function scheduleBar(
  ctx: BaseAudioContext,
  out: AudioNode,
  barStart: number,
  notes: readonly MusicNote[],
  bpm: number,
  tone: Tone,
): void {
  const beatSec = beatSeconds(bpm)
  for (const n of notes) scheduleNote(ctx, out, n, barStart, beatSec, tone)
}

export interface ScheduleBarsOptions {
  /** Bar number to begin at (default 0). */
  firstBar?: number
  /** Composer state to continue from (default fresh). */
  state?: MusicState
  bpm?: number
}

/**
 * Compose and queue `bars` consecutive bars of the farm tune from
 * `startTime`, no timer. For offline rendering and tests. Returns the time
 * the last bar ends.
 */
export function scheduleBars(
  ctx: BaseAudioContext,
  out: AudioNode,
  startTime: number,
  bars: number,
  rng: () => number,
  opts: ScheduleBarsOptions = {},
): number {
  const bpm = opts.bpm ?? feel.music.bpm
  const state = opts.state ?? createMusicState()
  const first = opts.firstBar ?? 0
  const len = barSeconds(bpm)
  const tone = farmTone()
  for (let i = 0; i < bars; i++) {
    scheduleBar(ctx, out, startTime + i * len, composeBar(first + i, state, rng), bpm, tone)
  }
  return startTime + bars * len
}

/** Queue `bars` bars of any programme from `startTime`, no timer (offline rendering). */
export function scheduleProgramme(
  ctx: BaseAudioContext,
  out: AudioNode,
  startTime: number,
  bars: number,
  rng: () => number,
  programme: Programme,
): number {
  const compose = programme.composer()
  const len = barSeconds(programme.bpm, programme.beatsPerBar)
  const tone = programme.tone()
  for (let i = 0; i < bars; i++) {
    scheduleBar(ctx, out, startTime + i * len, compose(i, rng), programme.bpm, tone)
  }
  return startTime + bars * len
}

/**
 * The live player for one programme. Owns a gain bus (fades, ducking)
 * feeding `out`. A timer wakes every `schedulerIntervalMs` and queues any bar
 * that starts inside the look-ahead horizon, so timing rides the audio clock,
 * never the timer.
 */
export class MusicPlayer {
  private bus: GainNode
  private readonly compose: BarComposer
  private timer: ReturnType<typeof setInterval> | null = null
  private resetTimer: ReturnType<typeof setTimeout> | null = null
  private releaseTimer: ReturnType<typeof setTimeout> | null = null
  private nextBarTime = 0
  private barIndex = 0
  private ducked = false
  private playing = false
  /** Fading out under a crossfade: bars keep coming until the fade is done. */
  private releasing = false
  private disposed = false

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
    readonly programme: Programme,
    private readonly rng: () => number = Math.random,
  ) {
    this.bus = this.makeBus()
    this.compose = programme.composer()
  }

  /** True between start() and stop()/release(): the scheduler is queueing bars. */
  get isRunning(): boolean {
    return this.playing
  }

  /** Neither playing nor fading out under a crossfade. */
  get isIdle(): boolean {
    return !this.playing && !this.releasing
  }

  start(fadeS: number = feel.music.fadeInS): void {
    if (this.disposed) return
    this.clearTimeouts()
    if (this.playing) return
    this.playing = true
    this.releasing = false
    const now = this.ctx.currentTime
    if (this.nextBarTime < now) this.nextBarTime = now + feel.music.startDelayS
    this.rampBus(this.level(), fadeS)
    this.tick()
    if (this.timer === null) this.timer = setInterval(() => this.tick(), feel.music.schedulerIntervalMs)
  }

  /** Fade out, then stop queueing bars. Safe to call when not running. */
  stop(fadeS: number = feel.music.fadeOutS): void {
    if (!this.playing && !this.releasing) return
    this.playing = false
    this.releasing = false
    this.clearInterval()
    this.clearTimeouts()
    this.rampBus(0, fadeS)
    // Once the fade is done, swap in a fresh bus so notes already queued
    // cannot come back if the music starts again.
    this.resetTimer = setTimeout(() => {
      this.resetTimer = null
      this.swapBus()
    }, fadeS * 1500)
  }

  /**
   * The outgoing side of a crossfade: the level falls over `fadeS` while the
   * bars keep coming, so the piece fades rather than running out of notes.
   */
  release(fadeS: number = feel.music.crossfadeS): void {
    if (!this.playing) return
    this.playing = false
    this.releasing = true
    this.rampBus(0, fadeS)
    this.releaseTimer = setTimeout(() => {
      this.releaseTimer = null
      this.releasing = false
      this.clearInterval()
      this.swapBus()
    }, fadeS * 1500)
  }

  /** Drop to the task level (or return to full) with a slow ramp. */
  setDucked(on: boolean): void {
    if (this.ducked === on) return
    this.ducked = on
    if (this.playing) this.rampBus(this.level(), feel.music.duckS)
  }

  dispose(): void {
    this.disposed = true
    this.playing = false
    this.releasing = false
    this.clearInterval()
    this.clearTimeouts()
    try {
      this.bus.disconnect()
    } catch {
      // Already disconnected, or the context has gone.
    }
  }

  private level(): number {
    return this.ducked ? feel.music.taskLevel : 1
  }

  private clearInterval(): void {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
  }

  private clearTimeouts(): void {
    if (this.resetTimer !== null) clearTimeout(this.resetTimer)
    if (this.releaseTimer !== null) clearTimeout(this.releaseTimer)
    this.resetTimer = null
    this.releaseTimer = null
  }

  private makeBus(): GainNode {
    const bus = this.ctx.createGain()
    bus.gain.value = 0
    bus.connect(this.out)
    return bus
  }

  private swapBus(): void {
    if (this.disposed || this.playing) return
    try {
      this.bus.disconnect()
    } catch {
      // Nothing to disconnect.
    }
    this.bus = this.makeBus()
  }

  /** Glide the bus gain to `target`; the time constant makes ~95% by `seconds`. */
  private rampBus(target: number, seconds: number): void {
    const g = this.bus.gain
    const now = this.ctx.currentTime
    const here = g.value
    g.cancelScheduledValues(now)
    g.setValueAtTime(here, now)
    g.setTargetAtTime(target, now, seconds / 3)
  }

  private tick(): void {
    if ((!this.playing && !this.releasing) || this.disposed) return
    const m = feel.music
    const p = this.programme
    const now = this.ctx.currentTime
    const len = barSeconds(p.bpm, p.beatsPerBar)
    const horizon = now + m.horizonS
    // A late wake-up (a throttled tab) re-anchors the grid rather than
    // queueing a burst of bars in the past.
    if (this.nextBarTime < now) this.nextBarTime = now + m.startDelayS
    const tone = p.tone()
    let guard = 0
    while (this.nextBarTime < horizon && guard++ < 4) {
      scheduleBar(this.ctx, this.bus, this.nextBarTime, this.compose(this.barIndex, this.rng), p.bpm, tone)
      this.barIndex += 1
      this.nextBarTime += len
    }
  }
}

/** The farm tune's player (the name the rest of the app has always used). */
export class FarmMusic extends MusicPlayer {
  constructor(ctx: BaseAudioContext, out: AudioNode, rng: () => number = Math.random) {
    super(ctx, out, FARM_PROGRAMME, rng)
  }
}
