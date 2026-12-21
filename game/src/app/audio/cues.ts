/**
 * SoundCues port — WebAudio-synthesised warm marimba-ish patches
 * (style guide §4; decisions.md A-6: fully procedural, no recorded assets).
 *
 * Character rules honoured structurally:
 * - every cue < 400 ms, quiet, woody/warm (soft sine/triangle partials with
 *   fast exponential decay — no buzzers, no sawtooth);
 * - gentle-retry is LOWER and QUIETER than the success cue, never harsh;
 * - no audio before the first user gesture (`attachUnlock` resumes the
 *   AudioContext on first pointerdown/keydown);
 * - gain wiring: master → effects/music channels, levels from
 *   `feel.sound` defaults overridden by AccessibilityPreferences.
 *
 * TODO(feel): exact pitches/intervals below are placeholders with the right
 * character; the final note choices are still open to tuning.
 */

import type { SoundCues } from '@core/ports'
import type { AccessibilityPreferences } from '@core/types'
import { feel } from '@tuning/index'
import { MusicDirector } from './director'
import type { MusicProgrammeId } from './programmes'

function dbToLinear(db: number): number {
  return 10 ** (db / 20)
}

interface NoteSpec {
  /** Hz. */
  freq: number
  /** Offset from cue start, seconds. */
  at: number
  /** Envelope decay length, seconds. */
  dur: number
  /** Linear gain multiplier within the cue (cue-level dB applied separately). */
  gain?: number
  type?: OscillatorType
}

