/**
 * The colony, drawn in layers from the ringed planet to the near rim.
 * All content is local vector geometry. Every instance owns its paint
 * servers so the picker and the active scene can appear together.
 */
import { instruments } from './instruments'

let sceneId = 0

function sky() {
  // Deliberately placed constellations, kept out of the bright horizon.
  const stars = [[31,90],[97,34],[153,100],[290,43],[335,90],[485,33],[724,61],[874,143],[925,49]]
  return `
    <path fill="url(#:sky)" d="M0 0h960v279H0z"/>
    <ellipse fill="url(#:dawn)" cx="334" cy="207" rx="358" ry="177"/>
    <g fill="#d2efff">
      ${Array.from({length: 83}, (_, i) => {
        const x = (i * 371 + 47) % 959
        const y = (i * i * 11 + i * 43) % 173
        return `<circle cx="${x}" cy="${y}" r="${i % 6 ? 1 : 1.7}" opacity=".${i % 7 + 3}"/>`
      }).join('')}
      ${stars.map(([x,y]) => `<path transform="translate(${x} ${y})" d="M0-6Q.8-.8 5 0 .8.8 0 6-.8.8-5 0-.8-.8 0-6"/>`).join('')}
    </g>
    <g transform="translate(776 99) rotate(-20)">
      <ellipse rx="144" ry="25" fill="none" stroke="#f7bd97" stroke-width="10" opacity=".8"/>
      <ellipse rx="166" ry="33" fill="none" stroke="#fbb899" stroke-width="2" opacity=".52"/>
      <circle r="70" fill="url(#:planet)"/>
      <g clip-path="url(#:planet-edge)">
        <path fill="#fff2be" opacity=".72" d="M-78-42Q-8-15 90-39V-23Q-8-4-78-27ZM-90-56Q-8-27 78-47V-43Q-8-21-90-50Z"/>
        <path fill="#c65472" opacity=".48" d="M-75-22Q-20-6 80-18V-7Q13 4-75-18ZM-74 26Q-20 52 75 27V45Q12 63-74 40Z"/>
        <path fill="#f2a485" d="M-74 55Q-26 66 70 51V56Q-22 73-74 59Z"/>
        <path fill="#46448d" opacity=".46" d="M3-70A70 70 0 0 1-25 70Q60 22 3-70"/>
        <circle r="70" fill="none" stroke="#ffe8b8" stroke-width="3" opacity=".56"/>
      </g>
      <path d="M-144 0a144 25 0 0 0 288 0" fill="none" stroke="#ffd9a7" stroke-width="11"/>
      <path d="M-166 0a166 33 0 0 0 332 0" fill="none" stroke="#ffdfba" stroke-width="2"/>
      <circle cx="-128" cy="-51" r="8" fill="url(#:planet)"/>
    </g>
    <g transform="translate(191 84)">
      <circle r="29" fill="#b6eefa"/>
      <path d="M-23-17A29 29 0 1 1 3 29Q22-10-23-17" fill="#6d87d5"/>
      <path fill="#88c2e9" d="M-22-7a6 4 0 1 0 12 1 6 4 0 1 0-12-1M-8 11a3 4 0 1 0 6 0 3 4 0 1 0-6 0"/>
    </g>
    <path d="M41 175Q161 72 335 56T608 72" fill="none" stroke="#c7edff" stroke-width="1.5" stroke-dasharray="3 8" opacity=".52"/>
  `
}

