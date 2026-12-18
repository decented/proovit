import type { AccessibilityPreferences } from '@core/types'

/** A short radio chirp on a move. The host plays success and retry cues. */
export function radio(prefs: AccessibilityPreferences) {
  let context: AudioContext | undefined
  return {
    chirp(undo: boolean, step: number) {
      if (prefs.muteAll || prefs.effectsMuted || !prefs.effectsVolume || typeof AudioContext === 'undefined') return
      try {
        context ??= new AudioContext()
        if (context.state === 'suspended') void context.resume().catch(() => {})
        const frequency = [294, 330, 392, 440, 523][step % 5]!
        const voice = context.createOscillator()
        const gain = context.createGain()
        const now = context.currentTime
        voice.frequency.setValueAtTime(undo ? 370 : frequency, now)
        voice.frequency.exponentialRampToValueAtTime(undo ? 260 : frequency * 1.5, now + 0.065)
        gain.gain.setValueAtTime(0, now)
        gain.gain.linearRampToValueAtTime(0.032 * prefs.effectsVolume, now + 0.008)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14)
        voice.connect(gain).connect(context.destination)
        voice.start(now)
        voice.stop(now + 0.15)
      } catch {
        // A browser may refuse a new audio context. Controls stay usable.
      }
    },
    close() {
      if (context && context.state !== 'closed') void context.close().catch(() => {})
      context = undefined
    },
  }
}