/** Marimba-ish patches. TODO(feel): tone/pitch review. */
export const PATCHES: Record<string, readonly NoteSpec[]> = {
  'bot.drum': [{ freq: 130.81, at: 0, dur: .12, type: 'triangle' }, {freq: 65.41, at: .02, dur: .19}],
  'bot.bell': [{ freq: 523.25, at: 0, dur: .32 }, {freq: 1046.5, at: 0, dur: .16, gain: .32}],
  'bot.chime': [{ freq: 784, at: 0, dur: .24 }, {freq: 987.77, at: .06, dur: .24, gain: .45}],
  // Two rising soft notes.
  correct: [
    { freq: 659.3, at: 0, dur: 0.16 },
    { freq: 784.0, at: 0.09, dur: 0.22 },
  ],
  // Single low, kind tone — a quiet "hm", never a buzzer.
  gentleRetry: [{ freq: 246.9, at: 0, dur: 0.28, type: 'triangle' }],
  // Coin-ish pling pair.
  purchase: [
    { freq: 1318.5, at: 0, dur: 0.09 },
    { freq: 1760.0, at: 0.07, dur: 0.14 },
  ],
  // Tiny UI tick.
  ui: [{ freq: 1200, at: 0, dur: 0.035, gain: 0.5 }],
  // Goat bleat ≈ two descending notes.
  goat: [
    { freq: 392.0, at: 0, dur: 0.14, type: 'triangle' },
    { freq: 329.6, at: 0.11, dur: 0.2, type: 'triangle' },
  ],
  sheep: [{freq: 310, at: 0, dur: .14, type:'triangle'}, {freq:245, at:.12, dur:.24, type:'triangle'}],
  donkey: [{freq: 490, at:0, dur:.13, type:'triangle'}, {freq:200, at:.16, dur:.22, type:'triangle'}],
  guinea: [{freq:930, at:0, dur:.07}, {freq:1180, at:.09, dur:.08}],
  // Rabbit ≈ one soft pip.
  rabbit: [{ freq: 880.0, at: 0, dur: 0.07 }],
  // Chicken ≈ staccato cluck pattern.
  chicken: [
    { freq: 330, at: 0, dur: 0.05, type: 'triangle' },
    { freq: 294, at: 0.08, dur: 0.05, type: 'triangle' },
    { freq: 330, at: 0.16, dur: 0.05, type: 'triangle' },
    { freq: 262, at: 0.26, dur: 0.09, type: 'triangle' },
  ],
  // Chicks ≈ three tiny high peeps, soft (progression slice 2).
  chick: [
    { freq: 2093, at: 0, dur: 0.05, gain: 0.35 },
    { freq: 2349, at: 0.09, dur: 0.05, gain: 0.3 },
    { freq: 2093, at: 0.2, dur: 0.06, gain: 0.3 },
  ],
  // Cockerel ≈ a short rising-then-falling crow, gentle.
  cockerel: [
    { freq: 392, at: 0, dur: 0.1, type: 'triangle' },
    { freq: 523.3, at: 0.1, dur: 0.12, type: 'triangle' },
    { freq: 587.3, at: 0.22, dur: 0.1, type: 'triangle' },
    { freq: 440, at: 0.32, dur: 0.06, type: 'triangle' },
  ],
  // TODO(feel): duck patch reserved (stretch species) — soft single note placeholder.
  duck: [{ freq: 350, at: 0, dur: 0.12, type: 'triangle' }],
  // A pen waiting for its jobs (N-53): a little huff, low and soft, never a cry.
  'mope.huff': [
    { freq: 196, at: 0, dur: 0.12, type: 'triangle', gain: 0.35 },
    { freq: 165, at: 0.1, dur: 0.22, type: 'triangle', gain: 0.25 },
  ],
  // A favourite spot found while petting (N-52): a long, warm, happy sigh.
  'pet.favourite': [
    { freq: 392, at: 0, dur: 0.18, type: 'triangle', gain: 0.4 },
    { freq: 330, at: 0.14, dur: 0.34, type: 'triangle', gain: 0.32 },
  ],

  // --- Chore stage. Small physical noises, not judgements: nothing here may
  // sound like a right answer or a wrong one, because the stage does not know
  // which it is. `reject` in particular is a soft bump, never a buzzer.
  'stage.pickup': [{ freq: 660, at: 0, dur: 0.04, gain: 0.45 }],
  'stage.place': [{ freq: 330, at: 0, dur: 0.07, type: 'triangle', gain: 0.55 }],
  // Landing sounds by what the piece is made of. Same family as `stage.place`:
  // soft, short, woody. Like it, they say nothing about right or wrong.
  // A carrot: a dull woody knock.
  'stage.place.root': [
    { freq: 196, at: 0, dur: 0.09, type: 'triangle', gain: 0.6 },
    { freq: 147, at: 0.015, dur: 0.1, type: 'triangle', gain: 0.35 },
  ],
  // An egg: one soft, high tick.
  'stage.place.shell': [{ freq: 1046.5, at: 0, dur: 0.035, gain: 0.32 }],
  // Water: a plip, two quick falling blips.
  'stage.place.water': [
    { freq: 880, at: 0, dur: 0.045, gain: 0.35 },
    { freq: 587.3, at: 0.05, dur: 0.06, gain: 0.3 },
  ],
  // The feed scoop: a muted clink.
  'stage.place.metal': [
    { freq: 784, at: 0, dur: 0.05, gain: 0.3 },
    { freq: 1175, at: 0, dur: 0.035, gain: 0.14 },
  ],
  // Grain and straw: a soft, low brush.
  'stage.place.soft': [
    { freq: 247, at: 0, dur: 0.1, type: 'triangle', gain: 0.4 },
    { freq: 185, at: 0.03, dur: 0.1, type: 'triangle', gain: 0.25 },
  ],
  'stage.reject': [{ freq: 196, at: 0, dur: 0.09, type: 'triangle', gain: 0.4 }],
  'stage.latch': [
    { freq: 880, at: 0, dur: 0.03, gain: 0.4 },
    { freq: 587.3, at: 0.05, dur: 0.06, type: 'triangle', gain: 0.45 },
  ],
  // The cart rolling off: a short trundle away, low to lower.
  'stage.lever': [
    { freq: 392, at: 0, dur: 0.12, type: 'triangle' },
    { freq: 329.6, at: 0.1, dur: 0.12, type: 'triangle' },
    { freq: 261.6, at: 0.2, dur: 0.18, type: 'triangle', gain: 0.7 },
  ],

  // The feed bell: a warm two-note ring, the second a fifth above the first.
  'stage.bell': [
    { freq: 523.3, at: 0, dur: 0.34, gain: 0.55 },
    { freq: 784.0, at: 0.07, dur: 0.42, gain: 0.5 },
    { freq: 1568, at: 0.07, dur: 0.18, gain: 0.12 },
  ],
  // The lever thrown over: one wooden clunk and a soft answering knock.
  'stage.clunk': [
    { freq: 196, at: 0, dur: 0.1, type: 'triangle', gain: 0.55 },
    { freq: 130.8, at: 0.12, dur: 0.12, type: 'triangle', gain: 0.4 },
  ],
  // Animals at their bowls: a few quick soft crunches, and a sip.
  'stage.munch': [
    { freq: 330, at: 0, dur: 0.035, type: 'triangle', gain: 0.4 },
    { freq: 294, at: 0.07, dur: 0.035, type: 'triangle', gain: 0.35 },
    { freq: 349, at: 0.14, dur: 0.035, type: 'triangle', gain: 0.3 },
  ],
  'stage.sip': [
    { freq: 698, at: 0, dur: 0.05, gain: 0.22 },
    { freq: 587, at: 0.08, dur: 0.06, gain: 0.2 },
  ],

  // --- The variety-build minigames. Same rule as the stage set: small
  // physical noises, never judgements. TODO(feel): tone/pitch review.
  // A scoop landing in the barrow: one soft low plop.
  'mg.scoop': [{ freq: 220, at: 0, dur: 0.09, type: 'triangle', gain: 0.55 }],
  // Water tipped into a trough: a few quick falling blips, soft and short.
  'mg.pour': [
    { freq: 784, at: 0, dur: 0.05, gain: 0.26 },
    { freq: 659.3, at: 0.06, dur: 0.05, gain: 0.24 },
    { freq: 554.4, at: 0.12, dur: 0.06, gain: 0.22 },
    { freq: 466.2, at: 0.19, dur: 0.08, gain: 0.2 },
  ],
  // A dipper lifting a unit back out: one low soft dip.
  'mg.dip': [
    { freq: 392, at: 0, dur: 0.07, type: 'triangle', gain: 0.4 },
    { freq: 293.7, at: 0.07, dur: 0.1, type: 'triangle', gain: 0.3 },
  ],
  // Fresh straw fanning out: two quick soft brushes.
  'mg.straw': [
    { freq: 523.3, at: 0, dur: 0.05, type: 'triangle', gain: 0.35 },
    { freq: 587.3, at: 0.06, dur: 0.07, type: 'triangle', gain: 0.3 },
  ],
  // One item dealt into a basket: a tiny woody tick.
  'mg.deal': [{ freq: 987.8, at: 0, dur: 0.04, gain: 0.4 }],
  // A full tray of ten packed at once: a quick rising triplet.
  'mg.tray': [
    { freq: 523.3, at: 0, dur: 0.05, gain: 0.45 },
    { freq: 659.3, at: 0.05, dur: 0.05, gain: 0.45 },
    { freq: 784.0, at: 0.1, dur: 0.09, gain: 0.5 },
  ],
  // A hop along the stones/posts: a light rising blip.
  'mg.hop': [
    { freq: 587.3, at: 0, dur: 0.05, gain: 0.5 },
    { freq: 740.0, at: 0.04, dur: 0.07, gain: 0.45 },
  ],
  // The beam settling: a low, slow wooden lean.
  'mg.creak': [
    { freq: 174.6, at: 0, dur: 0.14, type: 'triangle', gain: 0.4 },
    { freq: 196.0, at: 0.1, dur: 0.16, type: 'triangle', gain: 0.3 },
  ],
}