function landscape() {
  return `
    <path fill="#8460a2" d="M0 151 54 191 103 176 159 202 218 177 283 209 342 198 385 216 456 170 522 215 600 194 707 222 789 189 849 192 929 172 960 193V284H0Z"/>
    <path fill="#ffc38c" opacity=".67" d="M173 198 218 177 242 189 216 183ZM402 209 456 170 496 196 456 181 443 192 455 178Z"/>
    <path fill="#584781" d="M0 116 38 140 63 183 101 191 123 219 250 254 341 222 392 258 655 232 747 193 787 215 832 204 891 149 912 154 960 113V292H0Z"/>
    <path fill="#be678a" d="M0 116 38 140 63 183 29 155 45 185 0 161ZM670 232 747 193 732 220ZM803 236 891 149 873 199 851 210 844 232ZM898 203 960 113V181Z"/>
    <path fill="#332f60" d="M0 187 33 191 78 231 166 256 245 237 340 260 574 247 675 262 817 230 880 241 898 205 933 200 960 159V300H0Z"/>
    <path fill="url(#:floor)" d="M0 243Q162 273 297 252T558 248Q690 251 798 242T960 246V432H0Z"/>
    <path fill="#ef906d" d="M0 262Q75 271 208 268L61 278ZM168 349Q352 314 487 338L274 342ZM640 289Q860 259 960 275V288L843 274Z"/>
    <path fill="#ae4860" opacity=".6" d="M0 298 194 284 107 299ZM519 274 740 266 708 274ZM819 369 894 335 960 333V361ZM64 407 515 377 657 432H19Z"/>
    <path fill="none" stroke="#ffb67e" stroke-width="11" opacity=".55" d="M960 310Q855 311 854 333T577 365Q400 364 237 376"/>
    <path fill="none" stroke="#913b5e" stroke-width="5" stroke-dasharray="4 5" d="M960 310Q855 311 854 333T577 365Q400 364 237 376"/>
    <path fill="none" stroke="#8f3d5d" stroke-width="4" stroke-dasharray="4 6" d="M960 320Q865 316 863 340T577 375Q400 374 237 386"/>
    <g fill="#7c3b60" opacity=".64">
      <ellipse cx="86" cy="335" rx="37" ry="7"/>
      <ellipse cx="482" cy="387" rx="45" ry="11"/>
      <ellipse cx="740" cy="399" rx="14" ry="4"/>
      <ellipse cx="393" cy="264" rx="34" ry="4"/>
    </g>
    <path fill="none" stroke="#e88268" stroke-width="4" d="M50 336q24-10 73-1M439 388q47-16 88 1"/>
    <g fill="#ffc18a" opacity=".72">
      <ellipse cx="155" cy="302" rx="13" ry="2"/>
      <ellipse cx="680" cy="335" rx="37" ry="2"/>
      <ellipse cx="710" cy="344" rx="12" ry="1"/>
      <ellipse cx="517" cy="361" rx="15" ry="2"/>
      <ellipse cx="331" cy="362" rx="28" ry="2"/>
    </g>
  `
}

/** The same rocket docks in the valley and carries the keeper's fuel. */
function rocketHull() {
  return `
  <path fill="#50334e" d="M-28 153H28L35 181H-35Z"/>
  <path fill="#202744" d="M-33 168H33L35 181H-35Z"/>
  <path fill="#d4dbea" d="M-27 168H-14L-16 180H-29ZM-7 168H-1V180H-9Z"/>
  <path fill="#bd3b42" stroke="#632649" stroke-width="3" d="M-23 98C-65 109-66 148-61 170L-33 149H34L61 170Q73 113 23 98Z"/>
  <path fill="#ff803b" d="M-34 105Q-65 122-60 159L-48 140ZM38 111Q64 124 60 160L47 136Z"/>
  <path fill="url(#:hull)" stroke="#4b3254" stroke-width="3" d="M0 0C-49 36-51 103-31 155Q0 166 31 155C51 103 49 36 0 0Z"/>
  <path fill="#f65b39" d="M0 0Q-23 17-33 49Q0 39 33 49Q23 17 0 0Z"/>
  <path fill="#b83047" d="M0 0Q21 26 21 46L33 49Q23 17 0 0Z"/>
  <path fill="#ffe1a9" d="M-4 8Q-18 21-26 40L-20 39Z"/>
  <path d="M-34 49Q0 40 34 49" stroke="#ffd187" stroke-width="5" fill="none"/>
  <path d="M-37 128Q0 138 37 128L34 141Q0 150-34 141Z" fill="#ff7939"/>
  <path d="M-36 142Q0 152 36 142" stroke="#73364a" fill="none" stroke-width="3"/>
  <path d="M-13 109v8m6-8v8m6-8v8" stroke="#797da5" stroke-width="3" stroke-linecap="round"/>
  <circle cx="-5" cy="78" r="24" fill="#252950"/>
  <circle cx="-5" cy="78" r="21" fill="#d4e0f2"/>
  <circle cx="-5" cy="78" r="18" fill="url(#:window)"/>
  <path d="M-18 78Q-18 65-3 64" fill="none" stroke="#d3ffff" stroke-linecap="round" stroke-width="4"/>
  <path d="M-5 137Q-13 153-4 171Q4 155-5 137" fill="#ce3549"/>
  <path d="M-5 137Q-13 153-4 171Z" fill="#ff8947"/>
  `
}

