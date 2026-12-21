import type { AudioPromptService } from '@core/ports';
import type { ActivityResult, Clock, ValidatedTaskInstance } from '@core/types';
import { changeLunch } from '@core/session/lunch';
import {
  checkOrder, compareBeds, forecast, chooseBaskets, cropStory, deliverPair, pairedShares, pretendPayment, toggleChange, crops, deliver, destinations, gardenHint, harvest, marketOrder, newGarden, pack, plant, reserveFlower, reserveSeed, startPacking, surplus,
  type Crop, type Produce, type Garden, type GardenDraft,
} from '@core/session/garden';
import { t } from '@content/strings';
import { button, h, iconLabel, overlay } from '@ui/overlays/dom';
import { LatencyRecorder } from '@ui/minigames/shared/latency';
import { projectResult, type FarmProjectDeps } from '../farmProject';
import { basketArt, beeArt, cropArt, deliveryArt, pairArt, pieceArt } from './art';
import { borderPanel } from './border';
import { lunchPanel } from './lunch';
import { gardenTask, marketAtom } from './task';
import './garden.css';

interface GardenDeps extends FarmProjectDeps {
  garden?: Garden;
  seed?: 'beans' | 'flowers';
  railwaySeed?: boolean;
  audio: AudioPromptService;
  clock: Clock;
  reducedMotion: boolean;
  onSave(next: Garden): Promise<void>;
  onOutcome(task: ValidatedTaskInstance, result: ActivityResult, next: Garden): Promise<void>;
  onBack(): void;
  /** Supplied by the shell: whether the table stands on the grass, and how to walk there. */
  hasTable?(): boolean;
  walkToTable?(): void;
}

