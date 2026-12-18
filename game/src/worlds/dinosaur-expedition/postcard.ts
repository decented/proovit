import { sauropod, specimen } from './fossils'

let sequence = 0
export function scope(markup: string): string {
  const id = 'exp' + (++sequence) + '-'
  return markup.replaceAll('#:', '#' + id).replaceAll('id=":', 'id="' + id)
}

function valley(motion: boolean) {
  return `<defs>
    <linearGradient id=":sky" x2="0" y2="1"><stop stop-color="#4ebcb3"/><stop offset=".6" stop-color="#fff2bc"/><stop offset="1" stop-color="#ffc985"/></linearGradient>
    <linearGradient id=":bank" x2=".2" y2="1"><stop stop-color="#cfdb76"/><stop offset="1" stop-color="#5e9a57"/></linearGradient>
    <linearGradient id=":floor" x2=".2" y2="1"><stop stop-color="#ffe49d"/><stop offset="1" stop-color="#e49850"/></linearGradient>
    <linearGradient id=":roof" x2=".6" y2=".7"><stop stop-color="#86d6bd"/><stop offset="1" stop-color="#20554c"/></linearGradient>
    <linearGradient id=":glass" x2="0" y2="1"><stop stop-color="#c1e7c2"/><stop offset=".4" stop-color="#55977c"/><stop offset="1" stop-color="#123e3a"/></linearGradient>
    <radialGradient id=":sun"><stop stop-color="#fffbc7"/><stop offset="1" stop-color="#ffd27d" stop-opacity="0"/></radialGradient>
    <g id=":palm">
      <path d="M0 0Q15-62 0-105L10-105Q23-43 15 0Z" fill="#734532"/>
      <path d="M4-103Q-56-103-55-58Q-28-85 4-98Q-40-69-29-38Q-14-85 5-94Q28-61 6-40Q40-56 16-94Q48-68 63-83Q45-99 10-102Q42-112 57-104Q43-135 8-111Q3-136-31-130L0-107Q-36-136-60-95Q-27-110 4-103Z" fill="#185448"/>
      <path d="M5-99Q-30-78-29-38Q-32-61 5-99M-55-58Q-45-85 0-102Q-52-99-55-58M11-107Q40-130 57-104Q44-114 11-107Z" fill="#77a54c"/>
    </g>
  </defs>
  <path fill="url(#:sky)" d="M0 0H960V275H0Z"/>
  <circle fill="url(#:sun)" cx="417" cy="90" r="157"/>
  <circle fill="#fffbc8" cx="417" cy="90" r="71"/>
  <g fill="#fff7d7" opacity=".84">
    ${motion ? '<animateTransform attributeName="transform" type="translate" from="-21 0" to="0 0" dur="4.2s" fill="freeze"/>' : ''}
    <path d="M34 84Q64 69 110 78Q115 53 141 59Q166 21 214 41Q235 45 240 61Q262 49 283 68L354 77Z"/>
    <path d="M500 98Q541 84 559 83Q608 30 639 76Q677 44 683 67Q705 60 733 87Z"/>
    <path d="M680 34Q724 20 749 26Q773-2 812 20L849 30Z"/>
  </g>
  <g stroke="#234c43" stroke-width="3" fill="none" stroke-linecap="round">
    <path d="M541 29Q554 25 560 37Q563 24 576 22M581 53Q589 49 595 58Q600 49 610 49M513 49Q518 47 523 52Q528 45 535 46"/>
  </g>
  <path d="M76 202 138 136 221 122 301 173 413 115 497 172 534 163 613 102 689 123 737 98 889 155V261H79Z" fill="#89afa1"/>
  <path d="M0 47 44 48 71 70 88 115 146 120 166 96 234 107 255 144 298 164 337 235H0ZM544 236 603 157 686 144 726 87 805 78 823 57 908 52 960 21V236Z" fill="#b76b45"/>
  <path d="M0 47 44 48 71 70 89 115 46 94 49 72ZM88 115 146 120 127 135 52 122ZM166 96 234 107 255 144 203 129 199 158 175 131 129 130ZM255 144 298 164 303 177 278 174ZM726 87 805 78 817 136 776 122 725 132 712 153 676 161ZM823 57 908 52 885 82 851 91 826 84Z" fill="#f8bc70"/>
  <path d="M0 113 47 135 107 140 143 172 199 181 230 166 275 183 311 179 320 202 247 193 174 202 0 168ZM659 159 756 141 822 135 858 117 960 127V146L858 137 816 152 740 158 639 174Z" fill="#dd8c51"/>
  <path d="M0 92Q63 95 83 163Q122 134 173 198Q231 159 273 202Q309 168 344 209Q420 136 473 200Q523 146 555 185Q645 129 717 181Q745 149 791 166Q864 107 960 107V265H0Z" fill="#297062"/>
  <path d="M0 157Q72 105 144 196Q191 169 219 209Q265 164 342 218Q381 173 442 212Q491 176 552 207Q595 158 634 207Q698 150 777 218Q805 166 845 183Q905 104 960 147V259H0Z" fill="#579451"/>
  <path d="M0 216Q130 244 249 215Q428 187 530 212Q698 235 843 203T960 215V432H0Z" fill="url(#:bank)"/>
  <path d="M154 432Q173 343 393 314Q498 298 364 273L149 260 300 233 740 232 893 264 690 282Q539 297 849 361Q921 391 960 432Z" fill="url(#:floor)"/>
  <path d="M319 331Q520 302 514 294Q527 320 319 331ZM634 307Q706 338 848 355L737 354Z" fill="#df8f4b"/>
  <path d="M50 270Q103 261 223 265L73 278ZM205 399Q253 365 373 360L274 380ZM612 404Q700 382 762 407L701 404Z" fill="#f8cd85"/>
  <g fill="#c18349"><ellipse cx="396" cy="362" rx="14" ry="3"/><ellipse cx="498" cy="380" rx="22" ry="4"/><ellipse cx="352" cy="376" rx="11" ry="2"/><ellipse cx="674" cy="411" rx="28" ry="4"/><ellipse cx="503" cy="402" rx="8" ry="2"/></g>
  <g fill="#8f684e"><path d="M357 377 364 365 382 365 390 376ZM643 410 658 394 676 391 691 413ZM464 369 471 364 479 369ZM531 405 539 396 555 409Z"/></g>
  <path fill="#ffd991" d="M357 377 364 365 382 365 374 370ZM643 410 658 394 676 391 665 397Z"/>
  <use href="#:palm" transform="translate(79 245) scale(1.42)"/>
  <use href="#:palm" transform="translate(225 240) scale(.81)"/>
  <use href="#:palm" transform="translate(901 246) scale(-1.32 1.32)"/>`
}