function dome(growing: boolean, live = false) {
  return `
  <ellipse cx="15" cy="13" rx="124" ry="17" fill="#632f56" opacity=".64"/>
  <path fill="#283563" d="M-83-21H83V13Q0 34-83 13Z"/>
  <path fill="#d6e7f6" d="M-90-29H90V2Q0 28-90 2Z"/>
  <path fill="#8694bf" d="M21-10H90V2Q63 11 21 14Z"/>
  <path fill="url(#:glass)" stroke="#343c68" stroke-width="4" d="M-91-26A91 91 0 0 1 91-26Q0-4-91-26"/>
  ${growing || live ? `<g transform="translate(0 -16)"><g${live ? ' class="sb-sprouts"' : ''}><g transform="translate(0 16)" fill="#83f5c0">
    <path d="M-53-15V-45Q-70-47-68-62Q-48-61-53-45Q-44-63-31-59Q-33-42-51-43V-14Z"/>
    <path d="M33-18V-64Q18-65 14-81Q35-82 33-64Q39-81 58-79Q57-63 35-63V-18Z"/>
    </g></g></g>` : ''}
  <path d="M-84-58Q1-46 84-58M-69-87Q-3-77 69-87M-6-117Q-52-96-48-17M6-117Q52-96 48-17M0-116V-17"
    fill="none" stroke="#caf7fa" opacity=".53" stroke-width="3"/>
  <path d="M-75-64Q-56-103-20-105M-81-43l2-8" stroke="#e3ffff" fill="none" stroke-width="7" stroke-linecap="round"/>
  <path d="M-93-32Q0-8 93-32V-18Q0 8-93-18Z" fill="#f7f0d4" stroke="#34315d" stroke-width="3"/>
  <path fill="#596797" d="M-79-9L-55-5V6L-79 2ZM36-3L77-9V2L36 8Z"/>
  <path d="M-68-6v9m6-8v9M43-2v8m10-10v9m10-10v9" stroke="#91fff2" stroke-width="4"/>
  <path d="M-34 16v-20a21 21 0 0 1 42 0v24" fill="#343563" stroke="#fbca76" stroke-width="6"/>
  <path d="M-24 22V-3a11 11 0 0 1 22 0V22" fill="#ff9253"/>
  <path d="M-13-11V17" stroke="#66384e" stroke-width="2"/>
  <path fill="#bbcae6" d="M-30 16H2L-4 25H-47Z"/>
  <path fill="#564574" d="M-47 25H-4V30H-47Z"/>
  `
}

function panels(lit: boolean, live = false) {
  return `
  <ellipse cx="8" cy="8" rx="72" ry="10" fill="#632f56" opacity=".7"/>
  <path d="M-30-44V-1M30-44V-1" stroke="#383660" stroke-width="10"/>
  <path d="M-33-44V-1M27-44V-1" stroke="#d3d5ef" stroke-width="3"/>
  <path d="M-45 2H-15M15 2H45" stroke="#3d345d" stroke-width="8" stroke-linecap="round"/>
  <path fill="#33345f" d="M-65-86H46L72-29V-21H-47L-67-80Z"/>
  <g transform="matrix(1 0 .38 1 -67 -86)">
    <rect width="118" height="56" rx="4" stroke="#fff7ca" stroke-width="5" fill="url(#:panels)"/>
    ${live ? '<rect class="sb-light-panel" width="118" height="56" rx="4" fill="#65fff1" opacity=".72"/>' : ''}
    <path stroke="${lit ? '#78ffea' : '#89b6f7'}" stroke-width="2" opacity=".84" d="M0 14H118M0 28H118M0 42H118M20 0V56M40 0V56M60 0V56M80 0V56M100 0V56"/>
    <path d="M4 3H60L0 21ZM38 53L115 33V45L62 53Z" fill="#ebeaff" opacity=".2"/>
    ${lit ? '<path d="M62 7 43 32H58L55 50 78 20H62Z" fill="#fff49e" stroke="#263462" stroke-width="2"/>' : ''}
  </g>
  `
}

