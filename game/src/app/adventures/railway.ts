import type { OpenOrder } from './workOrders';
import type { AudioPromptService } from '@core/ports';
import {
  arrive,
  depart,
  setRoute,
  setSignal,
  loadGoods,
  packFreight,
  unloadGoods,
  boardPassengers,
  alightPassengers,
  paintEngine,
  tendEngine,
  railwayState,
  routeMinutes,
  routeVia,
  stops,
  goods,
  goodsAt,
  ticketsAt,
  cargoDestinations,
  capacity,
  maintenance,
  serviceTimes,
  selectService,
  editService,
  newTimetable,
  type Railway,
  type Stop,
  type Destination,
  type Focus,
  type LandView,
} from '@core/session/railway';
import { t, catalogue } from '@content/strings';
import { h, svgIcon } from '@ui/overlays/dom';
import { journeyBook, journeyResult, railwayClock } from './journeyBook';
import './railway.css';

type Panel = Exclude<Focus, 'village'> | 'timetable';
const panels: Panel[] = ['map', 'station', 'goods', 'signals', 'depot', 'timetable'];
const prefix = 'rail.play.';
const stopName = (stop: Stop) => t(prefix + 'stop.' + stop);
const formatTime = railwayClock;
type Slots = Record<string, string | number>;