export class WebAudioCues implements SoundCues {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private effectsGain: GainNode | null = null
  private musicGain: GainNode | null = null
  private prefs: AccessibilityPreferences | null = null
  private ambientHandle: ReturnType<typeof setTimeout> | null = null
  private detachUnlock: (() => void) | null = null
  private music: MusicDirector | null = null
  private musicWanted = false
  private musicDucked = false
  private musicProgramme: MusicProgrammeId | null = 'farm'
  private speaking = false
  private detachVisibility: (() => void) | null = null

  /**
   * Keep listening for gestures until the browser has actually unlocked audio.
   */
  attachUnlock(target: EventTarget = typeof window !== 'undefined' ? window : new EventTarget()): void {
    this.detachUnlock?.()
    const unlock = (): void => {
      this.ensureContext()
      const ctx = this.ctx
      if (!ctx || ctx.state === 'running') {
        this.detachUnlock?.()
        this.evaluateMusic()
        return
      }
      void ctx.resume().then(() => {
        if (this.ctx === ctx && ctx.state === 'running') {
          this.detachUnlock?.()
          this.evaluateMusic()
        }
      }, () => {
        // Leaving the farm can close a pending resume. If the browser instead
        // refused this gesture, the next tap or key can still unlock sound.
      })
    }
    target.addEventListener('pointerdown', unlock)
    target.addEventListener('keydown', unlock)
    this.detachUnlock = () => {
      target.removeEventListener('pointerdown', unlock)
      target.removeEventListener('keydown', unlock)
      this.detachUnlock = null
    }
  }

