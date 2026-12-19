import { picture } from './art';

export function rainArt(litres: number, caught: boolean) {
  const ticks = Array.from({ length: 6 }, (_, i) =>
    `<path d="M37 ${71 - i * 7}h9" stroke="#fff4d4" stroke-width="2"/>`).join('');
  return picture(`<path d="M20 24C4 21 12 4 28 10Q43-6 56 10C78 8 78 25 66 25Z" fill="#bddde0" stroke="#467a84" stroke-width="2"/>
    <path d="M29 27l-3 5m17-5-3 5m18-5-3 5" stroke="#3696bd" stroke-width="3"/>
    <rect x="24" y="33" width="59" height="50" rx="8" fill="#2d605a"/>
    <rect x="31" y="36" width="45" height="42" rx="3" fill="#163d40"/>
    <path d="M31 78v-${litres * 7}h45v${litres * 7}Z" fill="#45b8cd"/>
    ${ticks}
    <path d="M21 35H85M24 81H82" stroke="#74452b" stroke-width="5"/>
    <path d="M81 68h10v6" stroke="#e0a84a" stroke-width="5" fill="none"/>
    ${caught ? '' : '<path d="M9 19H4M13 8L9 4" stroke="#e6a42e" stroke-width="3"/>'}`);
}

export function compostArt(ready: boolean) {
  return picture(`<path d="M10 38Q20 11 44 24Q64 4 89 38" fill="${ready ? '#70452c' : '#d5a451'}"/>
  <path d="M12 35H88L81 79H19Z" stroke="#874a2b" fill="#ba6937" stroke-width="3"/>
  <path d="M15 45H85M17 58H83M21 71H79" stroke="#e7a359" stroke-width="9"/>
  <path d="M24 34L30 80M77 34L71 80" stroke="#7b4329" stroke-width="5"/>
  ${ready ? '<path d="M50 26Q28 27 29 9Q47 6 50 26M50 26Q50 4 70 4Q70 22 50 26" fill="#65a342" stroke="#336c39" stroke-width="2"/>' :
    '<path d="M25 27L18 12M37 29L49 16M58 20L54 11M70 25L81 12" stroke="#ba802d" stroke-width="4"/>'}`);
}

export function potArt(index: number, amount: number, cut: boolean) {
  const open = amount === index + 1 && (!cut || index === 2);
  const petals = Array.from({ length: index === 1 ? 5 : 10 }, (_, i) =>
    `<ellipse cy="-11" ry="10" rx="${index === 1 ? 10 : 5}" transform="rotate(${i * (index === 1 ? 72 : 36)})"/>`).join('');
  return picture(`<ellipse cx="50" cy="79" rx="31" ry="5" fill="#633418" opacity=".16"/>
    <path d="M28 49H72L65 79H35Z" fill="#bd6034" stroke="#8c4123" stroke-width="2"/>
    <rect x="24" y="45" width="52" height="10" rx="3" fill="#e8914b"/>
    <ellipse cx="50" cy="46" rx="22" ry="4" fill="#624026"/>
    <path d="M50 46Q29 44 30 30Q45 30 50 46M50 46Q53 31 72 31Q71 46 50 46" fill="#559541" stroke="#2d623b" stroke-width="2"/>
    ${open ? `<path d="M50 46V21" stroke="#346537" stroke-width="4"/>
    <g transform="translate(50 22)" fill="${['#fffdf4','#f46649','#ffca28'][index]}" stroke="#995528" stroke-width="1.1">${petals}
      <circle r="${index === 2 ? 11 : 7}" fill="${index ? '#643429' : '#faba1b'}"/></g>` : ''}
    ${Array.from({ length: index + 1 }, (_, i) =>
      `<circle cx="${50 + (i - index / 2) * 10}" cy="65" r="4" fill="${i < amount ? '#27b3df' : '#fff6cf'}" stroke="#463928"/>`).join('')}`);
}