function dish() {
  return `
  <ellipse cx="2" cy="6" rx="60" ry="8" fill="#663461" opacity=".65"/>
  <path d="M-22 0L-7-65H8L21 0M-9-44 16-9M9-44-15-9" fill="none" stroke="#36315a" stroke-width="7"/>
  <path d="M-28 0H29" stroke="#373961" stroke-width="10" stroke-linecap="round"/>
  <g transform="translate(1 -74) rotate(-31)">
    <path fill="#a5b1d8" stroke="#4a3964" stroke-width="4" d="M-52-8Q0 57 52-8Z"/>
    <ellipse cy="-8" rx="52" ry="15" fill="#fff8df" stroke="#4b3762" stroke-width="3"/>
    <ellipse cy="-9" rx="42" ry="9" fill="#bfc9ed"/>
    <path stroke="#424163" fill="none" stroke-width="3" d="M-31-9 0-54 31-9M0-54V0"/>
    <circle cy="-54" r="8" fill="#ffa14d" stroke="#61374f" stroke-width="2"/>
    <path stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" d="M-13-70Q0-80 13-70M-20-79Q0-95 20-79"/>
  </g>`
}

function rover() {
  return `
  <ellipse cx="8" cy="8" rx="79" ry="12" fill="#612c4b" opacity=".64"/>
  <path stroke="#453258" stroke-width="5" d="M-27-31V-88"/>
  <circle cx="-27" cy="-88" r="5" fill="#ffdf64" stroke="#63385c" stroke-width="2"/>
  <path d="M19-44V-66" stroke="#3a345e" stroke-width="12"/>
  <g transform="translate(24 -70) rotate(-5)">
    <rect x="-29" y="-23" width="59" height="40" rx="15" fill="#fff6db" stroke="#452c56" stroke-width="4"/>
    <rect x="-20" y="-17" width="47" height="29" rx="11" fill="#1c3660"/>
    <path d="M-7-6V2M13-6V2" fill="none" stroke="#86fff0" stroke-width="6" stroke-linecap="round"/>
    <path d="M-1-6Q2-2 6-6" fill="none" stroke="#86fff0" stroke-width="2" stroke-linecap="round"/>
  </g>
  <rect x="-60" y="-54" width="124" height="43" rx="14" fill="#f7863e" stroke="#3c2d57" stroke-width="4"/>
  <path d="M-55-36V-42Q-54-51-41-51H48Q61-50 60-41V-36Z" fill="#ffd06b"/>
  <path stroke="#693754" stroke-width="4" d="M-36-47v12m9-12v12m9-12v12"/>
  <rect x="35" y="-49" width="24" height="14" rx="7" fill="#fffccc" stroke="#62304f" stroke-width="2"/>
  ${[-43, 0, 43].map(x => `<g transform="translate(${x} -12)"><circle r="22" fill="#202443"/><circle r="15" fill="#51547d"/><circle r="9" fill="#e0e8fd"/><circle r="5" fill="#7685b0"/></g>`).join('')}
  `
}

