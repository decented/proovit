/**
 * The music director (N-84): one programme at a time, crossfaded, behind one
 * stage gain that dips under speech and falls silent where the screen has no
 * music switch.
 *
 *   player buses ─▶ stage (speech dip, no-switch silence) ─▶ out (music volume)
 *
 * Each programme has its own player and bar clock, so pieces at different
 * tempos can overlap during a crossfade. Players are made only when first
 * asked for, so a context that only ever plays the farm tune needs nothing
 * beyond oscillators, gains and filters.
 */

import { feel } from '@tuning/index'
import { MusicPlayer } from './music'
import { programmeFor, type MusicProgrammeId } from './programmes'

export class MusicDirector {
  private readonly stage: GainNode
  private readonly players = new Map<MusicProgrammeId, MusicPlayer>()
  private current: MusicProgrammeId | null = 'farm'
  private audible = false
  private silenced = false
  private speaking = false
  private disposed = false

  constructor(
    private readonly ctx: BaseAudioContext,
    out: AudioNode,
    private readonly rng: () => number = Math.random,
  ) {
    this.stage = ctx.createGain()
    this.stage.gain.value = 1
    this.stage.connect(out)
  }

  /** The programme asked for (null: nothing plays). */
  get programme(): MusicProgrammeId | null {
    return this.current
  }

  /** True while the current programme's scheduler is running. */
  get playing(): boolean {
    return this.current !== null && (this.players.get(this.current)?.isRunning ?? false)
  }

  /**
   * Move to another programme: the old one fades out while its bars keep
   * coming, the new one fades in over the same time. Never a hard cut.
   */
  setProgramme(id: MusicProgrammeId | null): void {
    if (this.disposed || id === this.current) return
    const old = this.current
    this.current = id
    if (!this.audible) return
    const fade = feel.music.crossfadeS
    if (old !== null) this.players.get(old)?.release(fade)
    if (id !== null) this.player(id).start(fade)
  }

  /**
   * Whether music may sound at all (unlocked, not muted, tab visible). Off
   * stops every player, including one still fading out.
   */
  setAudible(on: boolean): void {
    if (this.disposed) return
    this.audible = on
    if (on) {
      if (this.current !== null) this.player(this.current).start()
    } else {
      for (const p of this.players.values()) p.stop()
    }
  }

  /** Something without a music switch holds the screen: fade to the task level (silence). */
  setSilenced(on: boolean): void {
    if (this.silenced === on) return
    this.silenced = on
    this.rampStage(feel.music.duckS)
  }

  /** A spoken prompt is playing: dip under it, come back slowly after. */
  setSpeaking(on: boolean): void {
    if (this.speaking === on) return
    this.speaking = on
    this.rampStage(on ? feel.music.speechDipS : feel.music.speechReturnS)
  }

  dispose(): void {
    this.disposed = true
    for (const p of this.players.values()) p.dispose()
    this.players.clear()
    try {
      this.stage.disconnect()
    } catch {
      // Already disconnected, or the context has gone.
    }
  }

  private stageLevel(): number {
    const m = feel.music
    if (this.silenced) return m.taskLevel
    return this.speaking ? m.speechLevel : 1
  }

  private player(id: MusicProgrammeId): MusicPlayer {
    let p = this.players.get(id)
    // A mood or station coming back after it has fully stopped starts from
    // its first bar, so a chore always opens on its opening phrase. The farm
    // tune carries on where it was, as it always has.
    if (p && id !== 'farm' && p.isIdle) {
      p.dispose()
      p = undefined
    }
    if (!p) {
      p = new MusicPlayer(this.ctx, this.stage, programmeFor(id), this.rng)
      this.players.set(id, p)
    }
    return p
  }

  private rampStage(seconds: number): void {
    const g = this.stage.gain
    const now = this.ctx.currentTime
    const here = g.value
    g.cancelScheduledValues(now)
    g.setValueAtTime(here, now)
    g.setTargetAtTime(this.stageLevel(), now, seconds / 3)
  }
}