export function createGarden(deps: GardenDeps) {
  const { audio } = deps;
  const now = () => deps.clock.monotonicMs();
  let g = deps.garden ?? newGarden();
  let pending = Promise.resolve();
  let busy = false;
  let destroyed = false;
  let retry: (() => void) | undefined;
  let timer: LatencyRecorder | undefined;
  const visibility = () => document.hidden ? timer?.onHidden() : timer?.onVisible();
  document.addEventListener('visibilitychange', visibility);
  const { root, body } = overlay({ titleKey: 'garden.title', audio, onExit: leave });
  root.classList.add('garden');
  root.setAttribute('aria-label', t('garden.title'));
  root.classList.toggle('garden-still', deps.reducedMotion);
  const label = (key: string, slots?: Record<string, string | number>) => iconLabel({ key, slots, audio, tag: 'p' });
  const action = (key: string, fn: () => void, primary = false) =>
    button({ key, audio, kind: primary ? 'primary' : 'secondary', onPress: () => { if (!busy) fn(); } });
  const warning = h('div', 'garden-warning');
  warning.setAttribute('role', 'alert');
  warning.hidden = true;
  warning.append(label('garden.failure'), action('garden.save', () => retry ? retry() : save(g)),
    action('garden.abandon', async () => {
      busy = true;
      await pending;
      if (!destroyed) deps.onBack();
    }));
  body.after(warning);

  // Writes may trail rapid taps. A newer snapshot always contains all earlier changes.
  function save(next: Garden) {
    g = next;
    writing++;
    pending = pending.then(() => deps.onSave(next))
      .then(() => { writing--; warning.hidden = true; offerWalk(); })
      .catch(() => { writing--; warning.hidden = false; });
  }
  let writing = 0;
  /** The table appears once the served meal is saved, so the walk may be offered after the draw. */
  function offerWalk() {
    // Only a saved meal has a table: not while a write is in flight, nor after one failed.
    if (destroyed || writing > 0 || !warning.hidden || g.stage !== 'done' || !g.lunch?.open || !g.lunch.served) return;
    if (!deps.hasTable?.() || !deps.walkToTable || body.querySelector('.garden-walk-table')) return;
    const walk = action('lunch.walk', walkToTable);
    walk.classList.add('garden-walk-table');
    body.append(walk);
  }
  async function leave() {
    if (busy) return;
    busy = true;
    await pending;
    if (destroyed) return;
    if (warning.hidden) deps.onBack();
    else {
      busy = false;
      warning.querySelector('button')!.focus();
    }
  }
  async function walkToTable() {
    if (busy) return;
    busy = true;
    await pending;
    if (destroyed) return;
    // A failed save keeps the overlay and its retry path: the walk waits.
    if (!warning.hidden) {
      busy = false;
      warning.querySelector('button')!.focus();
      return;
    }
    deps.walkToTable?.();
  }
  function go(next: Garden) {
    save(next);
    draw(false);
  }
  function row(...nodes: HTMLElement[]) {
    const el = h('div', 'garden-row');
    el.append(...nodes);
    return el;
  }
  function bed(interactive: boolean) {
    const grid = h('div', 'garden-bed');
    g.bed.forEach((crop, index) => {
      const patch = h(interactive ? 'button' : 'div', 'garden-patch');
      const slots = { number: index + 1, crop: t('garden.' + (crop ?? 'empty')) };
      patch.setAttribute('aria-label', t('garden.patch', slots));
      if (interactive) audio.attachHoldToHear(patch, 'garden.patch', slots);
      else patch.setAttribute('role', 'img');
      patch.append(cropArt(crop, g.stage === 'harvest' || g.stage === 'done'), h('span', 'garden-number', String(index + 1)));
      grid.append(patch);
    });
    if (g.stage === 'bloom') {
      // Rest near the edge the bee crossed, so several bees sharing a
      // destination remain visible in the still picture.
      for (const { from, to } of harvest(g.bed, g.border).flights) {
        const dx = from % 3 - to % 3;
        const dy = Math.floor(from / 3) - Math.floor(to / 3);
        const bee = h('div', 'garden-bee');
        bee.style.left = (to % 3 + .5 + dx * .32) * 100 / 3 + '%';
        bee.style.top = (Math.floor(to / 3) + .5 + dy * .32) * 50 + '%';
        bee.style.setProperty('--dx', dx * 140 + '%');
        bee.style.setProperty('--dy', dy * 140 + '%');
        bee.append(beeArt());
        grid.append(bee);
      }
    }
    return grid;
  }
  function deliveries() {
    const list = h('div', 'garden-deliveries');
    for (const where of destinations) {
      const stock = g.deliveries[where];
      if (!stock) continue;
      const detail = h('div');
      const gift = where === 'neighbour' && stock.beans > 0;
      const message = gift ? (g.neighbourGrowing ? 'garden.growing' : 'garden.gift') : 'garden.done.' + where;
      const flowers = where === 'neighbour' && stock.flowers > 0;
      detail.append(deliveryArt(where, stock, gift && !!g.neighbourGrowing, flowers && !!g.neighbourFlowers));
      if (gift || !flowers || stock.lettuce) detail.append(label(message));
      if (flowers) detail.append(label(g.neighbourFlowers ? 'garden.flowerGrowing' : 'garden.flowerGift'));
      detail.append(label('garden.stock', stock));
      list.append(detail);
    }
    return list;
  }

  function planting() {
    let selected: Crop = 'beans';
    const choices = row();
    choices.classList.add('garden-seeds');
    const history: Garden[] = [];
    const controls = crops.map(crop => {
      const choice = action('garden.' + crop, () => {
        selected = crop;
        controls.forEach(el => el.setAttribute('aria-pressed', String(el === choice)));
      });
      choice.prepend(cropArt(crop));
      choice.setAttribute('aria-pressed', String(selected === crop));
      choices.append(choice);
      return choice;
    });
    const status = h('div');
    status.setAttribute('role', 'status');
    const undo = action('garden.undo', () => {
      if (history.length) change(history.pop()!, false);
    });
    const example = action('garden.example', () => {
      // Compare a flower on either side of one vine with a second vine.
      const bed: Garden['bed'] = harvest(g.bed, g.border).baskets === 4
        ? ['flowers', 'beans', 'flowers', 'lettuce', 'lettuce', null]
        : ['beans', 'flowers', 'beans', 'lettuce', 'lettuce', 'flowers'];
      change({ ...g, bed });
    });
    const grow = action('garden.grow', () => go({ ...g, comparison: undefined, stage: 'bloom' }), true);
    const compare = action('garden.remember', () => {
      change(compareBeds(g, 'remember'));
      swap.focus();
    });
    const swap = action('garden.swapBeds', () => change(compareBeds(g, 'swap')));
    const forget = action('garden.forget', () => {
      change(compareBeds(g, 'forget'));
      compare.focus();
    });
    const plans = h('div', 'garden-plans');
    // The planting status already announces changes. Let the keeper explore
    // the two full layouts on demand instead of announcing twelve patches.
    plans.setAttribute('role', 'group');
    plans.setAttribute('aria-label', t('garden.remember'));
    const tip = label('garden.compare');
    const controlsRow = row(compare, swap, forget);
    let grid = bed(true);
    function change(next: Garden, remember = true) {
      if (remember) {
        history.push(g);
        if (history.length > 24) history.shift();
      }
      save(next);
      const index = [...grid.children].findIndex(patch => patch === document.activeElement);
      const replacement = bed(true);
      grid.replaceWith(replacement);
      grid = replacement;
      refresh();
      if (index >= 0) grid.querySelectorAll('button')[index]!.focus({ preventScroll: true });
    }
    const seed = deps.seed;
    const donated = action('factory.seed', () => {
      const slot = g.bed.indexOf(null);
      if (seed && slot >= 0 && !busy) change(plant(g, slot, seed));
    });
    if (seed) choices.append(donated);
    const train = deps.railwaySeed ? action('village.byRail', () => {
      const slot = g.bed.indexOf(null);
      if (slot >= 0 && !busy) change(plant(g, slot, 'beans'));
    }) : undefined;
    if (train) choices.append(train);
    function refresh() {
      donated.disabled = !g.bed.includes(null);
      if (train) train.disabled = donated.disabled;
      grid.querySelectorAll('button').forEach((patch, i) => {
        patch.addEventListener('click', () => { if (!busy) change(plant(g, i, selected)); });
      });
      const { baskets, flights } = harvest(g.bed, g.border);
      grow.disabled = !baskets || !flights.length;
      undo.disabled = !history.length;
      const missing = crops.filter(c => !g.bed.includes(c));
      const prompt = missing.length === 1 ? 'garden.need.' + missing[0]
        : !baskets ? 'garden.mixed' : !flights.length ? 'garden.nextDoor' : 'garden.ready';
      status.replaceChildren(label(prompt, { baskets }));
      compare.hidden = !!g.comparison;
      plans.hidden = tip.hidden = swap.hidden = forget.hidden = !g.comparison;
      if (g.comparison) {
        const plan = (layout: Garden['bed'], name: string) => {
          const card = h('div');
          const mini = h('div', 'garden-mini');
          layout.forEach((crop, i) => {
            const patch = h('div');
            patch.setAttribute('role', 'img');
            patch.setAttribute('aria-label', t('garden.patch', { number: i + 1, crop: t('garden.' + (crop ?? 'empty')) }));
            patch.append(cropArt(crop));
            mini.append(patch);
          });
          const result = forecast(layout, g.border);
          card.append(label(name), mini);
          for (const key of ['visits', ...crops, 'baskets']) card.append(label('garden.forecast.' + key, result));
          return card;
        };
        plans.replaceChildren(plan(g.bed, 'garden.now'), plan(g.comparison, 'garden.other'));
      }
    }
    refresh();
    body.append(label('garden.choose'), choices, grid, status, row(example, undo, grow));
    body.append(controlsRow, tip, plans);
    body.append(action('border.open', () => go({ ...g, inBorder: true })));
    if (g.border?.cut) body.append(label('border.picked'));
    if (Object.keys(g.deliveries).length) body.append(label('garden.last'), deliveries());
  }

  function basketOffers(limit: number) {
    const offers = row();
    offers.classList.add('garden-offers');
    const remainder = h('div');
    remainder.setAttribute('role', 'status');
    const options = Array.from({ length: limit - 1 }, (_, index) => {
      const count = index + 2;
      const offer = action('garden.customer.' + count, () => {
        save(chooseBaskets(g, count));
        refresh();
      });
      offers.append(offer);
      return offer;
    });
    function refresh() {
      const { groups, left } = marketOrder(g);
      options.forEach((el, i) => el.setAttribute('aria-pressed', String(i + 2 === groups)));
      remainder.replaceChildren(label('garden.remaining', left));
    }
    refresh();
    if (limit > 2) body.append(label('garden.customers'), offers);
    else body.append(label('garden.customer.2'));
    body.append(remainder);
  }

  function packing(resumed: boolean) {
    const { groups } = marketOrder(g);
    const { bouquets } = g;
    const prefix = bouquets ? 'bouquet.' : 'garden.';
    const task = gardenTask(groups, deps, g.draft!.reviewGap, bouquets);
    if (!task) {
      body.append(label('picnic.unavailable'), action('border.back', () => go({ ...g, stage: 'plant', bouquets: undefined, requestedBaskets: undefined, draft: undefined })));
      return;
    }
    const latency = new LatencyRecorder(now, task.interactionDemand);
    timer = latency;
    const rack = row();
    const field = h('label', 'garden-total', t(prefix + 'total'));
    const input = h('input');
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.maxLength = 2;
    input.value = g.draft!.input;
    field.append(input);
    const feedback = h('div');
    feedback.setAttribute('role', 'status');
    const submit = action(prefix + 'check', () => void send(), true);
    const help = action('common.action.hint', () => update(gardenHint(g.draft!, now(), true, bouquets)));
    const hear = action('common.action.hear', async () => {
      update({ ...g.draft!, replays: g.draft!.replays + 1 });
      const start = now();
      await audio.speak(task.promptTextKey, task.promptSlots);
      latency.addExcluded(now() - start);
    });
    const tiles = Array.from({ length: groups }, (_, i) => {
      const tile = h('button', 'garden-basket');
      tile.type = 'button';
      tile.addEventListener('click', e => {
        if (busy) return;
        latency.markFirstAction();
        update(pack(g.draft!, i, e.detail === 0, bouquets));
        input.value = g.draft!.input;
      });
      audio.attachHoldToHear(tile, bouquets ? 'bouquet.pair' : 'garden.basket', { n: i + 1 });
      rack.append(tile);
      return tile;
    });
    function update(draft: GardenDraft) {
      save({ ...g, draft });
      refresh();
    }
    function refresh() {
      const d = g.draft!;
      tiles.forEach((tile, index) => {
        const full = d.filled.includes(index);
        tile.setAttribute('aria-label', t(prefix + (full ? 'full' : 'fill'), { n: index + 1 }));
        tile.setAttribute('aria-pressed', String(full));
        tile.replaceChildren(bouquets ? pairArt(full) : basketArt(full));
      });
      submit.disabled = !d.input;
      help.disabled = d.hints.length >= 2;
      feedback.replaceChildren();
      if (d.hints.length >= 2) feedback.append(bouquets
        ? label('bouquet.worked', { bunches: groups, total: groups * 2 })
        : label('garden.worked', { baskets: groups, sum: Array(groups).fill(4).join(' + '), total: groups * 4 }));
      else if (d.hints.length) feedback.append(label(prefix + 'hint'));
      else if (d.misses) feedback.append(label(prefix + 'retry'));
    }
    input.addEventListener('input', () => {
      if (busy) return;
      latency.markFirstAction();
      const valid = /^\d{0,2}$/.test(input.value);
      update({ ...g.draft!, input: valid ? input.value : '', keyboard: true, filled: [] });
      if (!valid) feedback.replaceChildren(label('picnic.entry'));
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); void send(); }
    });
    async function send() {
      if (busy || !task) return;
      const next = checkOrder(g, now());
      if (next === g) return;
      if (next.draft) {
        update(next.draft);
        input.select();
        return;
      }
      latency.markCommitted();
      const timing = latency.build();
      const result = projectResult(task, g.draft!, { ...timing, interrupted: resumed || timing.interrupted });
      async function commit(validated: ValidatedTaskInstance) {
        busy = true;
        body.inert = true;
        await pending;
        try {
          await deps.onOutcome(validated, result, next);
          retry = undefined;
          warning.hidden = true;
          body.inert = false;
          g = next;
          if (!destroyed) draw(false);
        } catch {
          retry = () => void commit(validated);
          warning.hidden = false;
          warning.querySelector('button')!.focus();
        } finally {
          busy = false;
        }
      }
      await commit(task);
    }
    body.append(label(prefix + 'contents'), rack, row(field, submit), feedback, row(hear, help));
    refresh();
    latency.markRenderReady();
  }

  function loosePieces(stock: Produce) {
    const loose = h('div', 'garden-surplus');
    for (const crop of crops) {
      for (let i = 0; i < stock[crop]; i++) loose.append(pieceArt(crop));
    }
    return loose;
  }

  function previewShares() {
    const preview = h('div', 'garden-story garden-pair');
    preview.setAttribute('role', 'status');
    preview.setAttribute('aria-atomic', 'true');
    function refresh() {
      const pair = pairedShares(g)!;
      preview.replaceChildren(label('garden.splitHome'), loosePieces(pair.pantry), label('garden.stock', pair.pantry),
        label('garden.splitAway'), loosePieces(pair.neighbour), label('garden.stock', pair.neighbour));
      if (pair.hasOdd) preview.append(label('garden.odd.' + g.oddTo));
    }
    refresh();
    body.append(label('garden.pairs'), preview);
    if (pairedShares(g)!.hasOdd) body.append(action('garden.swap', () => {
      save({ ...g, oddTo: g.oddTo === 'pantry' ? 'neighbour' : 'pantry' });
      refresh();
    }));
    body.append(row(action('garden.splitBack', () => {
      go({ ...g, oddTo: undefined });
      body.querySelector<HTMLButtonElement>('.garden-both')?.focus();
    }), action('garden.sendPair', () => go(deliverPair(g)), true)));
  }

  function showHarvest() {
    const title = iconLabel({ key: 'garden.trace', tag: 'h3', audio });
    const grid = bed(false);
    const info = h('div', 'garden-story');
    info.setAttribute('role', 'status');
    info.setAttribute('aria-atomic', 'true');
    const options = crops.map(crop => action('garden.' + crop, () => select(crop)));
    function select(crop: Crop) {
      const story = cropStory(g, crop);
      options.forEach((option, i) => option.setAttribute('aria-pressed', String(crops[i] === crop)));
      Array.from(grid.children).forEach((el, i) => el.classList.toggle('garden-source', g.bed[i] === crop));
      info.replaceChildren(label('garden.' + crop), ...story.sources.map(source => label('garden.source', source)));
      if (story.extra) info.append(label('garden.sourceBee', { extra: story.extra }));
      if (story.border) info.append(label('garden.sourceBorder'));
      info.append(label('garden.split', { total: story.total, packed: story.packed, saved: story.saved }),
        label('garden.sent.' + g.destination, { remaining: g.oddTo ? g.deliveries.neighbour![crop] : story.remaining }));
      if (g.oddTo) info.append(label('garden.sent.pantry', { remaining: g.deliveries.pantry![crop] }));
    }
    const tabs = row(...options);
    tabs.classList.add('garden-offers');
    body.replaceChildren(title, label(g.bouquets ? 'garden.ask.bouquet' : 'garden.ask.basket'), grid, tabs, info,
      action('garden.closeTill', () => {
        draw(false);
        body.querySelector<HTMLButtonElement>('.garden-trace')?.focus();
      }));
    select(g.bouquets ? 'flowers' : 'beans');
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
    body.parentElement!.scrollTop = 0;
  }

  function changeTray(price: number) {
    const tray = row();
    tray.classList.add('garden-till');
    const feedback = h('div');
    feedback.setAttribute('role', 'status');
    feedback.setAttribute('aria-atomic', 'true');
    const coins = Array.from({ length: pretendPayment }, (_, i) => {
      const coin = action('garden.pound', () => {
        save(toggleChange(g, i));
        refresh();
      });
      coin.setAttribute('aria-label', t('garden.coin', { n: i + 1 }));
      tray.append(coin);
      return coin;
    });
    function refresh() {
      const selected = g.changeCoins!;
      coins.forEach((coin, i) => coin.setAttribute('aria-pressed', String(selected.includes(i))));
      const change = selected.length;
      const sum = price + change;
      const cue = sum === pretendPayment ? 'garden.exact' : sum < pretendPayment ? 'garden.short' : 'garden.over';
      feedback.replaceChildren(label('garden.countUp', { price, change, sum }), label(cue, { change }));
    }
    refresh();
    body.append(label('garden.customer.' + price), label('garden.payment', { baskets: price }),
      label('garden.practice'), tray, feedback, action('garden.closeTill', () => {
        go({ ...g, changeCoins: undefined });
        body.querySelector<HTMLButtonElement>('.garden-open-till')?.focus();
      }));
  }

  function draw(initial: boolean) {
    timer = undefined;
    const { stock, flights, baskets } = harvest(g.bed, g.border);
    const { groups, left } = marketOrder(g);
    const prefix = g.bouquets ? 'bouquet.' : 'garden.';
    const heading = () => {
      if (g.lunch?.open) return g.lunch.served ? 'lunch.title' : 'lunch.open';
      if (g.stage === 'share' && g.oddTo) return 'garden.both';
      if (g.changeCoins) return 'garden.till';
      if (g.inBorder) return 'border.title';
      if (g.stage === 'pack') return prefix + 'order';
      return g.stage === 'done' ? 'garden.last' : prefix + g.stage;
    };
    const title = iconLabel({ key: heading(), tag: 'h3', audio, slots: g.lunch?.open
      ? { guests: g.lunch.plates.length }
      : g.bouquets ? { bunches: groups, total: stock.flowers, each: 2 } : { baskets: groups, each: 4, total: groups * 4 } });
    body.replaceChildren(title);
    switch (g.stage) {
      case 'plant':
        if (g.inBorder) {
          body.append(borderPanel(g, audio, next => { if (!busy) save(next); },
            () => { if (!busy) go({ ...g, inBorder: false }); }));
        } else planting();
        break;
      case 'bloom':
        body.append(bed(false), label('garden.pollen'), action('garden.pick', () => go({ ...g, stage: 'harvest' }), true));
        for (const flight of flights) body.append(label('garden.route', { from: flight.from + 1, to: flight.to + 1 }));
        break;
      case 'harvest':
        body.append(bed(false), label('garden.yield', { extra: flights.length * 2 }), label('garden.stock', stock));
        basketOffers(baskets);
        body.append(row(action('garden.toMarket', () => {
            go(startPacking(g, deps.makeIntent(marketAtom(marketOrder(g).groups)).previousIntervalSeconds));
          }, true), action('bouquet.choose', () => {
            go(startPacking(g, deps.makeIntent(marketAtom(stock.flowers / 2, true)).previousIntervalSeconds, true));
          })));
        break;
      case 'pack': packing(initial); break;
      case 'share': {
        if (g.oddTo) {
          previewShares();
          break;
        }
        const rack = row();
        for (let i = 0; i < groups; i++) {
          const full = h('div', 'garden-basket');
          full.append(g.bouquets ? pairArt(true) : basketArt(true));
          rack.append(full);
        }
        const remaining = surplus(g);
        const loose = loosePieces(remaining);
        body.append(rack, label('garden.left'), loose, label('garden.stock', remaining));
        if (left.beans) {
          const seed = action(g.savedSeed ? 'garden.release' : 'garden.reserve', () => {
            go(reserveSeed(g));
            body.querySelector<HTMLButtonElement>('.garden-reserve')?.focus();
          });
          seed.classList.add('garden-reserve');
          body.append(seed);
          if (g.savedSeed) body.append(label('garden.saved'));
        }
        if (left.flowers) {
          const flower = action(g.savedFlower ? 'garden.releaseFlower' : 'garden.reserveFlower', () => {
            go(reserveFlower(g));
            body.querySelector<HTMLButtonElement>('.garden-flower-seed')?.focus();
          });
          flower.classList.add('garden-flower-seed');
          body.append(flower);
          if (g.savedFlower) body.append(label('garden.flowerSaved'));
        }
        if (pairedShares(g)) {
          const both = action('garden.both', () => go({ ...g, oddTo: 'pantry' }));
          both.classList.add('garden-both');
          body.append(both);
        }
        body.append(row(...destinations.map(where => action('garden.' + where, () => go(deliver(g, where))))));
        break;
      }
      case 'done':
        if (g.lunch?.open) {
          body.append(lunchPanel(g, audio, command => {
            if (busy) return g;
            const next = changeLunch(g, command);
            if (next === g) return g;
            if (command === 'serve' || command === 'back') go(next);
            else save(next);
            if (command === 'back') body.querySelector<HTMLButtonElement>('.garden-open-lunch')?.focus();
            return g;
          }));
          offerWalk();
          break;
        }
        if (g.changeCoins) {
          changeTray(groups);
          break;
        }
        if (g.savedSeed) body.append(label('garden.saved'));
        if (g.savedFlower) body.append(label('garden.flowerSaved'));
        const trace = action('garden.trace', showHarvest);
        trace.classList.add('garden-trace');
        const visit = g.lunch?.served ? 'lunch.visit' : g.lunch ? 'lunch.continue' : 'lunch.open';
        const lunch = action(visit, () => go(changeLunch(g, 'open')));
        lunch.classList.add('garden-open-lunch');
        const extras = row(lunch, trace);
        body.append(deliveries(), extras);
        if (!g.bouquets) {
          const till = action('garden.till', () => go({ ...g, changeCoins: [] }));
          till.classList.add('garden-open-till');
          extras.append(till);
        }
        body.append(row(action('common.action.done', leave, true), action('garden.again', () => go(newGarden(g)))));
        break;
    }
    if (!initial) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
      body.parentElement!.scrollTop = 0;
    }
  }
  draw(true);
  return { el: root, destroy() {
    destroyed = true;
    document.removeEventListener('visibilitychange', visibility);
    audio.cancel();
    root.remove();
  } };
}