function rocks() {
  return `
    <path d="M0 432V338L35 349 66 379 121 393 146 417 287 432H748L806 400 849 394 864 371 914 366 960 338V432Z" fill="#482549"/>
    <path d="M0 338 35 349 66 379 37 369 11 364ZM66 379 121 393 146 417 100 401ZM807 400 849 394 864 371 914 366 887 390 871 383 862 401ZM914 366 960 338 954 362 931 370Z" fill="#8d3a56"/>
    <path d="M93 407 119 415 127 432H58ZM884 426 920 383 956 401 960 432H862Z" fill="#271f41"/>
    <g fill="#7b375d">
      <path d="M301 405 314 389 342 391 350 402ZM698 347 710 338 729 340 739 349ZM61 316 70 301 85 298 99 316ZM783 393 806 383 823 388 811 396Z"/>
      <path d="M392 389 403 382 413 389ZM558 408 576 397 593 405ZM816 281 827 276 842 282ZM77 283 97 275 112 284Z"/>
    </g>
    <path fill="#ff9965" d="M314 389 342 391 329 396 305 400ZM61 316 70 301 85 298 74 310ZM698 347 710 338 729 340 714 341Z"/>
  `
}

function palette(scene: boolean) {
  return `<defs>
    ${scene ? `
    <linearGradient id=":sky" x2="0" y2="1">
      <stop stop-color="#0c1643"/><stop offset=".38" stop-color="#2a478b"/>
      <stop offset=".68" stop-color="#7a61ab"/><stop offset=".89" stop-color="#f4867c"/>
      <stop offset="1" stop-color="#ffc687"/>
    </linearGradient>
    <radialGradient id=":dawn"><stop stop-color="#ffbb91"/><stop offset="1" stop-color="#ff9396" stop-opacity="0"/></radialGradient>
    <linearGradient id=":planet" x2="0" y2="1"><stop stop-color="#ffedb9"/><stop offset=".49" stop-color="#ff915b"/><stop offset="1" stop-color="#8f487f"/></linearGradient>
    <clipPath id=":planet-edge"><circle r="70"/></clipPath>
    <linearGradient id=":floor" x2=".12" y2=".96"><stop stop-color="#ffbd7e"/><stop offset=".27" stop-color="#ef845d"/><stop offset="1" stop-color="#9a3553"/></linearGradient>
    <g id=":dish">${dish()}</g>
    <g id=":rover">${rover()}</g>
    ` : ''}
    <linearGradient id=":hull"><stop stop-color="#ffd8ac"/><stop offset=".24" stop-color="#fffdee"/><stop offset=".6" stop-color="#e5eaff"/><stop offset="1" stop-color="#8297c5"/></linearGradient>
    <linearGradient id=":window" x2="0" y2="1"><stop stop-color="#59fff0"/><stop offset=".7" stop-color="#0574a0"/><stop offset="1" stop-color="#392b72"/></linearGradient>
    <linearGradient id=":glass" x2=".6" y2=".8"><stop stop-color="#b5fff0"/><stop offset=".48" stop-color="#1ec9c5"/><stop offset="1" stop-color="#224281"/></linearGradient>
    <linearGradient id=":panels" x2="0" y2="1"><stop stop-color="#3488cc"/><stop offset=".52" stop-color="#354695"/><stop offset="1" stop-color="#15134b"/></linearGradient>
  </defs>`
}

function satellite() {
  return `
    <g transform="translate(350 54) rotate(-6)">
      <path d="M-46 0H52M0 0V-27" stroke="#ffe8bc" stroke-width="3" fill="none"/>
      <circle cy="-27" r="3.5" fill="#ff8844"/>
      <rect x="-54" y="-11" width="32" height="22" rx="2" fill="#2482be" stroke="#b2e5fc" stroke-width="2"/>
      <rect x="22" y="-11" width="32" height="22" rx="2" fill="#2482be" stroke="#b2e5fc" stroke-width="2"/>
      <path d="M-43-10V10M-33-10V10M34-10V10M44-10V10M-54 0H54" stroke="#a1d8ff"/>
      <rect x="-14" y="-17" width="29" height="33" rx="6" fill="#fff6ca" stroke="#463659" stroke-width="3"/>
      <circle r="9" fill="#265483"/><circle r="5" fill="#4fe6df"/>
    </g>`
}

/** Each scene has its own paint servers, including in the world picker. */
function scope(svg: string): string {
  const id = `sb${++sceneId}-`
  return svg.replaceAll('#:', `#${id}`).replaceAll('id=":', `id="${id}`)
}

