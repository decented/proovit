import { t } from '@content/strings/index'
import { hotelBandSize } from '@content/strings/en-GB/monster-hotel'
import { h, svgIcon } from '@ui/overlays/dom'
import type { AdventureProgress, SceneContext } from '../contract'
import { accents, edge, eye, grin, place, repeat, stroke } from './hosts'
import { missions, type Room } from './missions'
import { svg } from './props'
import { motionAllowed } from './style'

export function player(turn: number, key: 'name' | 'intro' | Room) {
  return `hotel.player.${turn % hotelBandSize}.${key}`
}

/** A musician joins after receiving all four services. Serving a whole
 * breakfast queue first counts just as much as following one guest at a time. */
export function tour({ visits }: AdventureProgress) {
  const turn = Math.min(...missions.map(({ id }) => visits[id] ?? 0))
  const next = missions.filter(({ id }) => (visits[id] ?? 0) === turn)
  return { turn, next, ready: Math.min(hotelBandSize, turn) }
}

function instrument(i: number) {
  switch (i) {
    case 0: return `<g ${stroke}>
      <rect x="-28" y="-7" width="56" height="28" rx="6" fill="#e54b65"/>
      <path d="M-24 0L-16 18L-7 0L1 18L9 0L17 18L23 0" fill="none" stroke="#ffde6d"/>
      <ellipse cy="-5" rx="28" ry="7" fill="#fff5cc"/>
      <path d="M-32-12L-6-7M32-12L6-7" stroke-width="5"/>
    </g>`
    case 1: return `<path d="M-10 16H21L0-17L-22 16M27-6L4 11" ${stroke} fill="none" stroke-width="8"/>
      <path d="M-10 16H21L0-17L-22 16M27-6L4 11" fill="none" stroke="#cfedff" stroke-width="4" stroke-linecap="round"/>`
    case 2: return `<g ${stroke} fill="#ffd359">
      <path d="M-26-10H12L28-19V8L13 0H-24Z"/>
      <path fill="none" stroke-width="5" d="M-15-6V6Q-15 18-1 15Q11 15 11 2V-5"/>
      <path d="M-10-12V-16M-2-12V-16M6-12V-16"/>
    </g>`
    default: return `<g transform="rotate(-22)" ${stroke}>
      <rect x="-18" y="-4" width="57" height="8" rx="4" fill="#efac6f"/>
      <path d="M-13-14Q-25-18-31-5Q-38 25-10 15Q1 20 6 10Q13-15-13-14" fill="#ffc553"/>
      <circle cx="-8" r="6" fill="${edge}"/><path d="M-18 0H33" stroke="#fff4cc" stroke-width="2"/>
    </g>`
  }
}

function musician(i: number, playing: boolean, ready: boolean) {
  const eyes = [2, 1, 2, 3][i]!
  return `<g class="${playing ? 'mh-sway' : ''}">
    <g ${stroke} fill="${accents[i === 3 ? 4 : i]}">
      <path d="M-25-16Q-33 1-12 0L-6-8H6L12 0Q32 2 23-16"/>
      ${i === 1 ? '<path d="M-21-35Q-39-70-14-86L-6-68L7-87Q40-72 21-38"/>' :
        i === 2 ? '<path d="M-20-49Q-58-91-44-39Q-36-22-20-29M20-49Q58-91 44-39Q36-22 20-29"/>' :
        '<path d="M-28-46L-31-83L-7-59L24-85L29-52"/>'}
      <path d="M-31-51Q-29-73 1-69Q35-68 33-40Q41-7 7-8H-8Q-45-6-31-51"/>
    </g>
    ${repeat(eyes, j => eye((j - (eyes - 1) / 2) * (eyes === 3 ? 18 : 23), -50, 16 - (eyes - 1) * 3.8, playing))}
    ${grin(0, -34, .52, playing)}
    ${ready ? place(0, -17, instrument(i), .91) : place(0, -15, `
      <path d="M-7-4V-15H7V-4" fill="none" ${stroke}/>
      <rect x="-21" y="-8" width="42" height="21" rx="5" fill="#ca6a39" ${stroke}/>
      <path d="M-12-7V12M12-7V12" stroke="#ffe085" stroke-width="4"/>`)}
    <g fill="#fff0bd" ${stroke}><circle cx="-25" cy="-16" r="7"/><circle cx="25" cy="-16" r="7"/></g>
  </g>`
}

export function cameo(turn: number, happy: boolean) {
  return svg('-52 -91 104 96', musician(turn % hotelBandSize, happy, happy))
}

