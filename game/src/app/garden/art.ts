import type { Crop, Destination, Produce } from '@core/session/garden';

// All paths are authored here. No saved text or translated strings enter the SVG.
export function picture(content: string, viewBox = '0 0 100 86') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('stroke-linecap', 'round');
  svg.innerHTML = content;
  return svg;
}

const shadow = '<ellipse cx="50" cy="73" rx="36" ry="8" fill="#402818" opacity=".26"/>';
const leaf = '<path d="M0 0Q-9-24-29-18Q-25 3 0 0" fill="#60ad4e" stroke="#225937" stroke-width="2"/><path d="M0 0L-18-13" stroke="#bde16b" stroke-width="2"/>';
export const flowerHead = (colour: string, stroke = 1.5) => `<path d="M0-10C7-25 18-16 11-6C29-6 24 10 12 7C21 22 4 25 0 12C-8 26-21 17-12 6C-28 8-25-9-11-6C-18-21-3-23 0-10" fill="${colour}" stroke="#923f31" stroke-width="${stroke}"/><circle r="7.5" fill="#743524"/><circle r="5.7" cy="-1" fill="#ffcc40"/>`;
const lettuce = `<path fill="#67a934" stroke="#245634" stroke-width="3" d="M45 75Q12 78 12 59Q-2 38 18 35Q11 15 33 18Q46-6 63 16Q88 9 86 37Q106 50 86 62Q81 81 45 75Z"/>
<path d="M49 70C12 51 19 22 49 31C66 12 97 41 61 66Z" fill="#c4df49" stroke="#3b802f" stroke-width="3"/>
<path d="M16 47Q38 39 52 67Q61 40 90 44Q88 75 51 77Q25 79 16 47" fill="#88cb48" stroke="#317c3b" stroke-width="3"/>
<path d="M32 55L51 72L74 53M42 39Q58 31 65 41" fill="none" stroke="#edf890" stroke-width="4"/>`;
const flowers = `<path d="M49 74L25 39M49 74L53 25M49 74L78 44" stroke="#245937" stroke-width="5"/>
<g transform="translate(49 73)">${leaf}</g><g transform="translate(49 73) scale(-1 1)">${leaf}</g>
<g transform="translate(24 38) scale(.9)">${flowerHead('#ff8844')}</g><g transform="translate(76 42) scale(.88)">${flowerHead('#ffaf25')}</g><g transform="translate(53 24)">${flowerHead('#fff4d6')}</g>`;
const vines = `<path d="M28 74L39 8M73 74L62 8M26 17H75M23 46H78" stroke="#6a3826" stroke-width="8"/><path d="M28 74L39 8M73 74L62 8M26 17H75M23 46H78" stroke="#e5ad62" stroke-width="4"/>
<path d="M40 74C9 45 75 33 39 9M62 74Q80 49 61 25" fill="none" stroke="#27663a" stroke-width="5"/>
<g transform="translate(39 42)">${leaf}</g><g transform="translate(58 34) scale(-1 1)">${leaf}</g>
<g transform="translate(60 70) scale(-1 1)">${leaf}</g><g transform="translate(41 70)">${leaf}</g>`;
const pods = '<path d="M44 26Q65 57 35 65Q44 51 37 32ZM68 31Q99 43 78 68Q79 53 63 38Z" fill="#a3d83e" stroke="#255934" stroke-width="2.5"/>';
const bee = `<g stroke="#442c22" stroke-width="3"><path fill="#e5ffff" d="M49 39C5 17 38-9 48 30C65-8 83 23 49 39Z"/><ellipse cx="50" cy="49" rx="29" ry="18" fill="#ffcb33"/><path d="M39 33Q30 49 39 65M54 33Q45 49 54 65" fill="none" stroke-width="7"/><circle cx="67" cy="44" r="3"/></g>`;

export function cropArt(crop: Crop | null, ripe = false) {
  if (!crop) return picture('<path d="M36 44H64M50 30V58" stroke="#ffebc3" stroke-width="6"/>');
  return picture(shadow + (crop === 'lettuce' ? lettuce : crop === 'flowers' ? flowers
    : vines + (ripe ? pods : `<g transform="translate(38 21) scale(.46)">${flowerHead('#ff6153')}</g><g transform="translate(68 44) scale(.5)">${flowerHead('#ff6153')}</g>`)));
}

