import type { AccessibilityPreferences } from '@core/types'

export const motionAllowed = (prefs: AccessibilityPreferences) =>
  !prefs.lowStressMode && !prefs.reducedMotion && prefs.visualQuality !== 'simple'

const ticketStyle = `
.ri-freight {
  display:inline-flex; gap:7px; align-items:center; justify-self:start; max-width:100%;
  padding:3px 9px 3px 4px; border:1px dashed #91602b; border-radius:10px;
  background:#ffeab2; color:#5f3915; font-weight:770;
}
.ri-freight > span:first-child { flex:none; }
.ri-freight svg { display:block; width:32px; height:32px; }
.ri-freight b { font-variant-numeric:tabular-nums; border-left:1px dashed; padding-left:7px; }
:is(.ri-timetable,.ri-orders) p { margin:0; line-height:1.3; }
:is(.ri-timetable,.ri-orders) .la-iconlabel__text { min-width:0; overflow-wrap:anywhere; }
:is(.ri-orders,.ri-coaches) summary {
  color:#125267; font-weight:760; cursor:pointer; border-radius:10px;
  min-height:48px; padding:10px 0; line-height:1.35;
}
:is(.ri-orders,.ri-coaches) summary .la-iconlabel { display:inline; }
:is(.ri-orders,.ri-coaches) summary svg { margin-right:6px; vertical-align:middle; }
:is(.ri-island,.ri-cab) :is(button,summary):focus-visible {
  outline:3px solid #281959; outline-offset:3px; box-shadow:0 0 0 3px white;
}
`