  /** Volume/mute wiring — call on boot and whenever preferences change. */
  setPreferences(prefs: AccessibilityPreferences): void {
    this.prefs = prefs
    this.applyGains()
    this.evaluateMusic()
  }

  // -- Farm music -----------------------------------------------------------

  /**
   * Ask for the farm music. It sounds only once the context is running (after
   * the first gesture) and for as long as nothing mutes it: the preferences
   * (mute everything, music off, music volume 0) and the tab being visible.
   */
  startMusic(): void {
    this.musicWanted = true
    if (typeof document !== 'undefined' && !this.detachVisibility) {
      const onChange = (): void => this.evaluateMusic()
      document.addEventListener('visibilitychange', onChange)
      this.detachVisibility = () => {
        document.removeEventListener('visibilitychange', onChange)
        this.detachVisibility = null
      }
    }
    this.evaluateMusic()
  }

  stopMusic(): void {
    this.musicWanted = false
    this.music?.setAudible(false)
  }

  /**
   * Fade the music to the task level (silence) while something without a
   * music switch holds the screen (N-37). Chores and maths games carry the
   * switch, so they get the chore mood instead (N-84, `setMusicProgramme`).
   */
  setMusicDucked(on: boolean): void {
    this.musicDucked = on
    this.music?.setSilenced(on)
  }

  /**
   * What should play: the farm tune, the chore mood, a radio station, or
   * nothing. Remembered before the first gesture and while hidden; a change
   * crossfades.
   */
  setMusicProgramme(id: MusicProgrammeId | null): void {
    this.musicProgramme = id
    this.music?.setProgramme(id)
  }

  /** A spoken prompt has started or finished: the music dips under it. */
  setSpeaking(on: boolean): void {
    this.speaking = on
    this.music?.setSpeaking(on)
  }

  /** True while the music scheduler is running (not muted, hidden, waiting for a gesture or set to nothing). */
  get musicPlaying(): boolean {
    return this.music?.playing ?? false
  }

  private evaluateMusic(): void {
    const music = this.music
    if (!music || !this.ctx) return
    const p = this.prefs
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible'
    const audible =
      this.musicWanted &&
      this.ctx.state === 'running' &&
      !(p?.muteAll ?? false) &&
      !(p?.musicMuted ?? false) &&
      (p?.musicVolume ?? feel.sound.musicDefault) > 0 &&
      visible
    music.setSilenced(this.musicDucked)
    music.setSpeaking(this.speaking)
    music.setProgramme(this.musicProgramme)
    music.setAudible(audible)
  }

