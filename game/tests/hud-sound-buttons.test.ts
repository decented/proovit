/**
 * HUD music and sounds buttons, and the matching Farm menu rows: they exist
 * only when the shell wires them, reflect the muted state in label, pressed
 * state and icon, call their handlers, and stand down with the Farm menu
 * button during chores and farm tasks.
 *
 * @vitest-environment jsdom
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createHud } from '@ui/hud'
import { createPauseMenu } from '@ui/overlays/pauseMenu'
import { injectUiStyles } from '@ui/overlays/styles'
import type { AudioPromptService } from '@core/ports'

function fakeAudio(): AudioPromptService {
  return {
    speak: () => Promise.resolve(),
    speakText: () => Promise.resolve(),
    cancel: () => undefined,
    attachHoldToHear: (el: HTMLElement, key: string) => {
      el.setAttribute('data-hold-to-hear', key)
    },
  } as AudioPromptService
}

function makeSound(over: Partial<{ musicMuted: boolean; effectsMuted: boolean }> = {}) {
  return {
    musicMuted: false,
    effectsMuted: false,
    onToggleMusic: vi.fn(),
    onToggleEffects: vi.fn(),
    ...over,
  }
}

function makeHud(sound?: ReturnType<typeof makeSound>, onZoomOut?: () => void) {
  return createHud({
    audio: fakeAudio(),
    formatMoney: (minor) => `£${(minor / 100).toFixed(2)}`,
    onPause: () => undefined,
    onZoomOut,
    ...(sound ? { sound } : {}),
  })
}

const music = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('.la-hud__sound--music')
const sounds = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('.la-hud__sound--sounds')
const iconPath = (btn: HTMLElement) => btn.querySelector('path')!.getAttribute('d')

describe('HUD countryside navigation', () => {
  it('appears only when wired, beside the Farm menu, and activates the supplied callback', () => {
    const onZoomOut = vi.fn()
    const standalone = makeHud(makeSound())
    expect(standalone.el.querySelector('.la-hud__zoom-out')).toBeNull()

    const hud = makeHud(makeSound(), onZoomOut)
    const zoomOut = hud.el.querySelector<HTMLButtonElement>('.la-hud__zoom-out')!
    expect(zoomOut.type).toBe('button')
    expect(zoomOut.textContent).toBe('Zoom out')
    expect(zoomOut.getAttribute('data-hold-to-hear')).toBe('hud.zoomOut')
    expect(zoomOut.nextElementSibling).toBe(hud.el.querySelector('.la-hud__pause'))
    zoomOut.click()
    expect(onZoomOut).toHaveBeenCalledOnce()
  })
})

describe('HUD music and sounds buttons', () => {
  beforeEach(() => {
    document.body.replaceChildren()
  })

  it('are absent without deps.sound', () => {
    const hud = makeHud()
    document.body.appendChild(hud.el)
    expect(music(hud.el)).toBeNull()
    expect(sounds(hud.el)).toBeNull()
    expect(hud.el.querySelector('.la-hud__pause')).not.toBeNull()
    expect(() => hud.setSoundState({ musicMuted: true, effectsMuted: true })).not.toThrow()
  })

  it('are present, music then sounds, immediately before the Farm menu button', () => {
    const hud = makeHud(makeSound())
    document.body.appendChild(hud.el)
    const m = music(hud.el)!
    const s = sounds(hud.el)!
    expect(m.tagName).toBe('BUTTON')
    expect(m.type).toBe('button')
    expect(s.tagName).toBe('BUTTON')
    expect(m.nextElementSibling).toBe(s)
    const cluster = hud.el.querySelector('.la-hud__sounds')!
    expect(cluster.nextElementSibling).toBe(hud.el.querySelector('.la-hud__pause'))
    // Icon-only: the name is the label, not visible text.
    expect(m.textContent).toBe('')
    expect(m.getAttribute('aria-label')).toBe('Turn the music off')
    expect(s.getAttribute('aria-label')).toBe('Turn the sounds off')
    expect(m.getAttribute('aria-pressed')).toBe('false')
    expect(s.getAttribute('aria-pressed')).toBe('false')
    expect(m.getAttribute('data-hold-to-hear')).toBe('hud.music.turnOff')
    expect(s.getAttribute('data-hold-to-hear')).toBe('hud.sounds.turnOff')
  })

  it('call their handlers', () => {
    const sound = makeSound()
    const hud = makeHud(sound)
    document.body.appendChild(hud.el)
    music(hud.el)!.click()
    expect(sound.onToggleMusic).toHaveBeenCalledOnce()
    expect(sound.onToggleEffects).not.toHaveBeenCalled()
    sounds(hud.el)!.click()
    expect(sound.onToggleEffects).toHaveBeenCalledOnce()
  })

  it('start in the muted state they are given', () => {
    const hud = makeHud(makeSound({ musicMuted: true }))
    document.body.appendChild(hud.el)
    expect(music(hud.el)!.getAttribute('aria-pressed')).toBe('true')
    expect(music(hud.el)!.getAttribute('aria-label')).toBe('Turn the music on')
    expect(sounds(hud.el)!.getAttribute('aria-pressed')).toBe('false')
  })

  it('setSoundState flips aria-pressed, the label, hold-to-hear and the icon', () => {
    const sound = makeSound()
    const hud = makeHud(sound)
    document.body.appendChild(hud.el)
    const onMusic = iconPath(music(hud.el)!)
    const onSounds = iconPath(sounds(hud.el)!)

    hud.setSoundState({ musicMuted: true, effectsMuted: false })
    expect(music(hud.el)!.getAttribute('aria-pressed')).toBe('true')
    expect(music(hud.el)!.getAttribute('aria-label')).toBe('Turn the music on')
    expect(music(hud.el)!.getAttribute('data-hold-to-hear')).toBe('hud.music.turnOn')
    expect(iconPath(music(hud.el)!)).not.toBe(onMusic)
    expect(iconPath(music(hud.el)!)).toContain('M3 3l18 18')
    expect(sounds(hud.el)!.getAttribute('aria-pressed')).toBe('false')
    expect(iconPath(sounds(hud.el)!)).toBe(onSounds)

    hud.setSoundState({ musicMuted: true, effectsMuted: true })
    expect(sounds(hud.el)!.getAttribute('aria-label')).toBe('Turn the sounds on')
    expect(sounds(hud.el)!.getAttribute('data-hold-to-hear')).toBe('hud.sounds.turnOn')
    expect(iconPath(sounds(hud.el)!)).toContain('M3 3l18 18')

    hud.setSoundState({ musicMuted: false, effectsMuted: false })
    expect(iconPath(music(hud.el)!)).toBe(onMusic)
    expect(iconPath(sounds(hud.el)!)).toBe(onSounds)
    expect(music(hud.el)!.getAttribute('aria-pressed')).toBe('false')

    // Pressing after a flip still reaches the handler.
    music(hud.el)!.click()
    expect(sound.onToggleMusic).toHaveBeenCalledOnce()
  })

  it('keeps keyboard focus on the button that was flipped', () => {
    const hud = makeHud(makeSound())
    document.body.appendChild(hud.el)
    music(hud.el)!.focus()
    hud.setSoundState({ musicMuted: true, effectsMuted: false })
    expect(document.activeElement).toBe(music(hud.el))
  })

  it('stand down with the Farm menu button in chore and farm-task modes', () => {
    injectUiStyles()
    const css = document.getElementById('la-ui-styles')!.textContent!
    expect(css).toMatch(/\.la-hud--chore \.la-hud__sounds,/)
    expect(css).toMatch(/\.la-hud--farm \.la-hud__sounds,/)
    // Same list, same rule as the Farm menu button.
    const from = css.indexOf('.la-hud--chore .la-hud__wallet')
    const chore = css.slice(from, css.indexOf('{ display: none; }', from))
    expect(chore).toContain('.la-hud--chore .la-hud__pause')
    expect(chore).toContain('.la-hud--chore .la-hud__sounds')

    const hud = makeHud(makeSound())
    hud.setChoreMode(true)
    expect(hud.el.classList.contains('la-hud--chore')).toBe(true)
    hud.setChoreMode(false)
    hud.setFarmTaskMode(true)
    expect(hud.el.classList.contains('la-hud--farm')).toBe(true)
  })

  it('become a vertical pair on the right edge on narrow screens, 48px at least', () => {
    injectUiStyles()
    const css = document.getElementById('la-ui-styles')!.textContent!
    expect(css).toContain('.la-hud__sounds { position: absolute; right: 12px; top: 50%;')
    expect(css).toMatch(/\.la-hud__sound \{ width: 48px; height: 48px;/)
  })
})

describe('Farm menu sound rows', () => {
  beforeEach(() => {
    document.body.replaceChildren()
  })

  const rows = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('.la-setting-row'))

  it('are absent without deps.sound', () => {
    const menu = createPauseMenu({
      audio: fakeAudio(), dayNumber: 3, onAnimalHomes: () => undefined, onResume: () => undefined,
      onSettings: () => undefined, onExitToLobby: () => undefined,
    })
    expect(rows(menu.el)).toHaveLength(0)
  })

  it('render under the day label, show on when playing, and call the handlers', () => {
    const sound = makeSound({ effectsMuted: true })
    const menu = createPauseMenu({
      audio: fakeAudio(), dayNumber: 3, onAnimalHomes: () => undefined, onResume: () => undefined,
      onSettings: () => undefined, onExitToLobby: () => undefined, sound,
    })
    const [musicRow, soundsRow] = rows(menu.el)
    expect(musicRow!.textContent).toContain('Play music')
    expect(soundsRow!.textContent).toContain('Play sounds')
    // Value is NOT muted: music plays (pressed), sounds are muted (not pressed).
    expect(musicRow!.querySelector('button')!.getAttribute('aria-pressed')).toBe('true')
    expect(soundsRow!.querySelector('button')!.getAttribute('aria-pressed')).toBe('false')
    // Directly after the day label.
    expect(musicRow!.previousElementSibling!.textContent).toContain('Day 3')

    musicRow!.querySelector('button')!.click()
    expect(sound.onToggleMusic).toHaveBeenCalledOnce()
    soundsRow!.querySelector('button')!.click()
    expect(sound.onToggleEffects).toHaveBeenCalledOnce()
  })
})
