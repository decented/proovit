import type { AudioPromptService } from '@core/ports';
import type { Garden, Produce } from '@core/session/garden';
import { beansPerRoll, guestCounts, lunchIngredients, readyForLunch, type LunchAction } from '@core/session/lunch';
import { t } from '@content/strings';
import { button, h, iconLabel } from '@ui/overlays/dom';
import { lunchArt, rollArt } from './lunchArt';
import './lunch.css';

function ingredients(garden: Garden, audio: AudioPromptService) {
  const label = (key: string, slots?: Record<string, string | number>) => iconLabel({ key, slots, audio, tag: 'p' });
  const { used, village, seed, later } = lunchIngredients(garden)!;
  const guests = garden.lunch!.plates.length;
  const table = h('table', 'lunch-sources');
  table.setAttribute('aria-label', t('lunch.sources'));
  const header = table.createTHead().insertRow();
  header.append(h('td'));
  for (const key of ['garden.beans', 'lunch.lettuces']) {
    const col = h('th');
    col.scope = 'col';
    col.append(iconLabel({ key, audio }));
    header.append(col);
  }
  const rows = table.createTBody();
  function source(key: string, amount: Pick<Produce, 'beans' | 'lettuce'>) {
    const row = rows.insertRow();
    const heading = h('th');
    heading.scope = 'row';
    heading.append(iconLabel({ key, audio, slots: { guests } }));
    row.append(heading);
    for (const crop of ['beans', 'lettuce'] as const) {
      const cell = row.insertCell();
      cell.textContent = String(amount[crop]);
      audio.attachHoldToHear(cell, 'lunch.amount.' + crop, { source: t(key, { guests }), amount: amount[crop] });
    }
  }
  source('lunch.from.' + (garden.oddTo ? 'both' : garden.destination), used);
  source('lunch.village', village);
  source('lunch.total', { beans: used.beans + village.beans, lettuce: used.lettuce + village.lettuce });
  const detail = h('div', 'lunch-details');
  detail.append(table);
  if (seed.beans || seed.flowers) {
    detail.append(label(seed.beans && seed.flowers ? 'lunch.seed' : seed.beans ? 'lunch.seed.beans' : 'lunch.seed.flowers'));
  }
  if (used.flowers) detail.append(label('lunch.jug', used));
  if (later.beans || later.lettuce || later.flowers) detail.append(label('lunch.later', later));
  return detail;
}

/** The meal on the table. Shared by the garden overlay and the read-only
 * view opened from the table on the grass, so both show the same thing. */
export function servedLunch(garden: Garden, audio: AudioPromptService, back: HTMLElement) {
  const panel = h('section', 'garden-lunch');
  const label = (key: string, slots?: Record<string, string | number>) => iconLabel({ key, slots, audio, tag: 'p' });
  const guests = garden.lunch!.plates.length;
  const { used } = lunchIngredients(garden)!;
  panel.append(lunchArt(guests, used.flowers),
    label('lunch.together', { guests, each: beansPerRoll, total: guests * beansPerRoll }),
    label('lunch.halves', { lettuce: guests / 2, guests }), ingredients(garden, audio), back);
  return panel;
}

/** Changing the guest list updates the plan. Placing a bean only changes
 * one roll and the spoken count, keeping keyboard focus on the same plate. */
export function lunchPanel(initial: Garden, audio: AudioPromptService, change: (action: LunchAction) => Garden) {
  let garden = initial;
  const panel = h('section', 'garden-lunch');
  const label = (key: string, slots?: Record<string, string | number>) => iconLabel({ key, slots, audio, tag: 'p' });
  const back = button({ key: 'garden.closeTill', audio, onPress: () => change('back') });

  if (garden.lunch!.served) return servedLunch(garden, audio, back);

  const seats = h('div', 'garden-row garden-offers');
  seats.setAttribute('role', 'group');
  seats.setAttribute('aria-label', t('lunch.choose'));
  const question = label('lunch.choose');
  question.classList.add('lunch-question');
  seats.append(question);
  const controls = guestCounts.map(guests => {
    const option = button({ key: 'lunch.guests', slots: { guests }, audio, onPress: () => {
      garden = change({ guests });
      arrange();
    } });
    option.setAttribute('aria-label', t('lunch.guests', { guests }));
    option.append(h('span', 'lunch-number', String(guests)));
    seats.append(option);
    return option;
  });
  const cloth = h('div', 'lunch-cloth');
  const count = h('div', 'lunch-count');
  count.setAttribute('role', 'status');
  count.setAttribute('aria-atomic', 'true');
  const serve = button({ key: 'lunch.serve', kind: 'primary', audio, onPress: () => change('serve') });
  const actions = h('div', 'garden-row');
  actions.append(back, serve);
  const supplies = h('div', 'lunch-supplies');
  function refreshCount() {
    const lunch = garden.lunch!;
    const placed = lunch.plates.reduce((sum, n) => sum + n, 0);
    serve.disabled = !readyForLunch(lunch);
    count.replaceChildren(serve.disabled
      ? label('lunch.count', { placed, total: lunch.plates.length * beansPerRoll })
      : label('lunch.equal', { each: beansPerRoll }));
  }
  function arrange() {
    const guests = garden.lunch!.plates.length;
    controls.forEach((el, i) => el.setAttribute('aria-pressed', String(guestCounts[i] === guests)));
    cloth.dataset.guests = String(guests);
    cloth.replaceChildren();
    garden.lunch!.plates.forEach((_, plate) => {
      const roll = h('button', 'lunch-roll');
      roll.type = 'button';
      const slots = { n: plate + 1, count: 0, action: '' };
      audio.attachHoldToHear(roll, 'lunch.roll', slots);
      function refreshRoll() {
        slots.count = garden.lunch!.plates[plate]!;
        slots.action = t(slots.count === beansPerRoll ? 'lunch.clear' : 'lunch.add');
        roll.setAttribute('aria-label', t('lunch.roll', slots));
        roll.replaceChildren(rollArt(slots.count));
      }
      roll.addEventListener('click', () => {
        garden = change({ plate });
        refreshRoll();
        refreshCount();
      });
      refreshRoll();
      cloth.append(roll);
    });
    refreshCount();
    supplies.replaceChildren(ingredients(garden, audio));
  }
  arrange();
  panel.append(seats, label('lunch.tap', { each: beansPerRoll }), cloth, count, actions,
    label('lunch.recipe'), supplies);
  return panel;
}
