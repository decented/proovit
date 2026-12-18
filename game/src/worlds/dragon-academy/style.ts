import type { AccessibilityPreferences } from '@core/types'

export function motionAllowed(prefs: AccessibilityPreferences) {
  return !prefs.reducedMotion && !prefs.lowStressMode && prefs.visualQuality !== 'simple'
}

export const mapStyle = /* css */ `
.da-sanctuary{container-type:inline-size;color:#36294e}
.da-map{position:relative;isolation:isolate;overflow:hidden;border-radius:22px;box-shadow:0 5px 0 #47347032}
.da-map>.da-panorama{display:block;width:100%;height:auto}
.da-map .da-spot{position:absolute;transform:translate(-50%,-50%);display:flex;gap:7px;align-items:center;justify-content:center;min-height:48px;min-width:48px;margin:0;padding:8px 13px;border-radius:32px;border:2px solid #452b68;background:#fff9e3;color:#392955;box-shadow:0 4px 0 #392955;font:inherit;font-weight:800;cursor:pointer}
.da-spot:hover,.da-spot:focus-visible{background:#ffe39a}
.da-family{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin-top:12px}
.da-member{display:flex;align-items:center;gap:4px;padding:4px 8px;border-radius:16px;background:#fffcf6;box-shadow:inset 0 0 0 1px #46256828;overflow-wrap:anywhere}
.da-thumb{width:38%;max-width:92px;flex:none}
.da-thumb svg{display:block;width:100%}
.da-member strong,.da-member span{display:block;line-height:1.25}
.da-member span{font-size:.86em;color:#584971}
.da-read{margin:15px 0 0;font-weight:700}
.da-member,.da-page-turn button{font:inherit;color:inherit;cursor:pointer;min-height:48px;min-width:48px;border:2px solid transparent}
.da-member{text-align:left}
.da-member:hover,.da-member[aria-expanded=true]{border-color:#483264;background:#fff1be}
.da-member:focus-visible,.da-page-turn button:focus-visible{outline:3px solid #166e75;outline-offset:2px}
.da-book:not([hidden]){display:grid;grid-template-columns:minmax(0,42%) 1fr;gap:15px;align-items:center;border-radius:20px;background:#fffcf3;padding:10px;margin-top:12px;border:2px solid #694e83}
.da-page-art svg{display:block;width:100%;border-radius:13px}
.da-page-text{line-height:1.4;padding:5px;overflow-wrap:anywhere;min-width:0}
.da-page-text p{margin:5px 0}
.da-page-turn:not([hidden]){display:flex;gap:12px;align-items:center;text-align:center;justify-content:center}
.da-page-turn button{border:2px solid #55416f;border-radius:50%;background:#e8e4ff;display:grid;place-items:center}
.da-contrast .da-book,.da-contrast .da-page-turn button{background:white;color:#101737;border-color:#101737}
.da-contrast .da-member[aria-expanded=true]{background:#ffe76e}
@container (max-width:530px){.da-book:not([hidden]){grid-template-columns:1fr;gap:4px}}
.da-contrast .da-member,.da-contrast .da-map .da-spot{background:white;color:#101737;border:2px solid #101737}
@container (max-width:740px){
  .da-map .da-spot{padding:6px;border-radius:50%;box-shadow:0 2px 0 #392955}
  .da-spot span{display:none}
  .da-family{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
}
@container (max-width:380px){
  .da-member{padding:4px;gap:2px}
  .da-thumb{width:31%}
  /* Keep the full touch area while leaving room to see the companion. */
  .da-map .da-spot:not(:focus-visible){border:0;box-shadow:none;background:radial-gradient(circle at 50% 60%,#fff9e3 15px,#452b68 16px 18px,transparent 19px)}
  .da-map .da-spot svg{translate:0 4px}
  .da-map .da-spot:nth-of-type(2){margin-left:4%}
  .da-map .da-spot:nth-of-type(4){margin-left:-4%}
}
`