export const mapStyle = `${ticketStyle}
.ri-island { display:grid; gap:12px; width:100%; min-width:0; container-type:inline-size; }
.railway-map { position:relative; width:100%; aspect-ratio:960/432; isolation:isolate; container-type:inline-size; }
.railway-map > svg { width:100%; height:100%; display:block; border-radius:22px; }
.railway-map .ri-stop {
  left:var(--stop-x); top:var(--stop-y); width:max-content;
  display:flex; position:absolute; transform:translate(-50%,-50%); gap:8px; align-items:center; justify-content:center;
  font:inherit; font-weight:800; line-height:1.16; color:#fff8e3; background:#143e50; cursor:pointer;
  min-width:48px; min-height:48px; border-radius:12px; border:3px solid #fff8e3;
  box-shadow:0 4px 0 #2248509e; padding:6px 12px; max-width:31%; overflow-wrap:anywhere;
}
.railway-map .ri-stop svg { flex:none; }
.railway-map .ri-stop .ri-badge {
  border-radius:50%; color:white; background:#175d49;
}
.railway-map .ri-up-next .ri-badge { background:#143e50; color:#ffdf82; }
.railway-map .ri-up-next { color:#143e50; background:#ffdf82; border-color:#143e50; box-shadow:0 0 0 3px #fff8e3,0 6px 0 #2248509e; }
.railway-map .ri-stop:hover { background:#8b361d; }
.railway-map .ri-up-next:hover { color:white; }
.ri-timetable {
  display:grid; gap:10px 14px; align-items:center; grid-template-columns:minmax(0,1fr) auto;
  padding:13px 16px; text-align:left; line-height:1.24; overflow-wrap:anywhere;
  color:#153e4e; border:2px solid #9a7950; border-radius:16px; background:#fff9e8; box-shadow:0 3px 0 #8b693f;
}
.ri-timetable.ri-welcome { display:flex; align-items:center; justify-content:center; }
.ri-timetable svg { flex:none; }
.ri-contrast .ri-timetable { background:white; color:#10242a; border-color:#14252a; }
.ri-manifest,.ri-itinerary { display:flex; gap:8px; align-items:center; grid-column:1/-1; }
.ri-manifest { flex-wrap:wrap; justify-content:space-between; }
.ri-manifest strong { font-size:1.08em; }
.ri-station {
  display:flex; align-items:center; justify-content:center; gap:4px; padding:6px; flex:1; min-width:0;
  border:2px dashed #877150; border-radius:9px; text-align:center; font-weight:770;
}
.ri-station[data-reached=true] { background:#ddf3df; border:2px solid #438269; }
.ri-station[aria-current] { color:#fff; background:#125267; border:2px solid #125267; }
.ri-times { display:grid; gap:2px; }
.ri-coaches { grid-column:1/-1; min-width:0; border-top:1px dashed #9a7950; margin-bottom:-6px; }
.ri-lines { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(285px,100%),1fr)); gap:10px; margin-bottom:10px; }
.ri-service { display:grid; align-content:start; gap:4px; padding:10px; border-radius:10px; background:#efe7ce; }
.ri-service:first-child { background:#d8eee8; }
.ri-trains { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
.ri-trains > svg { width:calc(14px + var(--capacity) * 24px); max-width:100%; }
.ri-depart {
  background:#ffdf82; color:#153e4e; cursor:pointer; border-radius:12px; padding:8px 12px;
  font:inherit; font-weight:770; min-height:48px; border:2px solid #153e4e; box-shadow:0 2px 0 #153e4e;
}
.ri-depart:hover { background:#ffce61; }
@container (max-width:640px) or (max-width:38em) {
  .railway-map .ri-stop { padding:6px; border-radius:50%; left:30px; top:30px; }
  .railway-map .ri-stop:is([data-station=signal],[data-station=viaduct]) { left:calc(100% - 30px); }
  .railway-map .ri-stop:is([data-station=harbour],[data-station=signal]) { top:calc(100% - 30px); }
  .railway-map .ri-stop span { display:none; }
  .railway-map .ri-stop .ri-badge { position:absolute; right:0; bottom:0; width:17px; height:17px; border:1px solid #fff8e3; }
}
@container (max-width:640px) {
  .ri-timetable { grid-template-columns:minmax(0,1fr); padding:12px; }
  .ri-itinerary { gap:5px; }
  .ri-station { flex-direction:column; padding:6px 2px; align-self:stretch; }
}
@container (max-width:390px) {
  .ri-itinerary { display:grid; grid-template-columns:20px 1fr; gap:5px; }
  .ri-itinerary > svg { transform:rotate(90deg); }
  .ri-station { flex-direction:row; grid-column:2; padding:5px; }
}
`

