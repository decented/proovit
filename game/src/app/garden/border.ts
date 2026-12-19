import { barrelCapacity, emptyBorder, flowering, inBarrel, potSizes, type BorderAction } from '@core/session/border';
import { tend, type Garden } from '@core/session/garden';
import { t } from '@content/strings';
import { button, h, iconLabel } from '@ui/overlays/dom';
import type { AudioPromptService } from '@core/ports';
import { compostArt, potArt, rainArt } from './borderArt';

const species = ['daisy', 'poppy', 'sunflower'];

export function borderPanel(initial: Garden, audio: AudioPromptService, save: (g: Garden) => void, back: () => void) {
  let garden = initial;
  let b = garden.border ?? emptyBorder();
  const panel = h('section', 'garden-border');
  const supplies = h('div', 'border-supplies');
  const tools = h('div', 'garden-row');
  const pots = h('div', 'border-pots');
  const status = h('div', 'border-status');
  const barrel = h('div');
  barrel.setAttribute('role', 'status');
  const compost = h('div');
  const action = (key: string, onPress: () => void) => button({ key, onPress, audio });
  const label = (key: string, slots?: Record<string, string | number>) => iconLabel({ key, slots, audio, tag: 'p' });
  const rain = action('border.rain', () => change('rain'));
  const heap = action(garden.bedding ? 'border.fromPen' : 'border.fromTree', () => change('exchange'));
  const top = h('div');
  top.append(compost, heap);
  const side = h('div');
  side.append(barrel, rain);
  supplies.append(top, side);
  const note = h('div');
  const give = action('border.cut', () => change('cut'));
  const keep = action('border.keep', () => change('keep'));
  const reset = action('border.reset', () => change('reset'));
  const done = button({ key: 'border.back', kind: 'primary', audio, onPress: back });
  status.setAttribute('role', 'status');
  tools.append(reset, give, keep, done);
  panel.append(supplies, note, pots, status, tools);

  const controls = potSizes.map((cap, i) => {
    const plant = t('border.' + species[i]);
    const group = h('div');
    const pot = h('button', 'border-pot');
    pot.type = 'button';
    const slots = { plant, n: cap };
    audio.attachHoldToHear(pot, 'border.goal', slots);
    pot.addEventListener('click', () => {
      if (b.litres[i]! < cap) change({ pot: i, amount: b.litres[i]! + 1 });
    });
    const input = h('input');
    input.setAttribute('aria-label', t('border.label', slots));
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.maxLength = 1;
    input.addEventListener('focus', () => input.select());
    input.addEventListener('input', () => {
      if (!/^\d?$/.test(input.value) || Number(input.value) > cap) {
        input.value = String(b.litres[i]);
        input.select();
        status.replaceChildren(label('border.over', slots));
      } else {
        change({ pot: i, amount: Number(input.value) });
        input.select();
      }
    });
    group.append(label('border.goal', slots), pot, input);
    pots.append(group);
    return { pot, input, slots };
  });

  function change(action: BorderAction) {
    const focus = document.activeElement;
    garden = tend(garden, action);
    b = garden.border ?? emptyBorder();
    save(garden);
    refresh();
    if (focus === reset) controls[0]!.pot.focus();
    else if (focus === rain || focus === heap) {
      if (!heap.hidden) heap.focus();
      else if (!rain.hidden) rain.focus();
      else controls[0]!.pot.focus();
    } else if (focus === give || focus === keep) done.focus();
  }

  function refresh() {
    const ready = b.caught && !!b.source;
    const complete = flowering(b);
    barrel.replaceChildren(rainArt(inBarrel(b), b.caught), label(b.caught ? 'border.left' : 'border.empty', { n: inBarrel(b) }));
    compost.replaceChildren(compostArt(!!b.source));
    if (b.source) compost.append(label('border.ready.' + b.source));
    rain.hidden = b.caught;
    heap.hidden = !!b.source;
    note.replaceChildren();
    if (!b.source) note.append(label('border.supply'));
    else if (ready && !complete) note.append(label('border.water'));
    pots.hidden = !ready;
    reset.hidden = !ready || inBarrel(b) === barrelCapacity || b.cut;
    give.hidden = !complete || b.cut;
    keep.hidden = !b.cut;
    controls.forEach(({ pot, input, slots }, i) => {
      const amount = b.litres[i]!;
      input.value = String(amount);
      input.disabled = b.cut;
      pot.setAttribute('aria-label', t(amount === slots.n ? 'border.full' : 'border.pot', { ...slots, amount }));
      pot.setAttribute('aria-disabled', String(amount === slots.n));
      pot.replaceChildren(potArt(i, amount, b.cut));
    });
    status.replaceChildren();
    if (complete) status.append(label(b.cut ? 'border.picked' : 'border.bloom'));

  }
  refresh();
  return panel;
}
