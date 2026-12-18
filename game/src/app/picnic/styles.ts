export const picnicStyles = `
.la-picnic [hidden] { display:none !important; }
.la-picnic .la-overlay__panel { max-width: 680px; }
.la-picnic .la-overlay__header { margin-bottom: 12px; }
.la-picnic .la-overlay__body { text-align:center; }
.la-picnic .la-btn { margin:0; min-height:48px; padding:8px 14px; justify-content:center; }
.la-picnic .la-overlay__body > * { margin: 0; line-height: 1.35; }
.la-picnic .la-overlay__body > :not(:first-child, [hidden], .picnic-sr) { margin-top: 12px; }
.la-picnic .picnic-invite { max-width: 32em; font-size: 1.12em; }
.la-picnic .picnic-prompt { font-size:1.24em; font-weight:800; }
.la-picnic .picnic-step { color:#69573d; font-weight:700; }
.la-picnic .picnic-choices, .la-picnic .picnic-row { display:flex; gap:12px; align-items:center; justify-content:center; flex-wrap:wrap; }
.la-picnic .picnic-choices .la-btn { flex:1; flex-direction:column; padding: 16px 10px; border-radius: 20px; }
.la-picnic .picnic-mat {
  --colour: #70b3ce;
  background-color: var(--colour);
  background-image: linear-gradient(90deg, #ffffff70 50%, transparent 50%),linear-gradient(#ffffff70 50%, transparent 50%);
  background-size: 28px 28px;
  box-shadow: inset 0 0 0 2px #462e1a23, 0 3px 0 #81542e3c;
  border-radius: 16px;
}
.la-picnic .picnic-yellow { --colour:#f1be46; }
.la-picnic .picnic-sample { width:100%; min-height:90px; display:flex; align-items:center; justify-content:center; }
.la-picnic .picnic-sample .picnic-fruit { width:29%; margin: -2px; }
.la-picnic .picnic-sample .picnic-fruit:nth-child(2) { transform:translateY(-10%); }
.la-picnic .picnic-fruit { display:grid; grid-template-columns:repeat(var(--cols),minmax(0,1fr)); width:100%; justify-items:center; }
.la-picnic .picnic-fruit svg { display:block; width:100%; max-width:44px; filter:drop-shadow(0 2px 0 #483c282b); }
.la-picnic .picnic-plates { display:grid; gap:10px; grid-template-columns:repeat(var(--plates),minmax(0,1fr)); padding:14px; }
.la-picnic .picnic-plate {
  display:flex; flex-direction:column; align-items:center; justify-content:center;
  font:inherit; font-weight:700; color:inherit; border:3px solid #ece4cf; background:#fffdf8;
  padding:8px; border-radius: 28px; box-shadow: 0 4px 0 #98774577, inset 0 0 0 1px #daba8e;
  cursor:pointer; min-height:106px; min-width:48px;
}
.la-picnic .picnic-plate .picnic-fruit { max-width:132px; margin-block:auto; }
.la-picnic .picnic-plate:hover { border-color:#b59161; }
.la-picnic .picnic-plate[aria-pressed=true] { border-color:#356749; background:#edf6df; box-shadow:0 4px 0 #356749; }
.la-picnic .picnic-plate strong { display:flex; align-items:center; justify-content:center; gap:4px; margin-top:6px; font-size:.9em; }
.la-picnic .picnic-plate:focus-visible, .la-picnic input:focus-visible { outline:3px solid #8f4436; outline-offset:2px; }
.la-picnic .picnic-total { display:flex; align-items:center; gap:8px; font-weight:800; }
.la-picnic .picnic-total input { width:3.2em; min-height:48px; text-align:center; font:inherit; font-size:1.2em; border:2px solid #986f42; border-radius:14px; color:inherit; background:white; }
.la-picnic .picnic-feedback { background:#fff0ca; border-radius:14px; padding:10px; }
.la-picnic .picnic-spread { width:100%; padding:10px; border-spacing:4px; }
.la-picnic .picnic-spread :is(th,td) { font-weight:700; border-radius:8px; padding:7px; background:#fffdf8; }
.la-picnic .picnic-spread .picnic-fruit { display:inline-block; width:30px; vertical-align:middle; margin-right:6px; }
.la-picnic .picnic-spread td { font-size:1.2em; }
.la-picnic .picnic-save { color:#733529; }
.la-picnic .picnic-sr { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.la-picnic:not(.picnic-still) .picnic-plate[aria-pressed=true] .picnic-fruit { animation:plate-up .16s ease; }
@keyframes plate-up { from {transform:translateY(4px)} to {transform:translateY(0)} }
@media (max-width:520px), (max-height:565px) {
  .la-picnic {padding:4px;}
  .la-picnic .la-overlay__panel { padding:10px; max-height:96dvh; border-width:4px; }
  .la-picnic .la-overlay__header {gap:8px; margin-bottom:8px;}
  .la-picnic .la-overlay__title {font-size:1.05em; padding:4px 9px;}
  .la-picnic .la-btn { padding:7px 10px; gap:6px; }
  .la-picnic .picnic-plates {gap:8px; padding:10px;}
  .la-picnic .picnic-plate {padding:4px; border-radius:18px; min-height:84px;}
  .la-picnic .picnic-prompt {font-size:1.06em;}
  .la-picnic .picnic-spread {padding:4px;}
  .la-picnic .picnic-spread .picnic-fruit {width:22px; margin-right:2px;}
  .la-picnic .picnic-spread :is(th,td) {font-size:.95em; padding:5px;}
  .la-picnic .la-overlay__body > :not(:first-child, [hidden], .picnic-sr) { margin-top:8px; }
}
@media (max-width:480px) {
  .la-picnic .picnic-plates {grid-template-columns:repeat(2,minmax(0,1fr));}
  .la-picnic .picnic-fruit svg {max-width:30px;}
  .la-picnic .picnic-plate .picnic-fruit {max-width:92px;}
}
@media (prefers-reduced-motion: reduce) {
  .la-picnic .picnic-plate[aria-pressed=true] .picnic-fruit { animation:none !important; }
}
.la-picnic.picnic-still .la-btn { transition:none; }
`;