function fieldTent() {
  return `<ellipse cx="155" cy="266" rx="104" ry="18" fill="#5c783c"/>
    <path d="M26 269 79 165 175 142 227 245 124 270Z" fill="#8a5432" stroke="#6b4831" stroke-width="3"/>
    <path d="M16 255 74 154 180 137 239 230 130 254Z" fill="#f59940" stroke="#7a492c" stroke-width="3"/>
    <path d="M16 255 74 154 130 254Z" fill="#ffdd78"/>
    <path d="M39 268 74 181 110 269Z" fill="#3c4938"/>
    <path d="M75 182 57 270 42 267ZM74 182 111 266 100 266Z" fill="#d98037"/>
    <path d="M74 154 180 137 184 147 80 164ZM98 195 200 171 218 197 114 218Z" fill="#ffcc62"/>
    <path d="M140 144L190 238M128 251L151 270M76 155V121" stroke="#70422a" stroke-width="4"/>
    <path d="M78 122L116 131 78 142Z" fill="#d6573b"/>
    <path d="M187 234L225 228 229 257 189 264Z" fill="#ac6632" stroke="#643c24" stroke-width="2"/>
    <path d="M190 235L227 254M225 230L191 260" stroke="#e5a04c" stroke-width="5"/>`
}

function gallery(open: boolean) {
  return `<g transform="translate(789 261)">
    <ellipse cx="12" cy="9" rx="162" ry="26" fill="#547a45" opacity=".8"/>
    <path fill="#bc7037" d="M-123-85H124V7H-123Z"/>
    <path fill="#ffdc97" d="M-123-86H108V5H-123Z"/>
    <path fill="#244d47" d="M-131-81L-104-123H97L132-81V-68H-131Z"/>
    <path fill="#398376" d="M-129-85L-104-123H97L120-85Z"/>
    <path fill="url(#:glass)" stroke="#7c4a2c" stroke-width="4" d="M-111-60H86V-3H-111Z"/>
    <path stroke="#ffda85" stroke-width="6" d="M-92-62V0M-71-62V0M56-62V0M77-62V0"/>
    <path fill="#ecd18c" stroke="#71472d" stroke-width="4" d="M-75-7V-89A75 75 0 0 1 75-89V-7Z"/>
    <path fill="url(#:roof)" stroke="#205247" stroke-width="5" d="M-84-98A84 84 0 0 1 84-98Z"/>
    <path stroke="#afd9a5" fill="none" stroke-width="3" d="M-5-182Q-45-166-41-98M6-182Q45-166 41-98M0-182V-98M-73-138Q0-124 73-138M-57-160Q0-150 57-160"/>
    <path stroke="#264f40" stroke-width="5" d="M0-182V-222"/>
    <path fill="#e05734" d="M1-223Q20-231 50-213Q23-209 1-198Z"/>
    <path fill="#ffecae" stroke="#835633" stroke-width="3" d="M-87-104H87V-86H-87Z"/>
    <path fill="#fff3c9" d="M-66-85H-47V-6H-66ZM47-85H66V-6H47Z"/>
    <path fill="${open ? '#f7a443' : '#224a43'}" stroke="#7d4525" stroke-width="5" d="M-35 0V-34A35 35 0 0 1 35-34V0Z"/>
    <path d="M-35-32H35M0-64V0" stroke="#ac6a36" stroke-width="6"/>
    <circle cy="-96" r="23" fill="#0f4941" stroke="#ffce74" stroke-width="4"/>
    <g transform="translate(-18 -113) scale(.55)" fill="#fff2c3">${specimen('print')}</g>
    <path fill="#a4653a" d="M-83-13H83L110 17H-110Z"/>
    <path d="M-81-10H81M-92 1H92M-104 12H104" stroke="#fce59e" stroke-width="7"/>
    ${open ? '<g fill="#fffbc1"><circle cx="-99" cy="-34" r="6"/><circle cx="97" cy="-34" r="6"/><circle cx="-19" cy="-44" r="8"/><circle cx="19" cy="-44" r="8"/></g>' : ''}
  </g>`
}

