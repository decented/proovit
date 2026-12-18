import type { AccessibilityPreferences } from '@core/types'

export const motionAllowed = (prefs: AccessibilityPreferences) =>
  !prefs.reducedMotion && !prefs.lowStressMode && prefs.visualQuality !== 'simple'

const controls = /* css */ `
.mh-lobby,.mh-service{container-type:inline-size;color:#482638;min-width:0;overflow-wrap:anywhere}
.mh-lobby .mh-button,.mh-service .mh-button{
  display:inline-flex;justify-content:center;align-items:center;gap:7px;background:#fff4ce;color:#53233a;
  margin:0;min-height:48px;min-width:48px;max-width:100%;padding:8px 14px;font:inherit;line-height:1.15;font-weight:800;
  border:2px solid #49283c;box-shadow:0 3px 0 #49283c;border-radius:14px;cursor:pointer;touch-action:manipulation
}
.mh-button>svg{flex:none}
.mh-button span{min-width:0}
.mh-button:hover:not([aria-disabled=true]),.mh-button:focus-visible{background:#ffdb81}
.mh-button[aria-disabled=true]{box-shadow:none;cursor:default}
.mh-button:focus-visible,.mh-book summary:focus-visible,.mh-slider:focus-visible{outline:3px solid #002f52;outline-offset:3px;box-shadow:0 0 0 7px #ffdf68}
.mh-contrast .mh-button,.mh-contrast .mh-letter{background:white;color:#061431;border:2px solid #061431}
`

export const mapStyle = controls + /* css */ `
.mh-map{position:relative;overflow:hidden;border-radius:20px;isolation:isolate;box-shadow:0 5px 0 #56253f33}
.mh-map>.mh-hotel{display:block;width:100%;height:auto}
.mh-map .mh-door{position:absolute;translate:-50% -50%;border-radius:30px;outline:2px solid #ffc465;outline-offset:-6px;padding:10px 16px}
.mh-book{margin-top:14px;background:#fffbef;border-radius:17px;box-shadow:inset 0 0 0 1px #76343a40}
.mh-book summary{display:flex;justify-content:center;align-items:center;gap:8px;font-weight:800;min-height:48px;padding:8px 12px;cursor:pointer;list-style:none}
.mh-book summary::-webkit-details-marker{display:none}
.mh-book summary::after{content:'';width:8px;height:8px;border:solid currentColor;border-width:0 3px 3px 0;transform:rotate(45deg);margin-left:5px}
.mh-book[open] summary::after{transform:rotate(225deg)}
.mh-book>p{text-align:center;padding:4px 10px 20px}
.mh-letter,.mh-nav{display:flex;align-items:center;justify-content:center;gap:16px;padding:8px 12px 16px}
.mh-letter .mh-face{width:min(22%,110px);flex:none}
.mh-letter p{line-height:1.4}
.mh-letter p+p{font-weight:700;color:#145351}
.mh-letter svg{width:100%}
.mh-band{margin-top:16px;display:grid;grid-template-columns:44% minmax(0,1fr);padding:10px;gap:16px;align-items:center;background:#fff8e3;border-radius:19px;border:2px solid #713347}
.mh-bill{line-height:1.35}
.mh-bill p{margin:5px 0}
.mh-bill p:empty{display:none}
.mh-bill p[role=status]{font-weight:700;color:#145351}
.mh-concert svg{display:block;width:100%;border-radius:13px}
.mh-tickets{display:flex;flex-wrap:wrap;gap:10px}
.mh-lobby .mh-tickets button{padding:6px 9px}
.mh-tickets:not(:empty){margin:10px 0 5px}
.mh-signature{font-style:italic}
@container(max-width:650px){.mh-band{grid-template-columns:1fr;gap:10px}.mh-bill{text-align:center}.mh-tickets{justify-content:center}}
@container(max-width:680px){.mh-map .mh-door{border-radius:50%;padding:5px}.mh-door span{display:none}}
@container(max-width:410px){
  .mh-letter{gap:8px}
  .mh-map .mh-door:not(:focus-visible){border:0;outline:none;box-shadow:none;background:radial-gradient(circle at 50% 60%,#fff4ce 15px,#49283c 16px 18px,transparent 19px)}
  .mh-map .mh-door svg{translate:0 4px}
  .mh-map .mh-door:nth-of-type(odd){margin-left:-9%}
  .mh-map .mh-door:nth-of-type(even){margin-left:9%}
  .mh-map .mh-door:nth-of-type(-n+2){margin-top:-6px}
}
`

