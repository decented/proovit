import { accents, cake, edge, host, place, repeat, stroke } from './hosts'
import { balloon, bell, key, sock } from './props'
import type { Room } from './missions'

// Two floors around a brass lift. Each room has its own counter of visible
// decorations. The story cycle changes the hosts' outfits and the clock.
export const positions: Record<Room, readonly [number, number]> = {
  reception: [238, 263], breakfast: [862, 263], laundry: [238, 573], ballroom: [862, 573],
}

function frame(wall: string, pattern: string) {
  return `
    <rect width="470" height="310" fill="${wall}"/>
    ${repeat(14, i => `<path d="M${14 + i * 34} 0V224" stroke="${pattern}" stroke-width="12"/>`)}
    <rect y="182" width="470" height="63" fill="#89414b"/>
    <rect y="179" width="470" height="10" fill="#ffbd70"/>
    <path d="M0 230H470V310H0Z" fill="#b75c54"/>
    <path d="M0 271H470M0 241H470M115 232L41 310M180 232L152 310M290 232L318 310M355 232L429 310" stroke="#924647" stroke-width="4"/>
    <path d="M0 0H470V17H0ZM0 294H470V310H0Z" fill="#602840"/>
    <path d="M0 15H470M0 295H470" stroke="#fdb55f" stroke-width="5"/>
    <path d="M10 25H460V287H10Z" stroke="#ef9972" stroke-width="3" fill="none"/>
  `
}

function light(x: number, y: number) {
  return place(x, y, `
    <path d="M0-71V0" stroke="#763b44" stroke-width="4"/>
    <circle r="43" cy="10" fill="#ffee94" opacity=".14"/>
    <ellipse cy="11" rx="22" ry="24" fill="#fff598" stroke="#8b493c" stroke-width="3"/>
    <path fill="#e35f47" ${stroke} d="M-39 9Q-35-12-15-14L-9-27H9L15-14Q38-12 39 9Z"/>
    <path d="M-25 2H27" stroke="#ffc453" stroke-width="4"/>
  `)
}

function reception(n: number) {
  const keys = repeat(10, i => {
    const x = i % 5 * 26 + 300, y = Math.floor(i / 5) * 52 + 80
    return `<circle cx="${x}" cy="${y}" r="6" fill="#773b39"/>${i < n ? place(x, y + 2, key, .7) : ''}`
  })
  return `${frame('#277677', '#358887')}
    <path d="M20 174V76Q65-6 111 76V174Z" fill="#ffd882" ${stroke}/>
    <path d="M28 168V78Q65 9 103 78V168Z" fill="#ff936b"/>
    <path d="M24 120H107M66 52V168" fill="none" stroke="#ffce78" stroke-width="9"/>
    <rect x="272" y="44" width="161" height="129" rx="15" fill="#f5ba72" ${stroke}/>
    <rect x="282" y="54" width="141" height="109" rx="10" fill="#a65548"/>
    ${keys}
    ${place(186, 238, host('reception', n), 1.08)}
    <rect x="35" y="193" width="404" height="91" rx="10" fill="#833345" ${stroke}/>
    <rect x="46" y="216" width="382" height="58" rx="9" fill="#bf5046" stroke="#ffc65a" stroke-width="5"/>
    <rect x="25" y="192" width="424" height="17" rx="8" fill="#ffb15b" ${stroke}/>
    ${place(343, 190, bell, .93)}
    ${place(90, 196, key, .82)}
    ${light(66, 69)}
  `
}