function mount(assembled: boolean) {
  return `<g transform="translate(244 47) scale(.88)">
    <ellipse cx="260" cy="267" rx="254" ry="25" fill="#6e6431" opacity=".45"/>
    <path fill="#193f3c" d="M-13 211Q-3 123 56 152Q89 75 148 128Q220 40 278 109Q340 47 404 131Q476 68 494 173Q532 188 496 235L458 248H9Z"/>
    <path fill="#205844" d="M0 222Q34 126 87 159Q115 94 175 146Q227 105 276 171Q346 71 410 161Q450 120 488 148V223Z"/>
    <path fill="#92a345" d="M26 232Q65 195 115 242Q121 214 168 243H26ZM315 231Q383 202 444 224Q469 201 485 230Z"/>
    <path fill="#683e2d" d="M40 240H460V265H40Z"/>
    <path fill="#9c5d34" d="M13 257H487V270H13Z"/>
    <path fill="#ffcd78" d="M25 232H475V246H25ZM12 255H488V262H12Z"/>
    <path d="M89 35V233M227 149V233M395 114V233" stroke="#553927" stroke-width="5"/>
    <path d="M87 35V233M225 149V233M393 114V233" stroke="#d5954e" stroke-width="2"/>
    <rect x="187" y="239" width="104" height="28" rx="5" fill="#254e44" stroke="#ffc959" stroke-width="3"/>
    <path d="M205 249H273M220 257H258" stroke="#ffdd99" stroke-width="4"/>
    ${assembled ? '<path fill="#7ad6a5" opacity=".7" d="M1 17Q29-15 69 8C162 23 125 95 206 65Q266 42 323 85Q438 156 494 52Q467 178 320 133Q320 182 243 173Q153 172 136 104Q94 50 48 50Q-3 61 1 17Z"/>' : ''}
    ${sauropod()}
    ${assembled ? '<path fill="#ffb02c" stroke="#783727" stroke-width="2" d="M134 78 175 92 146 111 111 131 123 106 91 112 132 94Z"/><circle cx="34" cy="24" r="3" fill="#c6ffff"/>' : ''}
  </g>`
}

function dig(found: boolean) {
  return `<g transform="translate(20 283)">
    <path d="M0 89 36 8 209-6 271 81 209 112 50 121Z" fill="#e9ab57" stroke="#a96b36" stroke-width="4"/>
    <path d="M18 86 48 17 199 4 244 75 200 101 62 106Z" fill="#a36137"/>
    <path d="M22 87 59 35 191 20 236 79 156 100 60 106Z" fill="#d68d4b"/>
    <path fill="#f1be77" d="M67 37 109 38 93 46 61 47ZM169 86L212 75 183 94 151 94ZM24 88 34 71 56 72Z"/>
    <g fill="#fff1ba" stroke="#7d492a" stroke-width="3">
      <g transform="translate(98 12) rotate(14)">${specimen('bone')}</g>
      <g transform="translate(39 42) scale(.85)">${specimen('rib')}</g>
      ${found ? `<g transform="translate(166 31) rotate(-12) scale(.78)">${specimen('tooth')}</g>` : ''}
    </g>
    <path d="M199 88L264 35" stroke="#77422a" stroke-width="13" stroke-linecap="round"/>
    <path d="M230 58L264 32" stroke="#fff1af" stroke-width="8" stroke-linecap="round"/>
    <g transform="translate(199 88) rotate(-32)">
      <path d="M-4-13H15V13H-4Z" fill="#648878" stroke="#412d25" stroke-width="2"/>
      <path d="M-4-13L-34-20V20L-4 13Z" fill="#ffdf84" stroke="#7c4623" stroke-width="2"/>
      <path d="M-34-10H-19M-34-1H-22M-34 8H-16" stroke="#b87031" stroke-width="3"/>
    </g>
    <path d="M39 5Q123 14 211-11Q232 29 273 54M39 5Q34 50 1 69" fill="none" stroke="#ffedac" stroke-width="3"/>
    <path d="M39-7V24M211-24V4M273 41V82M1 51V83" stroke="#79532f" stroke-width="10" stroke-linecap="round"/>
    <path d="M39-6V-1M211-22V-16M273 42V47M1 52V58" stroke="#ffdb6d" stroke-width="10" stroke-linecap="round"/>
  </g>`
}

