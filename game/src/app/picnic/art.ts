import type { PicnicFruit } from '@core/session/picnic';
import { h } from '@ui/overlays/dom';

// The same three silhouettes appear in the invitation, plates and table.
const illustrations: Record<PicnicFruit, string> = {
  apples: `
    <path d="M15.5 12Q17 5 13 3" stroke="#7b482c" stroke-width="2.5" fill="none"/>
    <path d="M16 9Q17 1 26 2Q25 9 16 9Z" fill="#346c3d"/>
    <path d="M16 10C4 4 0 17 8 27Q11 31 16 28Q22 31 25 26C32 15 27 5 16 10Z" fill="#86b438" stroke="#41772b" stroke-width="1.4"/>
    <path d="M9 18Q9 13 13 13" stroke="#ddec9a" stroke-width="2.6" fill="none"/>
  `,
  strawberries: `
    <path d="M16 29C10 29 -4 7 13 7H20C36 9 21 29 16 29Z" fill="#d44839" stroke="#9b362d" stroke-width="1.5"/>
    <path d="M5 10L11 5L9 2L16 5L21 1L20 6L27 9L20 10L16 15L13 10Z" fill="#3c773f"/>
    <path d="M10 14V15M15 18V19M21 14V15M18 22V23" stroke="#ffe9a2" stroke-width="2"/>
  `,
  plums: `
    <path d="M14 12Q12 6 19 2" stroke="#623c2b" stroke-width="2" fill="none"/>
    <path d="M14 8Q4 10 4 2Q13 1 14 8Z" fill="#579345"/>
    <ellipse cx="16" cy="18" rx="10" ry="11.6" fill="#87588a" stroke="#572f62" stroke-width="1.5"/>
    <path d="M10 16Q10 12 14 11" stroke="#dcb6df" stroke-width="2.7" fill="none"/>
    <path d="M17 7Q24 19 17 29" stroke="#683569" stroke-width="1.5" fill="none"/>
  `,
};

export function fruitArt(fruit: PicnicFruit, count = 1) {
  const row = h('span', 'picnic-fruit');
  row.setAttribute('aria-hidden', 'true');
  row.style.setProperty('--cols', String(count > 3 ? Math.ceil(count / 2) : count));
  for (let i = 0; i < count; i++) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 32 32');
    svg.setAttribute('stroke-linecap', 'round');
    svg.innerHTML = illustrations[fruit];
    row.append(svg);
  }
  return row;
}
