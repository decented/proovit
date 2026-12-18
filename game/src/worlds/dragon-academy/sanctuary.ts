import { at, dragon, guardian, star } from './creatures'
import type { Place } from './missions'

const ink = '#38325a'
const outline = `stroke="${ink}" stroke-width="3" stroke-linejoin="round"`

/** Centres of the four floating islands. Labels follow the same coordinates. */
export const islands: Record<Place, readonly [number, number]> = {
  hatchery: [173, 266], roost: [909, 265], alchemy: [311, 461], grove: [764, 461],
}

function tower(x: number, y: number, scale: number, green = false) {
  const [roof, shadow, rim] = green ? ['#3fb7be', '#216382', '#94f4d9'] : ['#9a64c7', '#552f83', '#f49bad']
  return at(x, y, scale, `
    <path fill="#fff1c6" ${outline} d="M-25 0V-122H25V0"/>
    <path fill="#d28699" d="M5 0V-114H23V0M-23-115H23V-93L-23-99"/>
    <rect x="-30" y="-110" rx="4" width="60" height="9" fill="#ffce8b" ${outline}/>
    <path fill="${shadow}" ${outline} d="M-38-113Q-10-146 0-202Q10-146 38-113Q0-102-38-113Z"/>
    <path fill="${roof}" d="M-32-116Q-10-146 0-194L6-121Z"/>
    <path fill="${rim}" d="M-23-120L-3-168L-12-125Z"/>
    <path fill="none" stroke="#ffcc75" stroke-width="4" d="M-34-114Q0-106 34-114M-19-140Q0-135 19-140"/>
    <path fill="#f85e68" ${outline} d="M0-196V-224Q26-230 42-217L28-211L39-202Q18-210 0-203"/>
    <circle cy="-196" r="5" fill="#ffc450" ${outline}/>
    <path fill="#563a74" ${outline} d="M-15-56V-74Q-7-96 1-74V-56Z"/>
    <path fill="#fff385" d="M-12-61V-73Q-7-86-3-73V-61Z"/>
    <path fill="none" stroke="#cb9d8a" stroke-width="4" d="M-21-45h10m-2 9h9M12-65h10M-19-16H-9"/>
  `)
}

function keep(completed: number) {
  const lamps = Array.from({ length: 5 }, (_, i) => {
    const x = i * 40 - 80
    return `<path fill="${completed > i ? '#fff5a8' : '#9570ad'}" stroke="#4e366d" stroke-width="3" d="M${x}-10l8 9l-8 10l-8-10Z"/>`
  }).join('')
  return `<g transform="translate(540 312)">
    ${tower(-124, -11, .73, true)}${tower(134, -9, .75, true)}
    ${tower(-88, -32, 1.05)}${tower(103, -42, 1.02)}
    <path fill="#db8d8a" ${outline} d="M-160-65H155V21H-160Z"/>
    <path fill="#fff5c4" ${outline} d="M-189-25H189V36H-189Z"/>
    <path fill="#fdcca0" ${outline} d="M-118-70H118V26H-118Z"/>
    <path fill="#faf3c0" ${outline} d="M-130-95H-105V-77H-78V-95H-52V-77H-26V-95H0V-77H26V-95H52V-77H78V-95H104V-77H130V-50H-130Z"/>
    <path fill="#b96888" d="M-115-49H112V-31L-115-40Z"/>
    <path fill="#ffbe73" ${outline} d="M-128-48H128V-39H-128Z"/>
    ${lamps}
    ${tower(-178, 35, .73)}${tower(178, 35, .73)}
    <path fill="#6d4987" ${outline} d="M-43 41V16Q-43-25 0-34Q43-25 43 16V41Z"/>
    <path fill="#503964" d="M-32 39V16Q-32-17 0-25Q32-17 32 16V39Z"/>
    <path fill="none" stroke="#ffc971" stroke-width="4" d="M-29 37V14Q-29-12 0-22Q29-12 29 14V37M0-22V37"/>
    <g fill="#ffe586"><circle cx="-8" cy="12" r="4"/><circle cx="8" cy="12" r="4"/></g>
    ${at(-5, -66, 1.46, guardian())}
  </g>`
}