  private ensureContext(): void {
    if (this.ctx || typeof AudioContext === 'undefined') return
    this.ctx = new AudioContext()
    this.masterGain = this.ctx.createGain()
    this.masterGain.connect(this.ctx.destination)
    this.effectsGain = this.ctx.createGain()
    this.effectsGain.connect(this.masterGain)
    this.musicGain = this.ctx.createGain()
    this.musicGain.connect(this.masterGain)
    this.music = new MusicDirector(this.ctx, this.musicGain)
    this.applyGains()
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.effectsGain || !this.musicGain) return
    const p = this.prefs
    const mute = p?.muteAll ?? false
    this.masterGain.gain.value = mute ? 0 : feel.sound.masterDefault
    this.effectsGain.gain.value = p?.effectsVolume ?? feel.sound.effectsDefault
    this.musicGain.gain.value = p?.musicVolume ?? feel.sound.musicDefault
  }

  /** True only after the unlock gesture — cues silently no-op before it. */
  private get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running' && !(this.prefs?.muteAll ?? false)
  }

  private playPatch(patchId: string, cueGainDb: number): void {
    if (!this.ready || !this.ctx || !this.effectsGain) return
    if (this.prefs?.effectsMuted) return
    const notes = PATCHES[patchId]
    if (!notes) return
    const cueGain = dbToLinear(cueGainDb)
    const now = this.ctx.currentTime
    for (const note of notes) {
      this.spawnNote(note, now, cueGain, this.effectsGain)
    }
  }

  private spawnNote(note: NoteSpec, startBase: number, cueGain: number, out: GainNode): void {
    if (!this.ctx) return
    const osc = this.ctx.createOscillator()
    osc.type = note.type ?? 'sine'
    osc.frequency.value = note.freq
    // Woody body: a gentle low-pass keeps partials soft.
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = Math.min(note.freq * 4, 6000)
    const env = this.ctx.createGain()
    const start = startBase + note.at
    const peak = cueGain * (note.gain ?? 1)
    // Fast attack, exponential decay — the marimba envelope.
    env.gain.setValueAtTime(0.0001, start)
    env.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0001), start + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, start + note.dur)
    osc.connect(filter)
    filter.connect(env)
    env.connect(out)
    osc.start(start)
    osc.stop(start + note.dur + 0.05)
  }

  // -- SoundCues port -------------------------------------------------------

  correct(): void {
    this.playPatch('correct', feel.sound.correctCueGainDb)
  }

  gentleRetry(): void {
    this.playPatch('gentleRetry', feel.sound.gentleRetryCueGainDb)
  }

  purchase(): void {
    this.playPatch('purchase', feel.sound.purchaseCueGainDb)
  }

  ui(): void {
    this.playPatch('ui', feel.sound.purchaseCueGainDb)
  }

  /**
   * World sound hook. The world names its patches by what makes them
   * ('goat-bleat', 'chicken-cluck', 'stage.lever'); the table is keyed by the
   * voice ('goat', 'chicken', 'stage.lever'). Matching only on the exact id
   * meant every animal on the farm was silent while its caption still
   * appeared — captions already split on the dash, and this now agrees.
   */
  animal(patchId: string): void {
    const key = patchId in PATCHES ? patchId : patchId.split('-')[0]
    if (key && key in PATCHES) this.playPatch(key, feel.sound.animalCueGainDb)
  }

  // -- Optional ambient birdsong -------------------------------------------

  /**
   * Very quiet procedural birdsong: sparse two/three-blip chirps behind the
   * music gain. Off unless the orchestrator starts it.
   * TODO(feel): keep, retune, or drop per the feel review ("music off by default
   * is acceptable if a calm loop isn't achievable well" — style guide §4).
   */
  startAmbient(): void {
    if (this.ambientHandle !== null) return
    const scheduleNext = (): void => {
      // Sparse: one chirp every 4–9 s. App layer may use Math.random.
      const delayMs = 4000 + Math.random() * 5000
      this.ambientHandle = setTimeout(() => {
        this.chirp()
        scheduleNext()
      }, delayMs)
    }
    scheduleNext()
  }

  stopAmbient(): void {
    if (this.ambientHandle !== null) {
      clearTimeout(this.ambientHandle)
      this.ambientHandle = null
    }
  }

  private chirp(): void {
    if (!this.ready || !this.ctx || !this.musicGain) return
    const base = 2100 + Math.random() * 900
    const blips = 2 + Math.floor(Math.random() * 2)
    for (let i = 0; i < blips; i++) {
      this.spawnNote(
        { freq: base * (1 - i * 0.12), at: i * 0.12, dur: 0.08, gain: 0.12 },
        this.ctx.currentTime,
        1,
        this.musicGain,
      )
    }
  }

  dispose(): void {
    this.stopAmbient()
    this.detachUnlock?.()
    this.detachVisibility?.()
    this.musicWanted = false
    this.music?.dispose()
    this.music = null
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close()
    this.ctx = null
  }
}
