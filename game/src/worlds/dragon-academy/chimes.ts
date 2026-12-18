import type { AccessibilityPreferences } from '@core/types'

/** Two quiet partials per note. Only touching a piece starts audio. */
export function chimes(prefs: AccessibilityPreferences) {
  let audio: AudioContext | undefined
  return {
    touch(index: number) {
      if (prefs.muteAll || prefs.effectsMuted || !prefs.effectsVolume || typeof AudioContext === 'undefined') return
      try {
        audio ??= new AudioContext()
        if (audio.state === 'suspended') void audio.resume().catch(() => {})
        const now = audio.currentTime
        const pitch = [392, 440, 523, 587, 659, 784][index % 6]!
        for (const partial of [1, 2]) {
          const note = audio.createOscillator()
          note.frequency.value = pitch * partial
          const volume = audio.createGain()
          volume.gain.setValueAtTime(0, now)
          volume.gain.linearRampToValueAtTime(.026 * prefs.effectsVolume / partial, now + .013)
          volume.gain.exponentialRampToValueAtTime(.0001, now + .33 / partial)
          note.connect(volume).connect(audio.destination)
          note.start(now)
          note.stop(now + .34)
        }
      } catch { /* Some browsers disable audio while they are in the background. */ }
    },
    close() {
      if (audio && audio.state !== 'closed') void audio.close().catch(() => {})
      audio = undefined
    },
  }
}