function breakfast(n: number) {
  return `${frame('#f59861', '#ffb46a')}
    <rect x="28" y="47" width="399" height="140" rx="50" fill="#9b3a43" ${stroke}/>
    <rect x="37" y="54" width="381" height="124" rx="44" fill="#ffe49c"/>
    ${repeat(3,i=> `<path d="M${114+i*103} 54V178" stroke="#ad4a45" stroke-width="10"/>`)}
    <path d="M37 111H418" stroke="#ad4a45" stroke-width="9"/>
    ${place(272, 247, host('breakfast', n), .95)}
    <rect x="20" y="213" width="424" height="68" rx="10" fill="#ffe5aa" ${stroke}/>
    ${repeat(10, i => `<path d="M${37+i*42} 217V278" stroke="#dd5d51" stroke-width="19"/>`)}
    <rect x="20" y="211" width="424" height="14" rx="4" fill="#cf5846" ${stroke}/>
    <ellipse cx="121" cy="206" rx="70" ry="14" fill="#b8ede1" ${stroke}/>
    ${repeat(5,i => place(123 + i % 2 * 5, 198 - i * 11, cake, 1.55))}
    <path fill="#fd9254" d="M86 144Q108 134 161 147L154 164Q144 181 140 151L127 147Q107 180 104 152Z"/>
    <path fill="#fff29f" ${stroke} d="M105 141L117 127L143 133L135 145Z"/>
    ${light(67, 64)}${light(407, 63)}
  `
}

function laundry(n: number) {
  return `${frame('#668fac', '#78abc1')}
    <path d="M27 33Q241 76 447 33" stroke="${edge}" stroke-width="5" fill="none"/>
    ${repeat(Math.min(n, 10), i => place(i * 42 + 42, 34 + 19 * Math.sin(i * .35), sock(i), .68))}
    <rect x="267" y="89" width="164" height="159" rx="17" fill="#ffe5b9" ${stroke}/>
    <rect x="276" y="99" width="145" height="26" rx="7" fill="#306570"/>
    <circle cx="402" cy="111" r="8" fill="#ff8052"/><circle cx="380" cy="111" r="8" fill="#ffd572"/>
    <circle cx="350" cy="181" r="54" fill="#76abc7" ${stroke}/>
    <circle cx="350" cy="181" r="42" fill="#293d63" ${stroke}/>
    <g class="mh-spin">
      <path d="M313 181Q325 159 343 182Q369 203 389 176Q382 222 349 221Q320 219 313 181" fill="#85dcd8"/>
      <circle cx="333" cy="161" r="7" fill="#dbfafd"/>
    </g>
    ${place(144, 252, host('laundry', n), .97)}
    ${repeat(6, i => `<circle class="mh-float" cx="${i % 2 ? 237+i*9 : 39+i*4}" cy="${212-i*25}" r="${7+i}" fill="#d6fff7" fill-opacity=".44" stroke="white" stroke-width="2"/>`)}
  `
}

function ballroom(n: number) {
  return `${frame('#6b396a', '#86427a')}
    <path fill="#b42d50" ${stroke} d="M12 16H163Q143 109 43 161Q87 180 86 254H12ZM458 16H307Q327 109 427 161Q383 180 384 254H458Z"/>
    <path d="M27 174L66 154M443 174L404 154" stroke="#ffce65" stroke-width="11"/>
    <path d="M25 31Q235 96 445 31" fill="none" stroke="${edge}" stroke-width="4"/>
    ${repeat(10, i => {
      const x = 46 + i * 42, y = 44 + Math.sin(i * .35) * 28
      return `<circle cx="${x}" cy="${y}" r="10" fill="${i < n ? '#fff6ad' : '#be7287'}" ${stroke}/>
        ${i < n ? `<circle cx="${x}" cy="${y}" r="17" fill="#fff6ab" opacity=".3"/>` : ''}`
    })}
    <ellipse cx="224" cy="237" rx="135" ry="35" fill="#ffc967" opacity=".56"/>
    ${place(242, 239, host('ballroom', n), .88)}
    ${repeat(5, i => {
      const x = [61, 130, 384, 414, 90][i]!, y = [149, 122, 127, 173, 190][i]!
      return `<path d="M${x} ${y}L${x<210?96:395} 239" stroke="white" stroke-width="2"/>${place(x, y, balloon(i), .89)}`
    })}
    ${repeat(16, i => `<path d="M${35+i*25} ${93+i*37%142}l${i % 2 === 0 ? 6 : -5} 9" stroke="${accents[i%5]}" stroke-width="5"/>`)}
  `
}

