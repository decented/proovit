import { bean, beanPath, flowerHead, picture } from './art';

// Every shape is authored here. Only clamped counts and fixed layout numbers enter the markup.

const round = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, max: number) => (Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);

const vacantBean = `<path d="${beanPath}" fill="#f4f8da" fill-opacity=".8" stroke="#5e2941" stroke-width="1.1" stroke-dasharray="1.6 2.8"/>`;

/** A ruffled ellipse: lettuce edges. */
function frill(cx: number, cy: number, rx: number, ry: number, count: number, bulge: number) {
  const at = (angle: number, grow: number) =>
    `${round(cx + rx * grow * Math.cos(angle))} ${round(cy + ry * grow * Math.sin(angle))}`;
  const step = (Math.PI * 2) / count;
  let d = `M${at(0, 1)}`;
  for (let i = 0; i < count; i++) d += `Q${at(step * (i + 0.5), bulge)} ${at(step * (i + 1), 1)}`;
  return `${d}Z`;
}

// Roll on its plate, drawn in a 100 x 96 box; the plate's centre is (50, 72).
const plate = `<ellipse cx="50" cy="76" rx="47" ry="18" fill="#402818" opacity=".2"/>
<ellipse cx="50" cy="72" rx="47" ry="19" fill="#fffaf0" stroke="#2e6a86" stroke-width="3"/>
<ellipse cx="50" cy="72" rx="41.5" ry="15.5" fill="none" stroke="#e9b43c" stroke-width="1.3"/>
<ellipse cx="50" cy="74" rx="34" ry="11.5" fill="#f2e8cf"/>`;
const lid = `<g transform="rotate(-7 50 40)"><path d="M17 40C15 18 32 6 50 6C68 6 85 18 83 40Q50 47 17 40Z" fill="#d98f45" stroke="#8a4b22" stroke-width="2"/>
<path d="M27 22Q37 12 52 12" fill="none" stroke="#f5c983" stroke-width="3.5"/>
<path d="M20 39.5Q50 45.5 80 39.5" fill="none" stroke="#f8e3b0" stroke-width="3"/></g>`;
const base = `<path d="M14 57C14 75 30 81 50 81C70 81 86 75 86 57Z" fill="#d98f45" stroke="#8a4b22" stroke-width="2"/>
<path d="M23 71Q50 80 77 71" fill="none" stroke="#f0b868" stroke-width="2"/>
<ellipse cx="50" cy="57" rx="35" ry="11" fill="#f8e3b0" stroke="#b8702f" stroke-width="2"/>`;
const lettuce = `<path d="${frill(50, 53, 36, 11, 16, 1.24)}" fill="#67a934" stroke="#245634" stroke-width="2" stroke-linejoin="round"/>
<path d="${frill(50, 56, 29, 7.5, 13, 1.22)}" fill="#88cb48" stroke="#317c3b" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M22 56Q28 53 34 57M66 57Q72 53 78 56M44 62Q50 59.5 56 62" fill="none" stroke="#edf890" stroke-width="1.6"/>`;

function roll(beans: number) {
  const slots = [33, 69].map((x, i) =>
    `<g transform="translate(${x} 50) rotate(-8) scale(1.15)">${i < beans ? bean : vacantBean}</g>`).join('');
  return plate + lid + base + lettuce + slots;
}

/** One open roll on an enamel plate with 0, 1 or 2 beans; empty bean places are dashed. */
export function rollArt(beans: number) {
  return picture(roll(clamp(beans, 2)), '0 0 100 96');
}

// --- The lunch on the green, 400 x 180 ---