/** Only static art and internally selected layers are included in the markup. */
export function starbasePostcard(completed = 0, motion = false, visits?: Readonly<Record<string, number>>): string {
  const trips = (id: string, first: number) => visits ? visits[id] ?? 0 : Math.max(0, completed - first + 1)
  const launches = trips('launch', 2)
  const power = trips('array', 1)
  const gardens = trips('habitat', 3)
  const routes = trips('rover', 5)
  return scope(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 432" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true" focusable="false">
    ${palette(true)}${sky()}${landscape()}
    <g data-station="satellite">
      ${motion ? '<animateTransform attributeName="transform" type="translate" from="-32 4" to="0 0" dur="4s" fill="freeze"/>' : ''}
      ${satellite()}
    </g>
    ${launches > 0 ? `<g data-upgrade="satellite" transform="translate(281 24) scale(.61)">${satellite()}</g>` : ''}
    ${launches > 1 ? '<use href="#:dish" transform="translate(241 271) scale(-.48 .48)"/>' : ''}
    <use href="#:dish" transform="translate(163 286) scale(.91)"/>
    ${power > 1 ? `<g transform="translate(696 272) scale(.65)">${panels(true)}</g>` : ''}
    ${gardens > 1 ? `<g transform="translate(300 285) scale(.63)">${dome(true)}</g>` : ''}
    <g data-station="array" transform="translate(787 318) scale(1.13)">${panels(power > 0)}</g>
    <g transform="translate(568 312)">
      <ellipse cx="20" cy="1" rx="112" ry="20" fill="#753359" opacity=".62"/>
      <ellipse rx="81" ry="14" fill="#e5b583" stroke="#654368" stroke-width="6"/>
      <ellipse rx="60" ry="9" fill="#624879"/>
      <g data-station="launch" transform="translate(0 -203) scale(1.1)">${rocketHull()}</g>
    </g>
    <g data-station="habitat" transform="translate(388 319) scale(1.14)">${dome(gardens > 0)}</g>
    ${routes > 0 ? '<path data-upgrade="route" d="M288 378Q480 365 651 368T861 334Q861 314 960 314" stroke="#ffeb91" stroke-width="6" stroke-linecap="round" stroke-dasharray="4 32" fill="none"/>' : ''}
    ${routes > 1 ? '<use href="#:rover" transform="translate(650 381) scale(-.62 .62)"/>' : ''}
    <g data-station="rover">
      ${motion ? '<animateTransform attributeName="transform" type="translate" from="-75 -4" to="0 0" dur="2.1s" keySplines=".35 0 .25 1" calcMode="spline" fill="freeze"/>' : ''}
      <use href="#:rover" transform="translate(222 377) scale(1.02)"/>
    </g>
    ${rocks()}
  </svg>`)
}

/** Workbench art uses the same physical machines as the valley. */
export function stationArt(id: string, active: boolean): string {
  let art: string
  switch (id) {
    case 'launch': {
      const jet = '<path fill="#ff8445" d="M-34 180H34L0 252Z"/><path fill="#ffe67e" d="M-22 180H22L0 226Z"/>'
      art = `<g transform="translate(96 4) scale(${active ? .52 : .69})">${active ? jet : ''}${rocketHull()}</g>`
      break
    }
    case 'array':
      art = `<g transform="translate(96 108) scale(1.13)">${panels(active, !active)}</g>`
      break
    case 'habitat':
      art = `<g transform="translate(96 107) scale(.86)">${dome(active, !active)}</g>`
      break
    default:
      art = `<g transform="translate(89 114) scale(1.08)">${rover()}
        ${active ? '<path d="M-9-82Q-26-101-44-82M-1-93Q-26-119-53-93" stroke="#affff4" stroke-width="4" fill="none" stroke-linecap="round"/>' : ''}
      </g>`
  }
  return scope(`<svg viewBox="0 0 192 136" aria-hidden="true" focusable="false">${palette(false)}${art}${active ? '' : instruments(id)}</svg>`)
}