export function beeArt() {
  return picture(bee);
}

export const beanPath = 'M-9-6C-2-14 13-9 10 2C9 11-9 14-7 5Q-3 2-8 1Q-13 0-9-6';
export const bean = `<path d="${beanPath}" fill="#964763" stroke="#5e2941" stroke-width="2"/><path d="M-5-5Q0-8 5-5" fill="none" stroke="#ffc3b8" stroke-width="2"/>`;
export function basketArt(full: boolean) {
  return picture(`<path d="M12 44Q50-29 88 44" fill="none" stroke="#a15c2e" stroke-width="6"/>
  <g transform="translate(26 3) scale(.48)">${lettuce}</g>
  <g transform="translate(24 30) scale(.66)">${flowerHead('#ff9343')}</g><g transform="translate(75 29) scale(.66)">${flowerHead('#fff5d8')}</g>
  <path d="M6 38H94L85 79H15Z" fill="#eab65f" stroke="#75401e" stroke-width="3"/>
  <path d="M14 70H86M10 46H90" stroke="#c2843c" stroke-width="4"/>
  ${[21,40,60,79].map(x => `<g transform="translate(${x} 58) scale(.82)">${full ? bean : '<circle r="10" fill="#fff4ce" stroke="#83431d" stroke-width="2" stroke-dasharray="3 4"/>'}</g>`).join('')}`);
}

export function deliveryArt(where: Destination, stock: Produce, growing: boolean, inBloom = false) {
  const background = {
    pantry: '<path fill="#90542e" d="M0 12H200V87H0Z"/><path fill="#ffd389" d="M7 20H193V78H7Z"/>',
    picnic: '<path fill="#da6251" d="M0 34H200V87H0Z"/><path d="M0 55H200M0 77H200M22 34V87M62 34V87M102 34V87M142 34V87M182 34V87" stroke="#fff0da" stroke-width="10" opacity=".55"/>',
    neighbour: '<path fill="#fff3c3" d="M28 27H96V76H28Z"/><path d="M18 31L62 1L106 31Z" fill="#b74d37"/><path fill="#376953" d="M41 42H59V76H41Z M69 40H85V53H69Z"/><path fill="#a8cd66" d="M0 68H200V88H0Z"/><path fill="#97502e" d="M88 61H195V67H88Z M96 65H103V80H96Z M180 65H187V80H180Z"/>',
  };
  const goods = [
    ...(stock.lettuce ? [lettuce] : []), ...(stock.beans > Number(growing) ? [`<g transform="translate(50 50) scale(3)">${bean}</g>`] : []),
    ...(stock.flowers > Number(inBloom) ? [flowers] : []),
  ];
  const cottage = where === 'neighbour';
  const size = growing ? 23 : cottage ? 35 : 61;
  const newPlant = growing ? `<g transform="translate(69 25) scale(.76)">${vines + pods}</g>` : '';
  const border = inBloom ? `<g transform="translate(-2 45) scale(.49)">${flowers}</g>` : '';
  return picture(background[where] + newPlant + border + goods.map((art, i) =>
    `<g transform="translate(${(growing ? 160 : cottage ? 141 : 100) + size * (i - goods.length / 2)} ${growing ? 44 : cottage ? 34 : 29}) scale(${size / 100})">${shadow + art}</g>`).join(''), '0 0 200 88');
}

/** Individual pieces for counting what is still on the stall. */
export function pieceArt(crop: Crop) {
  switch (crop) {
    case 'beans': return picture(bean, '-13 -13 26 26');
    case 'flowers': return picture(flowerHead('#ff9041'), '-24 -24 48 48');
    case 'lettuce': return picture(lettuce);
  }
}

export function pairArt(tied: boolean) {
  const spread = tied ? 8 : 23;
  return picture(shadow + `
    <path d="M27 30L${50 + spread} 72M73 30L${50 - spread} 72" stroke="#296438" stroke-width="5"/>
    <g transform="translate(27 28)">${flowerHead('#ff8844')}</g>
    <g transform="translate(73 28)">${flowerHead('#fff4d6')}</g>` +
    (tied ? '<path d="M50 57Q17 38 33 65L50 57Q83 38 67 65Z" fill="#e85073" stroke="#8b2241" stroke-width="2"/><circle cx="50" cy="57" r="5" fill="#ffb3a9"/>' : ''));
}