export const benchStyle = controls + /* css */ `
.mh-service{display:grid;gap:13px;border:2px solid #6f3040;background:#f9cf9d;
  border-radius:22px;box-shadow:0 4px 0 #78403c33;overflow:hidden;padding:0 12px 16px}
.mh-counter{display:flex;align-items:center;gap:14px;padding:10px 14px 0;
  background:repeating-linear-gradient(90deg,#1c6264 0 18px,#237376 18px 34px);border-bottom:6px solid #6c2a3e;margin:0 -12px}
.mh-counter .mh-face{width:30%;max-width:172px;flex:none}
.mh-face svg{width:100%;display:block}
.mh-speech{position:relative;border-radius:17px;line-height:1.3;margin:0 0 12px;background:#fffaf0;padding:11px 14px;box-shadow:0 3px 0 #51253844}
.mh-speech::before{content:'';position:absolute;left:-12px;top:42%;border:7px solid transparent;border-right-color:#fffaf0}
.mh-speech strong{color:#843141}
.mh-service .mh-speech p+p{font-weight:bold;color:#155454;margin-top:5px}
.mh-visitor{display:flex;align-items:center;justify-content:center;gap:10px;line-height:1.35}
.mh-visitor svg{width:clamp(53px,14cqw,78px);flex:none}
.mh-visitor>div{background:#fffbec;padding:7px 10px;border-radius:15px}
.mh-visitor p{font-weight:bold;color:#145351}
.mh-work,.mh-tools,.mh-row,.mh-readings,.mh-table,.mh-flex{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:9px;min-width:0}
.mh-row,.mh-table{width:100%}
.mh-work{gap:12px}
.mh-tools{padding-top:2px}
.mh-service .mh-main{background:#154e50;color:#fffefa;border-color:#15343c;box-shadow:0 3px 0 #15343c}
.mh-service .mh-main:hover:not([aria-disabled=true]){background:#1c6467}
.mh-service .mh-button[aria-disabled=true]:not(.mh-object){background:#f4e6d8;color:#64535d;border-color:#987478;box-shadow:none}
.mh-reading{display:flex;align-items:center;justify-content:center;gap:8px;color:#49283c;font-weight:750}
.mh-reading strong{border-radius:12px;background:#fff9dc;border:2px solid #77364b;font-size:1.22em;padding:3px 12px}
.mh-work .mh-object{position:relative;width:clamp(48px,13cqw,76px);padding:2px;border-radius:13px}
.mh-work .mh-object>svg{width:100%;height:auto}
.mh-work .mh-object[aria-pressed=true]{background:#87dbc0;border-color:#174343}
.mh-work .mh-object[aria-pressed=true]::after{content:'';position:absolute;right:3px;top:4px;width:10px;height:6px;border-left:3px solid #163531;border-bottom:3px solid #163531;transform:rotate(-45deg)}
.mh-work .mh-empty{background:#e0ae87;border-style:dashed}
.mh-row[hidden],.mh-table[hidden],.mh-tools[hidden],.mh-button[hidden],.mh-reading[hidden]{display:none}
.mh-table{padding:7px 9px;gap:6px;background:#fffbec;border-radius:15px;box-shadow:inset 0 0 0 2px #86334a55}
.mh-table>svg{width:clamp(48px,13cqw,80px);height:auto;display:block}
.mh-service .mh-party button:not([hidden]){display:grid;gap:2px;font-size:.92em;justify-items:center;padding:5px}
.mh-service .mh-party button>div{width:clamp(51px,13cqw,76px)}
.mh-party svg{display:block;width:100%}
.mh-service .mh-party .mh-button.mh-full[aria-disabled=true]{background:#8ce4c1;color:#153a42;border-color:#153a42}
.mh-pans{display:flex;align-items:center;gap:15px;justify-content:center;width:100%}
.mh-pans>svg{width:min(46%,139px)}
.mh-towels{display:flex;flex-wrap:wrap;width:100%;justify-content:center;gap:4px;padding:9px;border-radius:15px;background:#ffe8c0}
.mh-towels>svg{width:calc((100% - 40px) / 10);min-width:15px;max-width:48px;display:block}
.mh-slider{width:100%;height:48px;accent-color:#8a2c49;cursor:pointer;margin:0}
.mh-service.mh-contrast,.mh-contrast .mh-reading strong,.mh-contrast .mh-speech{background:white;color:#091432}
.mh-contrast .mh-counter{background:#182840}
@container(max-width:410px){
  .mh-counter{padding:8px 8px 0;gap:8px}
  .mh-counter .mh-face{width:25%}
  .mh-speech{padding:9px}
  .mh-service .mh-tools button{padding:7px 10px}
  .mh-work .mh-row{gap:6px}
}
`