const sky = `<path d="M0 0H400V100H0Z" fill="#e2f1ee"/><path d="M0 46H400V100H0Z" fill="#f1f5e2" opacity=".75"/>
<circle cx="150" cy="14" r="15" fill="#fff6cf" opacity=".6"/><circle cx="150" cy="14" r="9" fill="#ffe08a"/>
${[[78, 17, 1], [266, 12, .85]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity=".92">
<ellipse cy="4" rx="18" ry="5"/><circle cx="-7" r="7"/><circle cx="4" cy="-3" r="9"/><circle cx="13" cy="2" r="6"/></g>`).join('')}`;

const hills = `<path d="M0 76Q80 60 160 68Q230 74 290 62Q350 52 400 68V100H0Z" fill="#c8de9e"/>
<g fill="#6e9f4f"><circle cx="90" cy="66" r="6"/><circle cx="160" cy="64" r="5"/><circle cx="268" cy="60" r="5.5"/><circle cx="338" cy="56" r="5"/></g>
<path d="M90 72V68M160 69V66M268 65V62M338 60V58" stroke="#6b4a33" stroke-width="2"/>
<path d="M100 59H116V69H100Z" fill="#fff3c3"/><path d="M98 60L108 52L118 60Z" fill="#c25c42"/><path d="M111 55V51H114V57" fill="#8f3a2c"/>
<path d="M106 63H110V69H106Z" fill="#6f4a32"/><path d="M101.5 62H104.5V65H101.5ZM111.5 62H114.5V65H111.5Z" fill="#376953"/>
<path d="M123 61H137V70H123Z" fill="#fff3c3"/><path d="M121 62L130 55L139 62Z" fill="#b74d37"/><path d="M128 65H132V70H128Z" fill="#376953"/>
<path d="M278 54H300V64H278Z" fill="#b74d37"/><path d="M276 55L280 48L289 44L298 48L302 55Z" fill="#7d3529"/>
<path d="M284 64V58H294V64M284 58L294 64M294 58L284 64" fill="none" stroke="#fff3df" stroke-width="1"/>
<path d="M305 48H313V64H305Z" fill="#e8dcc3"/><path d="M305 48Q309 41 313 48Z" fill="#8fa6a8"/>
<path d="M0 90Q100 78 200 88Q300 98 400 82V100H0Z" fill="#a9cf70"/>
<path d="M0 98Q200 90 400 98V180H0Z" fill="#93c35e"/>`;

const bunting = (() => {
  const colours = ['#e9725d', '#f2c14e', '#fff4d6', '#7fb3c8'];
  const swags: [number, number, number, number, number, number][] = [[36, 26, 118, 38, 200, 22], [200, 22, 282, 38, 364, 26]];
  let rope = '';
  let flags = '';
  let k = 0;
  for (const [x0, y0, cx, cy, x1, y1] of swags) {
    rope += `M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`;
    for (let i = 0; i < 7; i++) {
      const t = 0.14 + i * 0.12;
      const u = 1 - t;
      const x = round(u * u * x0 + 2 * t * u * cx + t * t * x1);
      const y = round(u * u * y0 + 2 * t * u * cy + t * t * y1);
      flags += `<path d="M${round(x - 5)} ${y}H${round(x + 5)}L${x} ${round(y + 10)}Z" fill="${colours[k++ % colours.length]}" stroke="#8a5a3a" stroke-width=".8" stroke-linejoin="round"/>`;
    }
  }
  return `<path d="${rope}" fill="none" stroke="#8a5a3a" stroke-width="1.2"/>${flags}`;
})();

const tree = `<ellipse cx="22" cy="104" rx="18" ry="4" fill="#3f6b30" opacity=".25"/>
<path d="M22 104V62" stroke="#7b4a2d" stroke-width="6"/>
<g fill="#5c9645"><circle cx="22" cy="46" r="21"/><circle cx="6" cy="60" r="13"/><circle cx="38" cy="60" r="13"/></g>
<circle cx="15" cy="39" r="9" fill="#78b05a"/>`;
const trees = `${tree}<g transform="translate(400 0) scale(-1 1)">${tree}</g>`;

const hamper = `<ellipse cx="19" cy="125" rx="17" ry="3.5" fill="#3f6b30" opacity=".3"/>
<path d="M9 106Q19 92 29 106" fill="none" stroke="#8a5426" stroke-width="2.5"/>
<rect x="5" y="107" width="28" height="17" rx="3" fill="#d89a52" stroke="#8a5426" stroke-width="2"/>
<path d="M7 116H31M7 121H31M12 111V123M19 111V123M26 111V123" stroke="#b5743a" stroke-width="1"/>
<rect x="4" y="104" width="30" height="6" rx="2" fill="#c9843e" stroke="#8a5426" stroke-width="2"/>
<path d="M5 132l2-6 2 6M38 130l1.5-5 1.5 5" fill="none" stroke="#6c9c44" stroke-width="1.5"/>`;

const hat = `<ellipse cx="384" cy="123" rx="15" ry="3.5" fill="#3f6b30" opacity=".3"/>
<ellipse cx="384" cy="120" rx="15" ry="4.5" fill="#efcf7d" stroke="#a0712f" stroke-width="1.5"/>
<path d="M375 119Q375 107 384 107Q393 107 393 119Q384 122 375 119Z" fill="#f3d98e" stroke="#a0712f" stroke-width="1.5"/>
<path d="M375.3 116Q384 119 392.7 116" fill="none" stroke="#2e6a86" stroke-width="3"/>
<path d="M363 133l1.5-5 1.5 5M392 134l2-6 2 6" fill="none" stroke="#6c9c44" stroke-width="1.5"/>`;

// A gingham cloth in perspective: top edge 40-360 at y 98, bottom edge 8-392 at y 178.
const cloth = (() => {
  const edge = (y: number) => 32 * (y - 98) / 80;
  let checks = '';
  for (let k = 0; k < 10; k += 2) {
    checks += `M${40 + 32 * k} 98H${56 + 32 * k}L${round(27.2 + 38.4 * k)} 178H${round(8 + 38.4 * k)}Z`;
  }
  for (const [top, bottom] of [[98, 108], [119, 131], [145, 160]] as const) {
    checks += `M${round(40 - edge(top))} ${top}H${round(360 + edge(top))}L${round(360 + edge(bottom))} ${bottom}H${round(40 - edge(bottom))}Z`;
  }
  return `<path d="M40 98H360L392 178H8Z" fill="#d9644f"/>