function branch(x: number, y: number, size: number) {
  return at(x, y, size, `
    <path stroke="#563f6d" stroke-width="14" fill="none" d="M1 0Q9-72-13-111M2-31L26-94M0-42L-51-84"/>
    <path fill="#316477" d="M-67-86Q-82-120-48-122Q-33-161 0-142Q44-161 49-117Q95-91 39-70Q20-52-4-69Q-46-57-67-86"/>
    <path fill="#28978c" d="M-69-93Q-71-126-44-123Q-19-163 7-141Q50-159 50-115Q67-109 58-95Q42-70 4-81Q-21-64-44-85Q-62-79-69-93"/>
    <path fill="#6bc79a" d="M-65-106Q-59-127-44-123Q-25-161 7-141Q38-153 48-125Q32-135 18-115Q-6-124-17-105Q-44-121-65-106"/>
    <g fill="#a7e594"><ellipse cx="11" cy="-133" rx="15" ry="6"/><ellipse cx="-22" cy="-124" rx="11" ry="6"/></g>
    <g fill="#873576" stroke="#4e345a" stroke-width="2">
      <circle cx="-42" cy="-88" r="9"/><circle cx="-17" cy="-96" r="8"/><circle cx="34" cy="-111" r="9"/>
      <circle cx="12" cy="-80" r="9"/><circle cx="45" cy="-89" r="7"/>
    </g><path stroke="#e994cc" stroke-linecap="round" stroke-width="4" d="M-45-92h1m23-7h1m51-16h1M9-84h1M42-92h1"/>
  `)
}

function flower(x: number, y: number, scale: number, colour: string) {
  const petals = Array.from({ length: 6 }, (_, i) =>
    `<ellipse rx="8" ry="16" cy="-10" transform="rotate(${60 * i})" fill="${colour}"/>`).join('')
  return at(x, y, scale, `<path fill="#138174" d="M0 35Q-31 25-18 14Q-5 14 0 28Q8 9 20 19Q19 34 0 35"/>${petals}<circle fill="#ffc254" r="9"/>`)
}

function island(id: Place, visits: number) {
  const [x, y] = islands[id]
  const grove = id === 'grove'
  const meadow = grove || id === 'roost'
  const ground = meadow ? '#78c973' : '#52bb9c'
  const extra = id === 'hatchery'
    ? `<g ${outline}>
       <path fill="#ee6e59" d="M-103-30L-109-107L-79-82L-80-106L-52-77L-46-33Z"/>
       <path fill="#f1a348" d="M58-31L59-83L85-111L99-74L98-22Z"/>
       <path fill="#fcda7b" d="M-99-31L-109-107L-89-76ZM62-31L85-111L91-74Z"/></g>
       <ellipse cy="-13" rx="119" ry="31" fill="#b76258" ${outline}/><ellipse cy="-18" rx="108" ry="22" fill="#ffaf5e"/>
       <ellipse cy="-19" rx="81" ry="16" fill="#ffe98d"/>`
    : id === 'alchemy'
      ? `<g fill="#5cd6ef" ${outline}>
         <path d="M-88-9L-123-66L-106-84L-63-16ZM94-10L129-71L105-81L72-19Z"/>
         <path fill="#c7fdff" d="M-88-9L-105-96L-87-112L-74-91L-63-23ZM92-10L84-68L103-86L109-53Z"/></g>
         <ellipse cy="-17" rx="113" ry="29" fill="#5857a0" ${outline}/><ellipse cy="-18" rx="99" ry="22" fill="#69dce1"/>
         <ellipse cy="-20" rx="76" ry="17" fill="#a2fff0"/>
         <g class="da-bubbles" fill="#87f7ef" stroke="#fff6d3" stroke-width="3"><circle cx="68" cy="-80" r="11"/><circle cx="51" cy="-104" r="6"/><circle cx="-65" cy="-62" r="7"/></g>`
      : id === 'roost'
        ? branch(58, -12, 1.16) + branch(-90, 0, .8)
        : flower(-89, -58, 1.48, '#ee76a6') + flower(99, -52, 1.4, '#fff0c6') + flower(78, -27, 1.15, '#ff89ad')
  const plant = (a: number, b: number) => `<path fill="#287b74" d="M${a} ${b}q-25-7-30-30q22 3 25 16q4-29 14-30q7 19 0 28q19-13 23-10q-5 23-32 26"/>`
  return at(x, y, 1, `
    <path fill="#3d3766" ${outline} d="M-151 2L-126 45L-76 57L-62 91L-42 70L7 107L52 61L89 72L107 44L134 36L156 0Z"/>
    <path fill="#725684" d="M-146 5L-124 41L-81 48L-78 22L-64 76L-47 46L-16 67L8 99L28 45L53 50L82 63L104 41L119 8Z"/>
    <path fill="#9e6987" d="M-140 11L-125 37L-91 41L-107 3ZM-44 13L-15 51L6 72L-4 21ZM79 3L88 52L114 20Z"/>
    <path fill="#306f70" d="M-165 4Q-161-30-102-33Q-30-66 72-35Q144-41 164-4Q132 42 54 32Q11 62-19 37Q-115 50-165 4"/>
    <ellipse rx="162" ry="39" fill="${ground}"/>
    <ellipse rx="136" ry="30" fill="${meadow ? '#c6e783' : '#8ee5b1'}"/>
    ${extra}${plant(-114, 6)}${plant(118, 1)}
    <ellipse cy="-9" rx="62" ry="14" fill="#342b55" opacity=".22"/>
    ${at(id === 'roost' ? -14 : 0, -9, visits ? .88 : 1.07, dragon(id, visits))}
    ${flower(-94, 10, .56, '#ffe7ce')}${flower(79, 10, .62, grove ? '#ffa7c4' : '#ffe8bf')}
    ${star(-61, -80, 10)}${star(51, -47, 7)}
  `)
}

