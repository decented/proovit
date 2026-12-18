/** The same moon rock moves from the supply rack into the rover. */
export const moonRock = `<path d="M3 24l5-11 9-8 13 3 7 15-5 9-16 3-11-3z" fill="#886590" stroke="#ffe5cc" stroke-width="2"/>
  <path d="M8 13l9-8 13 3-4 9z" fill="#ffd098"/>
  <path d="M8 13l18 4-10 12-11-3z" fill="#d68c77"/>
  <path d="M26 17l4-9 7 15-8 5z" fill="#b8756d"/>
  <path d="M11 22l4-5 4 2-3 4z" fill="#8c555d"/>`

/** Countable pieces. Geometry is deliberately simple at 32px. */
export function piece(id: string): string {
  let symbol: string
  switch (id) {
    case 'launch':
      symbol = `<rect x="16" y="2" width="9" height="8" rx="2" fill="#e7efff"/>
        <rect x="9" y="6" width="23" height="31" rx="5" stroke="#fff4d0" stroke-width="2" fill="#fb783a"/>
        <path d="M11 12h19v18H11z" fill="#ffb643"/>
        <path d="M22 11l-8 12h6l-1 7 8-12h-6z" fill="#74314c"/>
        <path d="M13 11v17" fill="none" stroke="#fff6da" stroke-width="2" opacity=".6"/>`
      break
    case 'array':
      symbol = `<rect x="3" y="6" width="34" height="28" rx="3" fill="#4165be" stroke="#d0f4ff" stroke-width="2"/>
        <path stroke="#a6ebff" d="M15 6v28M26 6v28M3 15h34M3 25h34"/>
        <path d="M4 7h23L4 21z" fill="#c6e9ff" opacity=".34"/>`
      break
    case 'habitat':
      symbol = `<rect x="14" y="2" width="12" height="7" rx="2" fill="#ffcb65"/>
        <rect x="10" y="8" width="20" height="29" rx="6" stroke="#e0ffff" stroke-width="2" fill="#208ab3"/>
        <path d="M11 16h18v13H11z" fill="#89f6fa"/>
        <path fill="#20578b" d="M20 17q-9 10 0 10 9 0 0-10"/>
        <path d="M14 14q0-4 6-4" stroke="#e8ffff" stroke-width="2" fill="none"/>`
      break
    default:
      symbol = moonRock
  }
  return `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">${symbol}</svg>`
}