<path d="${checks}" fill="#fff0da" opacity=".36"/>
<path d="M44 101.5H356L385 174H15Z" fill="none" stroke="#fff0da" stroke-width="1" stroke-dasharray="3 3" opacity=".85"/>
<path d="M40 98H360L392 178H8Z" fill="none" stroke="#a9473a" stroke-width="2" stroke-linejoin="round"/>`;
})();

const blooms: [number, number][][] = [[], [[0, -44]], [[-14, -38], [14, -38]], [[-22, -28], [0, -44], [22, -28]]];
const bloomColours = ['#ff8844', '#e85073', '#ffbf2e'];

/** An enamel jug at the back of the cloth, its mouth at (200, 98). */
function jug(count: number) {
  const heads = blooms[count] ?? [];
  const stems = heads.map(([x, y]) => `M0 0Q${round(x * 0.3)} ${round(y * 0.5)} ${x} ${y}`).join('');
  const leaves = count ? `<path d="M0-1Q-12-10-16-4Q-8 1 0-1M0-1Q12-10 16-4Q8 1 0-1" fill="#60ad4e" stroke="#225937" stroke-width="1"/>` : '';
  return `<ellipse cx="200" cy="124" rx="17" ry="3.5" fill="#402818" opacity=".22"/>
<g transform="translate(200 98)">
<path d="M-10 0L-16-3L-11 4Z" fill="#fffaf0" stroke="#2e6a86" stroke-width="2" stroke-linejoin="round"/>
<path d="M11 4C21 4 22 16 13 19" fill="none" stroke="#2e6a86" stroke-width="3"/>
<path d="M-10 0C-15 9-15 19-11 26H11C15 19 15 9 10 0Z" fill="#fffaf0" stroke="#2e6a86" stroke-width="2" stroke-linejoin="round"/>
<path d="M-12.6 9H12.6" stroke="#e9b43c" stroke-width="1.5" stroke-linecap="butt"/>
<path d="M-12.4 21.5H12.4" stroke="#2e6a86" stroke-width="2" stroke-linecap="butt"/>
<ellipse rx="10" ry="2.6" fill="#2e6a86"/>
${stems ? `<path d="${stems}" fill="none" stroke="#245937" stroke-width="2.5"/>` : ''}
<path d="M-10 0Q0 3.2 10 0" fill="none" stroke="#2e6a86" stroke-width="2.2"/>
${leaves}
${heads.map(([x, y], i) => `<g class="lunch-flower" transform="translate(${x} ${y}) scale(.45)">${flowerHead(bloomColours[i] ?? '#ff8844', 3)}</g>`).join('')}
</g>`;
}

const tables: Record<2 | 4 | 6, { scale: number; xs: number[] }> = {
  2: { scale: 0.62, xs: [120, 280] },
  4: { scale: 0.55, xs: [71, 157, 243, 329] },
  6: { scale: 0.5, xs: [50, 110, 170, 230, 290, 350] },
};
const fullRoll = roll(2);

/** The village lunch: 2, 4 or 6 plates, each a roll with two beans, and 0-3 flowers in the jug. */
export function lunchArt(guests: number, flowers: number) {
  const seats = !Number.isFinite(guests) || guests <= 2 ? 2 : guests <= 4 ? 4 : 6;
  const { scale, xs } = tables[seats];
  const plates = xs.map(x => {
    const y = 150 + 6 * ((x - 200) / 150) ** 2;
    return `<g class="lunch-plate" transform="translate(${round(x - 50 * scale)} ${round(y - 72 * scale)}) scale(${scale})">${fullRoll}</g>`;
  }).join('');
  return picture(sky + hills + bunting + trees + hamper + hat + cloth + jug(clamp(flowers, 3)) + plates, '0 0 400 180');
}