const motion = `@media(prefers-reduced-motion:no-preference) {
.da-living .da-eyes{transform-box:fill-box;transform-origin:center;animation:da-blink 5s infinite}
.da-living .da-wing{transform-box:fill-box;transform-origin:bottom left;animation:da-beat 3.8s ease-in-out infinite}
.da-living .da-head,.da-living .da-egg,.da-living .da-bubbles,.da-living .da-age-3{animation:da-breathe 3.7s ease-in-out infinite}
.da-living .da-twinkle{animation:da-glow 2.6s ease-in-out infinite alternate}
.da-living .da-stream{animation:da-flow 2.2s linear infinite}
@keyframes da-blink{0%,88%,94%,100%{transform:scaleY(1)}91%{transform:scaleY(.07)}}
@keyframes da-beat{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(7deg)}}
@keyframes da-breathe{50%{transform:translateY(-5px)}}
@keyframes da-glow{from{opacity:.3}to{opacity:1}}
@keyframes da-flow{to{stroke-dashoffset:-80}}
}`

export const livingStyle = motion

export function sanctuary(completed = 0, animate = false, visits: Readonly<Record<string, number>> = {}): string {
  const lights = [[39, 64], [93, 129], [293, 55], [373, 129], [721, 38], [820, 88], [1005, 39], [970, 139], [47, 376], [618, 486]]
    .map(([x, y], i) => star(x!, y!, 5 + i % 3 * 3)).join('')
  const posts = (d: string) => `<path d="${d}" fill="none" stroke="#43355b" stroke-width="26"/>
    <path d="${d}" fill="none" stroke="#e7a26c" stroke-width="21" stroke-dasharray="12 3"/>`
  return `<svg class="da-panorama${animate ? ' da-living' : ''}" aria-hidden="true" focusable="false" viewBox="0 0 1080 600" xmlns="http://www.w3.org/2000/svg">
    ${animate ? '<style>' + motion + '</style>' : ''}
    <defs>
      <linearGradient id="da-sky" x2="0" y2="1">
        <stop stop-color="#4e4b92"/><stop offset=".25" stop-color="#ae7bb0"/><stop offset=".52" stop-color="#faa692"/><stop offset=".77" stop-color="#ffe1ab"/><stop offset="1" stop-color="#91e0dc"/>
      </linearGradient>
      <linearGradient id="da-falls" x2="0" y2="1">
        <stop stop-color="#82efeb"/><stop offset=".9" stop-color="#a4f8fc" stop-opacity=".1"/>
      </linearGradient>
    </defs>
    <path fill="url(#da-sky)" d="M0 0h1080v600H0Z"/>
    <circle cx="220" cy="96" r="85" fill="#ffd6a3" opacity=".16"/>
    <circle cx="220" cy="96" r="67" fill="#ffe7ad" opacity=".28"/>
    <circle cx="220" cy="96" r="54" fill="#ffefc0"/>
    <g fill="#fff6c9" opacity=".6">
      <path d="M0 98Q56 59 98 102Q135 86 161 120H0M730 159Q766 134 801 144Q880 82 911 153L942 161Z"/>
      <path d="M131 145Q148 124 185 131Q216 109 236 135L323 145ZM940 84Q978 68 1007 78Q1046 42 1080 55V84"/>
    </g>
    <path fill="#9b75ad" d="M0 307V202L85 140L152 260L300 109L376 202L432 172L560 279L725 174L757 202L813 136L940 281L1040 124L1080 178V341Z"/>
    <path fill="#f7bfaa" d="M234 177L300 109L348 168L305 145L294 155L285 140ZM770 188L813 136L860 192L819 165L797 171L799 161Z"/>
    <path fill="#72629b" d="M0 202L59 231L147 210L245 330L387 200L498 287L748 240L910 321L1076 197L1080 392L0 430Z"/>
    <path fill="#e9c9d9" d="M0 337Q90 311 181 354Q291 278 404 350Q472 293 637 335Q725 291 887 337Q992 305 1080 328V600H0Z"/>
    <path fill="#c0d6df" d="M0 422Q115 360 212 421Q371 342 494 415Q673 341 800 437Q952 343 1080 400V600H0Z"/>
    <path fill="#e7ecdf" d="M0 462Q120 429 172 481L552 443L940 474Q1033 408 1080 449V600H0Z"/>
    <path fill="#47406c" d="M276 327L373 428L437 419L483 514L541 557L589 497L657 445L742 386L794 326Z"/>
    <path fill="#80638d" d="M330 343L400 384L431 364L489 471L545 540L563 435L598 438L628 389L691 398L733 348Z"/>
    <ellipse cx="540" cy="321" rx="261" ry="65" fill="#2f7773"/>
    <ellipse cx="540" cy="312" rx="252" ry="62" fill="#77c78c"/>
    <path fill="url(#da-falls)" d="M506 362Q511 501 454 592L632 594Q562 482 575 361Z"/>
    <path class="da-stream" d="M518 373Q518 479 491 546M532 389V575M555 374Q553 495 580 570" fill="none" stroke="#fff9ee" stroke-width="5" stroke-linecap="round" stroke-dasharray="33 47"/>
    ${posts('M196 248Q289 324 402 312')}${posts('M883 242Q788 307 677 309')}
    ${keep(completed)}
    <ellipse cx="540" cy="362" rx="65" ry="13" fill="#89f2dc"/>
    <ellipse cx="541" cy="360" rx="41" ry="5" fill="#e3ffdd"/>
    ${posts('M475 347Q442 423 314 450')}${posts('M605 347Q649 430 777 444')}
    ${island('hatchery', visits.hatchery ?? 0)}${island('roost', visits.roost ?? 0)}
    ${island('alchemy', visits.alchemy ?? 0)}${island('grove', visits.grove ?? 0)}
    <path fill="#39787a" d="M0 466Q91 439 159 547Q258 549 297 600H0M878 600Q901 511 984 528Q1017 472 1080 456V600"/>
    ${branch(43, 609, 1.49)}${branch(1061, 623, 1.72)}
    <path fill="#244965" d="M0 527Q53 491 97 562Q148 535 205 600H0M891 600Q936 524 984 561Q1038 492 1080 518V600"/>
    ${flower(80, 558, 1.12, '#f58cb2')}${flower(135, 580, .72, '#ffe9b1')}
    ${flower(1024, 561, 1.1, '#ff9698')}${flower(967, 581, .8, '#ffe9b1')}
    ${lights}
  </svg>`
}
