import type { AccessibilityPreferences } from '@core/types'

/** A lever click, or two pairs of wheel beats as a wagon crosses the joints. */
export function wheels(prefs: AccessibilityPreferences) {
  let context: AudioContext | undefined
  return {
    play(trip: boolean) {
      if (prefs.lowStressMode || prefs.muteAll || prefs.effectsMuted || !prefs.effectsVolume ||
        typeof AudioContext === 'undefined') return
      try {
        context ??= new AudioContext()
        if (context.state === 'suspended') void context.resume().catch(() => {})
        for (const beat of trip ? [0, .115, .36, .475] : [0]) {
          const start = context.currentTime + beat
          const osc = context.createOscillator()
          const gain = context.createGain()
          osc.type = 'triangle'
          osc.frequency.setValueAtTime(trip ? 190 : 450, start)
          osc.frequency.exponentialRampToValueAtTime(87, start + .064)
          gain.gain.setValueAtTime(0, start)
          gain.gain.linearRampToValueAtTime(.046 * prefs.effectsVolume, start + .004)
          gain.gain.exponentialRampToValueAtTime(.0001, start + .078)
          osc.connect(gain).connect(context.destination)
          osc.start(start)
          osc.stop(start + .08)
        }
      } catch { /* Audio can be unavailable. The tracks and text carry the same feedback. */ }
    },
    close() {
      if (context && context.state !== 'closed') void context.close().catch(() => {})
      context = undefined
    },
  }
}