export function railway(
  host: HTMLElement,
  initial: Railway,
  save: (next: Railway) => void,
  reduced: boolean,
  audio: AudioPromptService,
  travel: (stop: Destination) => void,
  order?: OpenOrder,
): () => void {
  let rail = railwayState(initial);
  let panel: Panel = 'map';
  let crateCount = capacity,
    passengerCount = capacity;
  let passengerStop: Destination | undefined;
  let notice = '';
  let disposed = false,
    failed = false,
    generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let renderer: typeof import('../../worlds/countryside/land').openLand | undefined;
  let view: ReturnType<NonNullable<typeof renderer>> | undefined;

  const root = h('div', 'local-railway');
  const nav = h('nav', 'rail-nav');
  nav.setAttribute('aria-label', t(prefix + 'controls'));
  const navButtons = new Map<Panel, HTMLButtonElement>();
  const status = h('div', 'rail-status');
  const position = h('p', 'rail-position');
  const clock = h('p', 'rail-clock');
  const load = h('p', 'rail-load');
  position.setAttribute('role', 'status');
  status.append(position, clock, load);
  const work = h('div', 'rail-work');
  const viewport = h('div', 'rail-viewport');
  const world = h('div', 'rail-world');
  const fallback = h('div', 'rail-fallback');
  fallback.setAttribute('role', 'group');
  fallback.setAttribute('aria-label', t(prefix + 'mapLabel'));
  viewport.append(world, fallback);
  const details = h('section', 'rail-details');
  const heading = h('h2');
  heading.tabIndex = -1;
  const book = h('button', 'rail-button', t('journey.book'));
  book.type = 'button';
  book.setAttribute('aria-haspopup', 'dialog');
  book.dataset.railControl = 'journey-book';
  audio.attachHoldToHear(book, 'journey.book');
  details.append(heading, book);
  const content = h('div', 'rail-controls');
  details.append(content);
  const announcement = h('p', 'rail-message');
  announcement.setAttribute('role', 'status');
  details.append(announcement);
  work.append(viewport, details);
  const progress = h('section', 'rail-progress');
  progress.append(h('h2', '', t(prefix + 'deliveries')));
  const progressRow = h('div', 'rail-totals');
  progress.append(progressRow);
  root.append(nav, status, work, progress);
  host.replaceChildren(root);
  book.onclick = journeyBook(root, audio, () => rail,
    (next) => change(next, undefined, next.route ? 'signals' : 'map'),
    () => book.focus({ preventScroll: true }),
  );

  function button(parent: HTMLElement, key: string, action: () => void, slots?: Slots, id = key) {
    const btn = h('button', 'rail-button');
    btn.type = 'button';
    btn.dataset.railControl = id;
    const icon = catalogue[prefix + key]?.iconId;
    if (icon) btn.append(svgIcon(icon, 22));
    btn.append(h('span', '', t(prefix + key, slots)));
    btn.onclick = action;
    audio.attachHoldToHear(btn, prefix + key, slots);
    parent.append(btn);
    return btn;
  }
  function text(parent: HTMLElement, key: string, slots?: Slots, className = 'rail-hint') {
    const p = h('p', className, t(prefix + key, slots));
    parent.append(p);
    return p;
  }
  function group(parent: HTMLElement, className = 'rail-buttons') {
    const row = h('div', className);
    parent.append(row);
    return row;
  }
  function primary(btn: HTMLButtonElement) {
    btn.classList.add('rail-primary');
    return btn;
  }
  function change(next: Railway, message?: string, nextPanel?: Panel) {
    if (next !== rail) {
      rail = next;
      save(rail);
    }
    if (nextPanel) panel = nextPanel;
    notice = message ?? '';
    redraw();
    showWorld();
  }
  function setPanel(next: Panel) {
    panel = next;
    notice = '';
    redraw();
    showWorld();
  }
  function select(stop: Stop) {
    if (rail.to) return;
    if (stop === rail.at) {
      setPanel(stop === 'depot' ? 'depot' : 'station');
      return;
    }
    change(setRoute(rail, stop), t(prefix + 'routeReady', { place: stopName(stop) }), 'map');
  }
  function routeFor(stop: Stop) {
    change(setRoute(rail, stop), t(prefix + 'routeReady', { place: stopName(stop) }), 'signals');
  }
  const land = (): LandView => ({
    at: rail.at, heading: rail.heading,
    to: rail.to,
    focus: rail.to || panel === 'timetable' ? 'map' : panel,
    cargo: rail.cargo?.kind,
    route: rail.route, cargoCount: rail.cargo?.count, passengerCount: rail.tickets?.count,
    delivered: rail.delivered,
    colour: rail.colour,
    green: rail.green,
  });
  function finish() {
    if (disposed || !rail.to) return;
    const next = arrive(rail);
    const location = next.at;
    const arrivedWithFreight = next.cargo && cargoDestinations[next.cargo.kind] === location;
    change(
      next,
      t(prefix + 'arrived', { place: stopName(location) }),
      arrivedWithFreight ? 'goods' : 'station',
    );
  }
  function stopTimer() {
    clearTimeout(timer);
    timer = undefined;
  }
  function fallbackJourney() {
    if (failed && rail.to && timer === undefined) {
      timer = setTimeout(
        () => {
          timer = undefined;
          finish();
        },
        reduced ? 0 : 1300,
      );
    }
  }
  function rendererFailed() {
    generation++;
    view?.destroy();
    view = undefined;
    failed = true;
    world.hidden = true;
    fallback.hidden = false;
    drawFallback();
    fallbackJourney();
  }
  function openWorld() {
    if (!renderer || disposed || failed) return;
    const token = ++generation;
    try {
      view = renderer(world, land(), reduced, select, () => {
        if (token === generation) finish();
      });
      fallback.hidden = true;
      world.hidden = false;
    } catch {
      rendererFailed();
    }
  }
  function showWorld() {
    drawFallback();
    try {
      view?.show(land());
    } catch {
      rendererFailed();
    }
    if (!view) fallbackJourney();
  }
  function skipJourney() {
    if (!rail.to) return;
    stopTimer();
    if (view) {
      // Invalidate the running animation before committing its saved arrival.
      generation++;
      view.destroy();
      view = undefined;
    }
    finish();
    openWorld();
  }

  for (const section of panels) {
    const btn = button(nav, section, () => setPanel(section));
    navButtons.set(section, btn);
  }
  const fallbackStops = new Map<Stop, HTMLButtonElement>();
  for (const stop of stops) {
    const btn = button(fallback, 'stop.' + stop, () => select(stop), undefined, 'fallback-' + stop);
    btn.classList.add('rail-fallback-stop');
    fallbackStops.set(stop, btn);
  }
  function drawFallback() {
    for (const [stop, btn] of fallbackStops) {
      btn.classList.toggle('rail-here', stop === rail.at);
      btn.classList.toggle('rail-target', stop === (rail.to ?? rail.route));
      btn.setAttribute('aria-current', stop === rail.at ? 'location' : 'false');
      btn.disabled = !!rail.to;
    }
  }
  function routePanel() {
    text(
      content,
      rail.route ? 'routeReady' : 'chooseRoute',
      rail.route ? { place: stopName(rail.route) } : undefined,
    );
    const routeCards = group(content, 'rail-route-choices');
    for (const stop of stops) {
      const btn = button(routeCards, 'stop.' + stop, () => select(stop));
      btn.disabled = rail.at === stop;
      btn.setAttribute('aria-pressed', String(rail.route === stop));
      btn.classList.add('rail-route-card');
      btn.append(
        h(
          'small',
          '',
          t(prefix + (rail.at === stop ? 'current' : 'travelTime'), { minutes: routeMinutes(rail.at, stop) }),
        ),
      );
      const via = routeVia(rail.at, stop);
      if (via.length) btn.append(h('small', '', t(prefix + 'via', { stops: via.map(stopName).join(', ') })));
    }
    if (rail.route) signalActions();
    else if (goodsAt(rail.at).length && !rail.cargo)
      primary(button(content, 'goods', () => setPanel('goods')));
    else if (rail.cargo) primary(button(content, 'freightRoute', () => setPanel('goods')));
    else primary(button(content, 'station', () => setPanel('station')));
  }
  function signalActions() {
    if (!rail.route) {
      text(content, 'emptyRoute');
      primary(button(content, 'map', () => setPanel('map')));
      return;
    }
    const route = rail.route;
    const sign = h('div', 'rail-signal');
    sign.classList.toggle('is-clear', rail.green);
    sign.append(
      h('span', 'rail-lamp'),
      svgIcon(rail.green ? 'check' : 'pause', 22),
      h('strong', '', t(prefix + (rail.green ? 'green' : 'red'))),
    );
    sign.append(h('span', 'rail-train-target', stopName(route)));
    content.append(sign);
    if (rail.service !== undefined) {
      const scheduled = rail.services[rail.service];
      if (scheduled) {
        const departure = Math.max(rail.clock, scheduled.time);
        text(content, 'serviceEstimate', {
          departure: formatTime(departure),
          arrival: formatTime(departure + routeMinutes(rail.at, route)),
        });
      }
    }
    if (rail.green) {
      primary(button(content, 'depart', () => change(depart(rail)), { place: stopName(route) }));
      button(content, 'signalStop', () => change(setSignal(rail, false)));
    } else primary(button(content, 'signalClear', () => change(setSignal(rail, true))));
  }
  function quantity(
    parent: HTMLElement,
    key: 'crates' | 'passengers',
    count: number,
    pick?: (n: number) => void,
  ) {
    const meter = h('div', 'rail-quantity');
    meter.setAttribute('role', 'group');
    meter.setAttribute('aria-label', t(prefix + key));
    const label = h('strong', '', t(prefix + 'crateCount', { count, capacity }));
    const slots = h('div', 'rail-slots');
    slots.setAttribute('aria-hidden', 'true');
    for (let n = 1; n <= capacity; n++) {
      const slot = h('span', 'rail-slot' + (n <= count ? ' is-filled' : ''));
      if (n <= count) slot.append(svgIcon(key === 'crates' ? 'box' : 'walk', 27));
      slots.append(slot);
    }
    meter.append(label, slots);
    if (pick) {
      const row = group(meter, 'rail-count-choices');
      for (let n = 1; n <= capacity; n++) {
        const btn = button(
          row,
          'amount',
          () => {
            pick(n);
            redraw();
          },
          { count: n },
          key + '-' + n,
        );
        btn.setAttribute('aria-pressed', String(count === n));
      }
    }
    parent.append(meter);
  }
  function stationPanel() {
    const tickets = rail.tickets;
    text(content, 'stationIntro');
    if (rail.at !== 'depot') {
      const at = rail.at;
      button(content, 'visit', () => travel(at), { place: stopName(at) });
      text(content, 'stationTravel');
    }
    if (tickets) {
      quantity(content, 'passengers', tickets.count);
      if (tickets.to === rail.at) {
        primary(
          button(content, 'alight', () =>
            change(alightPassengers(rail), t(prefix + 'alighted', { place: stopName(rail.at) })),
          ),
        );
      } else {
        text(content, 'passengerHint', { place: stopName(tickets.to) });
        primary(button(content, 'passengerRoute', () => routeFor(tickets.to)));
      }
      return;
    }
    const available = ticketsAt(rail.at);
    if (!available.length) {
      text(content, 'noPassengers');
      return;
    }
    if (!passengerStop || !available.includes(passengerStop)) passengerStop = available[0];
    const choices = group(content);
    for (const stop of available) {
      const btn = button(
        choices,
        'passengerDestination',
        () => {
          passengerStop = stop;
          redraw();
        },
        { place: stopName(stop) },
        'passengers-' + stop,
      );
      btn.setAttribute('aria-pressed', String(stop === passengerStop));
    }
    quantity(content, 'passengers', passengerCount, (n) => {
      passengerCount = n;
    });
    primary(
      button(content, 'board', () => {
        if (passengerStop) change(boardPassengers(rail, passengerStop, passengerCount), undefined, 'signals');
      }),
    );
  }
  function goodsPanel() {
    const cargo = rail.cargo;
    text(content, 'freightIntro');
    if (cargo) {
      const target = cargoDestinations[cargo.kind];
      text(
        content,
        'freightFor',
        { goods: t(prefix + 'cargo.' + cargo.kind), place: stopName(target) },
        'rail-goods-label',
      );
      quantity(content, 'crates', cargo.count);
      if (rail.at === target) {
        primary(
          button(content, 'unload', () =>
            change(
              unloadGoods(rail),
              t(prefix + 'unloaded', { place: stopName(rail.at), count: cargo.count }),
            ),
          ),
        );
      } else {
        primary(button(content, 'freightRoute', () => routeFor(target)));
        if (goodsAt(rail.at).includes(cargo.kind))
          button(content, 'returnCargo', () => change(unloadGoods(rail)));
      }
      return;
    }
    const kind = goodsAt(rail.at)[0];
    if (kind) {
      const target = cargoDestinations[kind];
      text(
        content,
        'freightFor',
        { goods: t(prefix + 'cargo.' + kind), place: stopName(target) },
        'rail-goods-label',
      );
      if (order) {
        button(content, 'packOrder', () => order(kind,
          (units, loads) => ({ railway: packFreight(rail, kind, units, loads) }),
          (result) => {
            // Finishing the maths job already saved the train and its learning record together.
            if (!result.railway || disposed) return;
            rail = result.railway;
            notice = rail.cargo ? t(prefix + 'loaded', { place: stopName(target) }) : t('freight.zero');
            redraw();
          },
        ));
      }
      quantity(content, 'crates', crateCount, (n) => {
        crateCount = n;
      });
      primary(
        button(content, 'load', () =>
          change(loadGoods(rail, kind, crateCount), t(prefix + 'loaded', { place: stopName(target) })),
        ),
      );
    } else {
      text(content, 'emptyYard');
      text(content, 'freightHint');
      const row = group(content);
      for (const stop of stops.filter((s) => goodsAt(s).length)) {
        button(row, 'stop.' + stop, () => routeFor(stop));
      }
    }
  }
  function depotPanel() {
    text(content, 'engineIntro');
    if (rail.at !== 'depot') {
      primary(button(content, 'reach', () => routeFor('depot'), { place: stopName('depot') }));
      return;
    }
    const care = group(content);
    for (const task of maintenance) {
      const done = rail.care.includes(task);
      const btn = button(care, 'care.' + task, () => change(tendEngine(rail, task)));
      btn.disabled = done;
      if (done) btn.append(svgIcon('check', 18));
    }
    if (rail.care.length === maintenance.length) text(content, 'cared', undefined, 'rail-good');
    text(content, 'colour', undefined, 'rail-goods-label');
    const paints = group(content, 'rail-paints');
    for (let colour = 0; colour < 4; colour++) {
      const btn = button(paints, 'paint.' + colour, () => change(paintEngine(rail, colour)));
      const sample = h('span', 'rail-paint');
      sample.dataset.colour = String(colour);
      btn.prepend(sample);
      btn.setAttribute('aria-pressed', String(colour === rail.colour));
    }
    button(content, 'goods', () => setPanel('goods'));
  }
  function timetablePanel() {
    text(content, 'timetableIntro');
    for (const [index, service] of rail.services.entries()) {
      const row = h('div', 'rail-service');
      row.append(h('strong', '', t(prefix + 'service', { n: index + 1 })));
      const fields = group(row, 'rail-service-fields');
      const time = h('select');
      time.dataset.railControl = 'time-' + index;
      time.setAttribute('aria-label', t(prefix + 'serviceTime', { n: index + 1 }));
      for (const minutes of serviceTimes) time.append(new Option(formatTime(minutes), String(minutes)));
      time.value = String(service.time);
      time.disabled = service.done;
      time.onchange = () => change(editService(rail, index, Number(time.value), service.to));
      const stop = h('select');
      stop.dataset.railControl = 'stop-' + index;
      stop.setAttribute('aria-label', t(prefix + 'serviceStop', { n: index + 1 }));
      for (const destination of stops) stop.append(new Option(stopName(destination), destination));
      stop.value = service.to;
      stop.disabled = service.done;
      stop.onchange = () => change(editService(rail, index, service.time, stop.value as Stop));
      fields.append(time, stop);
      if (service.done) row.append(h('span', 'rail-good', t(prefix + 'serviceRun')));
      else if (service.to === rail.at) text(row, 'sameStop');
      else if (rail.service === index) {
        row.append(h('strong', 'rail-good', t(prefix + 'serviceReady')));
        button(row, 'signals', () => setPanel('signals'), undefined, 'signals-' + index);
      } else
        button(
          row,
          'prepare',
          () => change(selectService(rail, index), undefined, 'signals'),
          undefined,
          'prepare-' + index,
        );
      content.append(row);
    }
    if (rail.services.every((service) => service.done)) text(content, 'timetableComplete');
    button(content, 'newDay', () => change(newTimetable(rail)));
  }
  function redraw() {
    const active = document.activeElement as HTMLElement | null;
    const focused = content.contains(active) ? active?.dataset.railControl : undefined;
    for (const [key, btn] of navButtons) {
      btn.setAttribute('aria-pressed', String(panel === key));
      // Tabs remain navigable in transit; each displays the approaching train.
    }
    viewport.classList.toggle('rail-wide-map', !rail.to && (panel === 'map' || panel === 'timetable'));
    position.textContent = t(prefix + (rail.to ? 'enRoute' : 'at'), { place: stopName(rail.to ?? rail.at) });
    const itinerary = rail.itinerary;
    clock.textContent = [
      t(prefix + 'day', { day: rail.day, time: formatTime(rail.clock) }),
      itinerary && (journeyResult(rail) || t('journey.progress', { done: itinerary.next, total: itinerary.stops.length })),
    ].filter(Boolean).join(' · ');
    book.hidden = !!rail.to;
    load.textContent = [
      rail.cargo
        ? t(prefix + 'carrying', { count: rail.cargo.count, goods: t(prefix + 'cargo.' + rail.cargo.kind) })
        : t(prefix + 'emptyWagon'),
      rail.tickets
        ? t(prefix + 'passengerCount', { count: rail.tickets.count, place: stopName(rail.tickets.to) })
        : '',
    ]
      .filter(Boolean)
      .join(' · ');
    heading.textContent = t(prefix + panel);
    announcement.textContent = notice;
    content.replaceChildren();
    if (rail.to) {
      text(content, 'journey', { place: stopName(rail.to) });
      primary(button(content, 'finishJourney', skipJourney));
    } else if (panel === 'map') routePanel();
    else if (panel === 'station') stationPanel();
    else if (panel === 'goods') goodsPanel();
    else if (panel === 'signals') {
      text(content, 'signalIntro');
      signalActions();
      if (rail.route) button(content, 'routeChange', () => setPanel('map'));
    } else if (panel === 'depot') depotPanel();
    else timetablePanel();
    if (focused) {
      const same = Array.from(content.querySelectorAll<HTMLElement>('[data-rail-control]')).find(
        (el) => el.dataset.railControl === focused && !el.matches(':disabled'),
      );
      (
        same ??
        content.querySelector<HTMLElement>('.rail-primary:not(:disabled)') ??
        content.querySelector<HTMLElement>('button:not(:disabled),select:not(:disabled)') ??
        heading
      ).focus({ preventScroll: true });
    }
    progressRow.replaceChildren();
    function total(key: string, count: number, iconId: string) {
      const item = h('div', 'rail-total');
      item.append(svgIcon(iconId, 25), h('strong', '', String(count)), h('span', '', t(prefix + key)));
      progressRow.append(item);
    }
    for (const cargo of goods)
      total(
        'delivered.' + cargo,
        rail.delivered[cargo],
        catalogue[prefix + 'cargo.' + cargo]?.iconId ?? 'box',
      );
    total('rides', rail.passengers, 'walk');
    total('trips', rail.trips, 'compass');
  }
  redraw();
  drawFallback();
  void import('../../worlds/countryside/land')
    .then(({ openLand }) => {
      if (disposed) return;
      renderer = openLand;
      openWorld();
    })
    .catch(() => {
      if (!disposed) rendererFailed();
    });
  return () => {
    disposed = true;
    generation++;
    stopTimer();
    view?.destroy();
    root.remove();
  };
}