function fern(x: number, y: number, size: number, flipped = false) {
  return `<g transform="translate(${x} ${y}) scale(${flipped ? -size : size} ${size})">
    <path d="M0 0Q-68-34-63-125Q-20-108-8-65Q-17-144 24-174Q66-118 24-45Q43-90 101-85Q74-24 0 0" fill="#154838"/>
    <path d="M0 0Q-9-117 24-174Q66-118 24-45Q43-90 101-85Q74-24 0 0" fill="#267557"/>
    <path d="M0 0Q43-90 101-85Q52-60 0 0M0 0Q-9-117 24-174M0 0Q-31-50-63-125" fill="none" stroke="#73a448" stroke-width="5"/>
    <path d="M1-12Q-18-69-94-62Q-56-5 1-12M-1-1Q36-52 104-32Q69 14-1-1Z" fill="#1e533c"/>
    <path d="M0-6Q-39-55-94-62Q-56-5 0-6M0-5Q36-52 104-32Q66-40 0-5Z" fill="#5e974d"/>
  </g>`
}

export function expeditionPostcard(completed = 0, motion = false, visits?: Readonly<Record<string, number>>) {
  const done = (id: string, n: number) => visits ? (visits[id] ?? 0) > 0 : completed >= n
  const mapped = done('trail', 2)
  return scope(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 432" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true" focusable="false">
    ${valley(motion)}
    ${fieldTent()}${gallery(done('gallery', 4))}${mount(done('skeleton', 3))}
    ${dig(done('dig', 1))}
    ${done('lab', 5) ? `<g transform="translate(219 211) rotate(7)">
      <rect width="57" height="63" rx="5" fill="#ffedc0" stroke="#563623" stroke-width="4"/>
      <path d="M8 47H50M8 55H36" stroke="#83512d" stroke-width="4"/>
      <g transform="translate(14 4) scale(.56)" fill="#ad5d32">${specimen('print')}</g>
    </g>` : ''}
    <g transform="translate(325 324) rotate(-12)">
      <rect width="119" height="75" rx="5" fill="#aa5f34" stroke="#623e28" stroke-width="4"/>
      <rect x="8" y="6" width="103" height="60" fill="#fff0bd"/>
      <path d="M41 2H78V11H41Z" fill="#395c52"/>
      <path d="M10 55H108V65H10Z" fill="#f7b347"/>
      <path d="M10 55H108" stroke="#7c452d" stroke-width="8" stroke-dasharray="2 7"/>
      ${done('survey', 6) ? `<g transform="translate(54 8) rotate(-45 12 12) scale(.46)" stroke="#834527" stroke-width="4" fill="#e6ac59">${specimen('bone')}</g>` : ''}
    </g>
    <g fill="#a85c31" stroke="#f8ce83" stroke-width="2">
      ${[[484,307,.39,66],[537,326,.52,93],[591,307,.62,68],[641,352,.71,110],[725,344,.85,92],[790,393,1,109]]
        .map(([x,y,s,r]) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s}) translate(-32 -32)">${specimen('print')}</g>`).join('')}
    </g>
    ${mapped ? '<g fill="none" stroke="#bb3e26" stroke-width="5"><path stroke-dasharray="6 9" d="M453 308Q642 276 798 359"/><path d="M449 314L449 260 481 266 449 277M799 367V301L837 313 799 322"/></g>' : ''}
    ${fern(936,433,1.22,true)}${fern(833,441,.52)}${fern(23,434,.79)}${fern(328,456,.48,true)}
    <path d="M0 0H239Q188 2 164 27Q121 9 83 35Q29 82 0 72ZM960 0H797Q859 21 898 28Q920 65 960 77Z" fill="#143d34"/>
    <path d="M27 39Q69 26 89 51Q55 59 27 39M109 13Q156 10 165 36Q125 44 109 13M911 17Q847 29 859 54Q891 58 911 17" fill="#418453"/>
  </svg>`)
}