function lift(completed: number) {
  return place(470, 0, `
    <rect width="160" height="620" fill="#5b2942"/>
    <rect x="9" width="142" height="620" fill="#963c47"/>
    <path d="M20 0V620M140 0V620" stroke="#ffad5a" stroke-width="4"/>
    <path fill="#31626a" ${stroke} d="M24 546V181Q79 124 136 181V546Z"/>
    <path d="M80 159V544M29 538V186M131 538V186" stroke="#ffce72" stroke-width="6"/>
    ${repeat(6, i => `<path d="M29 ${188+i*56}l102 56M131 ${188+i*56}l-102 56" stroke="#d78c53" stroke-width="4"/>`)}
    <path fill="#ffe17e" ${stroke} d="M8 564L25 535H135L152 564Z"/>
    <path d="M36 573H124M45 584H115M54 595H106" stroke="#ffb461" stroke-width="7"/>
    <circle cx="80" cy="84" r="64" fill="#f8ae57" ${stroke}/>
    <circle cx="80" cy="84" r="53" fill="#fff3c9" ${stroke}/>
    ${repeat(12, i => `<path d="M80 36V45" transform="rotate(${30*i} 80 84)" stroke="#92444c" stroke-width="4"/>`)}
    <path d="M80 84L80 50" transform="rotate(${(completed % 12)*30} 80 84)" stroke="#ad3449" stroke-width="6" stroke-linecap="round"/>
    <path d="M80 84L57 77" stroke="#46344d" stroke-width="8" stroke-linecap="round"/>
    <circle cx="80" cy="84" r="7" fill="#f7ae4a"/>
    ${place(80, 354, '<rect x="-55" y="-65" width="110" height="84" rx="20" fill="#8b3546" stroke="#feb957" stroke-width="4"/>' + place(0, 0, bell, .8))}
    ${[0, 150].map(x => `<path d="M${x} 12V608" stroke="#f4ad78" stroke-width="5"/>`).join('')}
  `)
}

export const animation = /* css */ `
@media(prefers-reduced-motion:no-preference){
  .mh-motion .mh-eye{transform-origin:center;transform-box:fill-box;animation:mh-blink 5.3s infinite}
  .mh-motion .mh-sway,.mh-motion .mh-joy{transform-origin:bottom center;transform-box:fill-box;animation:mh-wave 2.9s ease-in-out infinite}
  .mh-motion .mh-spin{transform-origin:center;transform-box:fill-box;animation:mh-spin 5.6s linear infinite}
  .mh-motion .mh-float,.mh-motion .mh-hop .mh-guest{animation:mh-float 2.4s ease-in-out infinite}
  .mh-motion .mh-hop .mh-guest{animation-duration:.8s}
  @keyframes mh-blink{0%,92%,97%,100%{transform:scaleY(1)}95%{transform:scaleY(.07)}}
  @keyframes mh-spin{to{transform:rotate(360deg)}}
  @keyframes mh-float{50%{transform:translateY(-6px)}}
  @keyframes mh-wave{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(5deg)}}
}
`

export function hotel(completed = 0, motion = false, visits: Readonly<Record<string, number>> = {}) {
  return `<svg viewBox="0 0 1100 620" aria-hidden="true" focusable="false" class="mh-hotel${motion ? ' mh-motion' : ''}" xmlns="http://www.w3.org/2000/svg">
    ${motion ? '<style>' + animation + '</style>' : ''}
    ${reception(visits.reception ?? 0)}
    ${place(630, 0, breakfast(visits.breakfast ?? 0))}
    ${place(0, 310, laundry(visits.laundry ?? 0))}
    ${place(630, 310, ballroom(visits.ballroom ?? 0))}
    ${lift(completed)}
    <rect x="3" y="3" width="1094" height="614" stroke="#59283a" stroke-width="9" fill="none"/>
  </svg>`
}