export const benchStyle = /* css */ `
.da-spell{container-type:inline-size;display:grid;gap:10px;padding:clamp(10px,2vw,18px);border:2px solid #4a3967;border-radius:24px;background:radial-gradient(ellipse at 50% 5%,#8666b7,#48346e 70%);color:white;box-shadow:0 5px 0 #3c27572b}
.da-spell svg{display:block}
.da-spell button{font:inherit;font-weight:800;color:#382452;cursor:pointer;min-height:48px;min-width:48px;margin:0;max-width:100%;line-height:1.2;touch-action:manipulation}
.da-spell button:focus-visible,.da-map button:focus-visible{outline:3px solid #10637b;outline-offset:3px;box-shadow:0 0 0 6px #ffda70}
.da-headline,.da-tools,.da-action,.da-gauges,.da-lab,.da-garden{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:10px}
.da-headline{justify-content:space-evenly}
.da-companion{display:flex;align-items:center;gap:6px;font-weight:800}
.da-companion svg{width:clamp(86px,22cqw,138px);height:auto;overflow:visible}
.da-meter{display:grid;justify-items:center;gap:3px;line-height:1.1;text-align:center}
.da-meter strong{font:inherit;font-size:1.45em;font-weight:850;background:#ffdf91;color:#362345;min-width:2em;padding:4px 10px;border-radius:16px}
.da-gauges{align-items:stretch;font-weight:700}
.da-work{display:grid;gap:10px;justify-items:center;align-items:center;min-width:0}
.da-action,.da-unit,.da-vial,.da-seed{padding:8px 13px;border-radius:17px;border:2px solid #342150;box-shadow:0 3px 0 #301f49;background:#fff6de}
.da-action svg{flex:none}
.da-action span,.da-vial span{overflow-wrap:anywhere;min-width:0}
.da-action.da-commit{background:#8cf1cc}
.da-spell button[aria-disabled=true]{cursor:default}
.da-spell button.da-action[aria-disabled=true]{opacity:.72;box-shadow:none}
.da-spell button:not([aria-disabled=true]):hover{background:#ffe08a}
.da-spell button:not([aria-disabled=true]):active{box-shadow:none;transform:translateY(2px)}
.da-wreath{position:relative;width:min(100%,292px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,#ffdf994f 0%,#ffcf5800 50%,#23173688 51%,#23173650 61%,transparent 62%)}
.da-wreath .da-unit{position:absolute;translate:-50% -50%}
.da-wreath>svg{position:absolute;width:54%;left:23%;top:50%;translate:0 -50%}
.da-grid{display:grid;gap:5px;grid-template-columns:repeat(5,minmax(48px,1fr));max-width:100%;width:min(100%,340px)}
.da-unit{display:grid;place-items:center;min-width:48px;min-height:48px;border-radius:50%;padding:2px;background:#fff2db}
.da-wreath .da-unit{width:clamp(48px,17cqw,56px);height:clamp(48px,17cqw,56px)}
.da-unit>svg{width:100%;max-width:50px}
.da-unit.da-empty{background:#392459;border:2px dashed #ffdb88;box-shadow:none}
.da-empty>svg{opacity:.18}
.da-unit.da-fixed{background:#e8b5a0}
.da-unit[aria-pressed=true],.da-seed[aria-pressed=true]{background:#8debd0;border-color:#301a43}
.da-unit.da-selected,.da-unit.da-fixed{position:relative}
.da-wreath .da-unit.da-selected,.da-wreath .da-unit.da-fixed{position:absolute}
.da-unit.da-selected::after,.da-unit.da-fixed::after{content:'';position:absolute;bottom:0;right:-2px;width:10px;height:10px;border:2px solid #32254d;border-radius:50%;background:white}
.da-unit.da-selected::after{width:10px;height:6px;border:none;border-left:4px solid #133d3a;border-bottom:4px solid #133d3a;transform:rotate(-45deg);bottom:3px;right:0;background:transparent;border-radius:0}
.da-lab{width:100%;gap:10px}
.da-vial{display:grid;grid-template-columns:minmax(0,1fr);justify-items:center;align-content:center;padding:5px 8px;gap:2px;flex:1 1 84px;max-width:153px;min-width:0}
.da-vial>span:first-child{width:min(100%,116px);min-width:0}
.da-vial svg{width:100%}
.da-pot{width:30%;min-width:88px;max-width:160px}
.da-pot>svg,.da-seed>svg,.da-basket>svg{width:100%}
.da-garden{width:100%;gap:6px;min-height:66px;padding:6px;border-radius:18px;background:#382456aa}
.da-basket,.da-seed{flex:0 1 15%;max-width:96px;min-width:60px;padding:4px}
.da-loom:not([hidden]){display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr);gap:14px;max-width:460px;align-items:center}
.da-loom>div>svg{width:100%}
.da-thread{display:grid;gap:10px;justify-items:stretch}
.da-loom+strong{text-align:center}
.da-thread button[data-thread="-1"][aria-disabled=false]{background:#ffdc85}
.da-garden:empty{display:none}
@container(max-width:410px){
  .da-loom:not([hidden]){grid-template-columns:minmax(0,1fr);justify-items:center}
  .da-loom>div>svg{max-width:185px}
  .da-thread{display:flex;flex-wrap:wrap;justify-content:center}
}
.da-reveal{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;text-align:center;font-size:1.18em;font-weight:800}
.da-reveal svg{width:min(55%,220px);overflow:visible}
.da-reveal.da-window svg{width:min(100%,360px);border-radius:16px;overflow:hidden}
.da-contrast.da-spell{background:#182045;border-color:white}
.da-contrast.da-spell button{background:white;color:#0e1836;border:2px solid #0e1836}
.da-contrast.da-spell .da-unit.da-empty{border:3px dashed #0e1836}
.da-contrast.da-spell button[aria-pressed=true]{background:#ffe76e}
@container(max-width:284px){
  .da-grid{grid-template-columns:repeat(4,minmax(48px,1fr))}
  .da-wreath .da-unit{width:48px;height:48px}
}
@media(prefers-reduced-motion:no-preference){
  .da-living .da-selected>svg,.da-living .da-seed[aria-pressed=true]>svg,.da-living .da-reveal>svg{animation:da-sprout .45s ease-out}
  @keyframes da-sprout{0%{transform:scale(.55) rotate(-10deg)}60%{transform:scale(1.07)}100%{transform:scale(1)}}
}
`
