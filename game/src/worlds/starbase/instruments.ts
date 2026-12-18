import type { Device } from './device'
import { moonRock } from './tokens'

/** The unnumbered instruments follow the visible apparatus. No canonical
 * answer is available here, even for a half-loaded rover or uneven shares. */
function reading(id: string, device: Device) {
  switch (device.kind) {
    case 'rack': {
      const moved = device.slots.length
      const current = device.operation === 'subtraction'
        ? id === 'rover' ? moved : device.start - moved
        : device.start + moved
      return current / device.capacity
    }
    case 'banks': {
      let connected = 0
      let installed = 0
      device.panels.forEach((panels, i) => {
        installed += panels
        if (device.active[i]) connected += panels
      })
      return connected / installed
    }
    case 'domes': {
      const sent = device.bottles.reduce((sum, n) => sum + n, 0)
      return sent / (device.reserve + sent)
    }
    case 'cargo': return device.aboard / device.capacity
  }
}

export function updateInstruments(root: HTMLElement, id: string, device: Device) {
  root.style.setProperty('--sb-level', String(reading(id, device) || 0))
  if (device.kind !== 'cargo') return
  const load = root.querySelector('[data-onboard]')!
  while (load.childElementCount > device.aboard) load.lastElementChild!.remove()
  // Leave the earlier rocks still when another is loaded. The physical
  // hopper has four columns and room for three rows.
  for (let i = load.childElementCount; i < device.aboard; i++) {
    const x = 9 + i % 4 * 17
    const y = 38 - Math.floor(i / 4) * 15
    load.insertAdjacentHTML('beforeend', `<g transform="translate(${x} ${y}) scale(.45)"><g class="sb-boulder">${moonRock}</g></g>`)
  }
}

function cable(path: string) {
  return `<g stroke-linecap="round" fill="none">
    <path stroke="#1c2747" stroke-width="12" d="${path}"/>
    <path stroke="#6388c2" stroke-width="8" d="${path}"/>
    <path class="sb-supply" stroke="#87ffea" pathLength="100" stroke-dasharray="100" stroke-width="8" d="${path}"/>
  </g>`
}

export function instruments(id: string) {
  switch (id) {
    case 'launch':
      return `<path d="M135 99Q150 139 163 107" fill="none" stroke="#e8f4ff" stroke-width="6"/>
        <rect x="154" y="14" width="18" height="13" rx="3" fill="#d5e1f4"/>
        <rect x="146" y="22" width="34" height="90" rx="8" fill="#142947" stroke="#d4e0fa" stroke-width="5"/>
        <g transform="translate(151 106)">
          <rect class="sb-tank" y="-78" width="24" height="78" rx="3" fill="#ffb440"/>
        </g>
        <path d="M166 48 153 69H162L161 85 173 61H165Z" fill="#fffcd2" stroke="#7d391e" stroke-width="2"/>`
    case 'array':
      return `${cable('M29 80V104Q29 121 48 121H145Q166 121 166 103V92')}
        <circle cx="166" cy="90" r="16" stroke="#364675" stroke-width="3" fill="#fff2a0"/>
        <path fill="#704630" d="M168 76L158 92H165L163 104 175 86H168Z"/>`
    case 'habitat':
      return `${cable('M12 86A84 80 0 0 1 180 86')}
        <path d="M12 82V92M180 82V92" fill="none" stroke="#d4e7ff" stroke-width="16" stroke-linecap="round"/>
        <path d="M12 82V92M180 82V92" fill="none" stroke="#4062a4" stroke-width="6" stroke-linecap="round"/>`
    default:
      return `<g data-onboard=""></g>
        <path d="M8 49V56H79V49" stroke-width="6" stroke="#ffce7e" stroke-linejoin="round" fill="none"/>
        <rect x="33" y="62" width="74" height="12" rx="5" fill="#1a294b" stroke="#713e54" stroke-width="2"/>
        <g transform="translate(37 65)"><rect class="sb-load-line" width="66" height="6" rx="3" fill="#86fff0"/></g>`
  }
}