function rooftop(progress: AdventureProgress, playing: boolean) {
  const { turn, ready } = tour(progress)
  const season = Math.floor(turn / hotelBandSize) % 4
  const sky = ['#4a437e', '#6a3682', '#29657e', '#a33d68'][season]
  const amount = Math.max(ready, 1)
  return svg('0 0 432 172', `
    <rect width="432" height="172" fill="${sky}"/>
    <circle cx="377" cy="42" r="29" fill="#ffe4a6"/>
    ${place(377,44,grin(0,0,.41,playing))}
    <path d="M363 34v3M378 34v3" stroke="${edge}" stroke-width="3" stroke-linecap="round"/>
    ${repeat(12, i => place(i * 37, 67 + i * 23 % 41, `
      <path d="M0 95V0H37V95" fill="${i % 2 ? '#253655' : '#382850'}"/>
      ${repeat(6, k => `<rect x="${7 + k % 2 * 16}" y="${6 + Math.floor(k / 2) * 14}" width="7" height="8" fill="#ffc370"/>`)}`))}
    <path d="M0 0Q208 55 432 0" fill="none" stroke="${edge}" stroke-width="3"/>
    ${repeat(13, i => place(12 + i * 34, 8 + 26 * (1 - ((i - 6) / 6) ** 2),
      `<circle r="6" fill="${accents[(i + season) % accents.length]}" stroke="${edge}" stroke-width="2"/>`))}
    <rect y="128" width="432" height="44" fill="#e78c66"/>
    <path d="M0 150H432V172H0Z" fill="#8c354b"/>
    ${repeat(11, i => `<circle cx="${i * 40 + 17}" cy="161" r="5" fill="#ffd984"/>`)}
    ${repeat(amount, i => place(216 + (i - (amount - 1) / 2) * 98, 138,
      `<ellipse rx="38" ry="6" fill="#913a58"/>${musician(i,playing,!!ready)}`, 1.08))}
    ${playing ? repeat(5, i => place(23 + 84 * i, 52 + i % 2 * 11, `
      <g fill="#fff6bd"><path d="M0 0V-17L13-14V-9L3-12V1Z"/><ellipse cx="-3" rx="6" ry="4"/></g>`)) : ''}
  `)
}

/** A single short phrase on request. Each guest brings another part. */
function playTune({ prefs }: SceneContext, voices: number) {
  if (prefs.muteAll || prefs.effectsMuted || !prefs.effectsVolume || typeof AudioContext === 'undefined') return
  let context: AudioContext | undefined
  try {
    const audio = context = new AudioContext()
    const close = () => { if (audio.state !== 'closed') void audio.close().catch(() => {}) }
    if (audio.state === 'suspended') void audio.resume().catch(close)
    const lines = [[131, 196, 131, 196, 262], [784, 0, 659, 0, 784],
      [0, 330, 392, 440, 523], [523, 659, 784, 659, 523]]
    lines.slice(0, voices).forEach((line, i) => {
      line.forEach((pitch, beat) => {
        if (!pitch) return
        const note = audio.createOscillator()
        note.type = i % 2 === 0 ? 'triangle' : 'sine'
        const envelope = audio.createGain()
        const at = audio.currentTime + beat * .22
        note.frequency.value = pitch
        envelope.gain.setValueAtTime(0, at)
        envelope.gain.linearRampToValueAtTime(.04 * prefs.effectsVolume, at + .018)
        envelope.gain.exponentialRampToValueAtTime(.0001, at + .31)
        note.connect(envelope).connect(audio.destination)
        if (beat === 4 && i === voices - 1) note.onended = close
        note.start(at)
        note.stop(at + .32)
      })
    })
  } catch { void context?.close().catch(() => {}) }
}

export function band(ctx: SceneContext) {
  const { progress, audio, prefs } = ctx
  const { ready, next, turn } = tour(progress)
  const name = t(player(turn, 'name'))
  const root = h('div', 'mh-band')
  const stage = h('div', 'mh-concert')
  stage.innerHTML = rooftop(progress, false)
  const copy = h('div', 'mh-bill')
  const title = h('strong', '', t('hotel.roof.title'))
  const key = ready === hotelBandSize ? 'hotel.roof.together'
    : next.length === missions.length ? 'hotel.roof.arrival' : 'hotel.roof.next'
  const invite = h('p', '', t(key, { name }))
  audio.attachHoldToHear(invite, key, { name })
  const places = h('div', 'mh-tickets')
  copy.append(title, invite, places)
  if (ready < hotelBandSize && next.length < missions.length) {
    for (const service of next) {
      const place = t(service.nameKey)
      const destination = h('button', 'mh-button', place)
      destination.type = 'button'
      destination.setAttribute('aria-label', t('hotel.roof.room', { name, place }))
      audio.attachHoldToHear(destination, 'hotel.roof.room', { name, place })
      destination.addEventListener('click', () => ctx.open(service.id))
      places.append(destination)
    }
  }
  if (ready) {
    const show = h('button', 'mh-button')
    show.type = 'button'
    show.append(svgIcon('music', 22), h('span', '', t('hotel.roof.show')))
    audio.attachHoldToHear(show, 'hotel.roof.show')
    const sound = h('p')
    sound.setAttribute('role', 'status')
    let last = -Infinity
    show.addEventListener('click', () => {
      if (performance.now() - last < 1250) return
      last = performance.now()
      stage.classList.toggle('mh-motion', motionAllowed(prefs))
      stage.innerHTML = rooftop(progress, true)
      sound.textContent = t('hotel.roof.' + ready)
      playTune(ctx, ready)
    })
    places.append(show)
    copy.append(sound)
  }
  root.append(stage, copy)
  return root
}