export const cabStyle = `${ticketStyle}
.ri-cab {
  display:grid; gap:10px; container-type:inline-size; min-width:0;
  padding:12px; border-radius:22px; color:#173a45; background:#fffcf1;
  border:3px solid #b79a69; box-shadow:0 4px 0 #806843;
}
.ri-cab button {
  color:inherit; padding:6px 10px; font:inherit; font-size:.96em; font-weight:760; line-height:1.2;
  min-height:48px; min-width:48px; cursor:pointer; touch-action:manipulation;
  border-radius:12px; background:#f5f8ee; border:2px solid #57757a; box-shadow:0 2px 0 #375e63;
}
.ri-cab button[aria-disabled=true] { cursor:default; }
.ri-cab button[aria-disabled=false]:hover { border-color:#a94026; background:#ffefc0; color:#173a45; }
.ri-cab .ri-board {
  display:grid; grid-template-columns:minmax(0,1fr) minmax(34%,max-content);
  align-items:center; gap:8px; background:#153e4e; padding:9px; border-radius:14px;
}
.ri-track svg { display:block; width:100%; max-height:142px; }
.ri-points {display:grid; gap:10px;}
.ri-cab .ri-switch, .ri-cab .ri-key {
  display:flex; align-items:center; gap:6px; justify-content:center; overflow-wrap:anywhere;
}
.ri-cab .ri-switch { justify-content:flex-start; background:#fff6d4; color:#153e4e; border-color:#ae905a; }
.ri-cab .ri-switch svg { border:2px solid #587079; border-radius:50%; color:transparent; flex:none; }
.ri-cab .ri-switch[aria-pressed=true] { background:#b0f2cc; border-color:#5fc189; }
.ri-cab .ri-switch[aria-pressed=true] svg { color:white; background:#175d49; border-color:#175d49; }
.ri-cab :is(.ri-sign,.ri-readout) {font-weight:800; text-align:center; line-height:1.3;}
.ri-cab .ri-sign {color:#114f61;}
.ri-cargo {display:grid; min-width:0; gap:9px; padding:10px; text-align:center; border-radius:14px; background:#d8eee8;}
.ri-cargo > p {line-height:1.26; justify-content:center; }
.ri-cab :is(.ri-rack,.ri-carriages,.ri-lamps,.ri-actions) {
  display:flex; gap:9px; flex-wrap:wrap; align-items:center; justify-content:center;
}
.ri-cab .ri-slot {
  padding:3px; width:50px; height:50px; position:relative;
  background:#fffaf0; border-color:#52787a;
}
.ri-slot > svg:first-child {display:block; width:100%; height:100%;}
.ri-cab .ri-slot[aria-pressed=true] {background:#fff1aa; border-color:#216849;}
.ri-cab .ri-slot.ri-empty {background:#f7fffc; border-style:dashed; box-shadow:none;}
.ri-slot > svg.la-icon:last-child {
  position:absolute; right:-5px; top:-5px; width:21px; height:21px;
  background:#14633e; color:white; border-radius:50%; border:1px solid white;
}
.ri-cab .ri-car { padding:3px; flex:1 0 76px; max-width:123px; line-height:1.14; }
.ri-car > svg {display:block; width:100%; max-height:58px;}
.ri-cab .ri-bank {
  flex:1 0 43%; max-width:49%; gap:5px; display:flex; align-items:center;
  background:#203c4d; color:#fff4d3; border-color:#132e3e;
}
.ri-bank > svg { display:block; width:100%; max-height:26px; min-width:0; }
.ri-wagon > svg { display:block; margin:auto; width:100%; max-height:92px; }
.ri-cab .ri-key { border-radius:30px; }
.ri-key svg {flex:none;}
.ri-cab .ri-go {background:#125267; color:white; border-color:#0b4357;}
.ri-cab .ri-key[aria-disabled=true] { background:#e5e5db; color:#536164; box-shadow:none; border-color:#97a7a1; }
.ri-orders {
  display:grid; gap:4px; padding:10px 8px 0; text-align:left; overflow-wrap:anywhere;
  border-top:2px dashed #c0a476;
}
.ri-orders details { min-width:0; }
.ri-connections { margin:8px 0 4px; display:flex; gap:8px; flex-wrap:wrap; }
.ri-connections .ri-key { flex:1 0 150px; max-width:100%; border-radius:12px; }
.ri-connections .ri-key[aria-pressed=true] { background:#125267; color:white; border-color:#153e4e; }
.ri-cab .ri-orders .ri-key[aria-pressed=true]:hover { background:#153e4e; color:white; }
.ri-cab.ri-contrast { background:white; color:#10242a; border-color:#14252a; }
.ri-cab.ri-contrast button { border-color:#0d2126; }
.ri-motion .ri-switch svg { transition:background .18s ease; }
@container (max-width:440px) {
  .ri-cab .ri-board { gap:4px; padding:8px; grid-template-columns:minmax(0,1fr) 52%; }
  .ri-cab .ri-switch { padding:6px 4px; font-size:.9em; }
  .ri-cab .ri-cargo { padding:8px; }
  .ri-cab .ri-bank { flex-basis:100%; max-width:none; }
  .ri-cab .ri-slot {width:48px;height:48px;}
}
@media(max-width:460px) {
  .ri-cab { padding:8px; }
}
`
