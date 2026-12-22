import { openSignalBox } from './signalBox';
import { frame, pin, type PlayControls } from './scenePlay';
import { journeyBook, journeyResult, railwayClock } from './journeyBook';
import {
  alightPassengers,
  arrive,
  issueTickets,
  packFreight,
  linkKey,
  wireLine,
  crateLoads,
  cargoDestinations,
  depart,
  goodsAt,
  setRoute,
  setSignal,
  ticketsAt,
  unloadGoods,
  journeyNext,
  prepareJourneyLeg,
  routeMinutes,
  type Railway,
  type Stop,
} from '@core/session/railway';
import type { PlatformTarget } from '../../worlds/countryside/platform';
import { h } from '@ui/overlays/dom';
import { t } from '@content/strings';

export function trainPlay(
  el: HTMLElement,
  opts: PlayControls,
  initial: Railway,
  save: (next: Railway) => void,
) {
  const ui = frame(el, opts, true);
  let rail = initial,
    disposed = false;
  let renderer: ReturnType<typeof import('../../worlds/countryside/platform').openPlatform> | undefined;
  const name = (id: Stop) => t('rail.play.stop.' + id);
  const clock = h('div', 'rail-journey-clock');
  clock.setAttribute('role', 'status');
  ui.header.insertBefore(clock, ui.menu);
  const depotJobs=opts.projects&&ui.button(ui.foot,'station.depot',()=>opts.projects!());
  const route = ui.button(ui.foot, 'journey.book', () => plan());
  route.setAttribute('aria-haspopup', 'dialog');
  const plan = journeyBook(el, opts.audio, () => rail, change, () => route.focus({ preventScroll: true }));
  function visitStop() {
    if (rail.at === 'village') opts.village();
    else if (rail.at === 'farm') opts.farm();
    else if (rail.at === 'factory') opts.factory();
    else opts.tools();
  }
  let visit: HTMLButtonElement | undefined;
  const end = ui.button(ui.foot, 'rail.play.finishJourney', () => change(arrive(rail)));
  const controls = ui.content;
  let active: PlatformTarget | undefined;
  let action: HTMLButtonElement | undefined;
  const anchors = new Map<PlatformTarget, [number, number]>();
  function showPoint(id: PlatformTarget, x: number, y: number) {
    anchors.set(id, [x, y]);
    if (id === active && action) {
      action.style.visibility = '';
      pin(el, action, x, y);
    }
  }
  function tip(id: PlatformTarget, key: string, story: string, place: Stop = rail.at) {
    const slots = { place: name(place) };
    active = id;
    action = ui.button(el, key, () => tap(id), slots);
    action.className = 'potter-action';
    action.dataset.target = id;
    // On a cold return the scene may still be positioning the train. Don't
    // offer a temporary centre-screen target that can jump out from under a tap.
    const point = anchors.get(id);
    if (point) pin(el, action, ...point);
    else action.style.visibility = 'hidden';
    ui.notice(story, slots);
  }
  function draw() {
    const focused = action === document.activeElement;
    action?.remove();
    action = undefined;
    active = undefined;
    el.querySelector('.signal-job')?.remove();
    controls.replaceChildren();
    visit?.remove();
    const clockText = t('journey.clock', { day: rail.day, time: railwayClock(rail.clock) });
    const itinerary = rail.itinerary;
    const progress = itinerary && (journeyResult(rail)
      || t('journey.progress', { done: itinerary.next, total: itinerary.stops.length }));
    if (clock.dataset.time !== clockText || clock.dataset.progress !== (progress ?? '')) {
      clock.dataset.time = clockText;
      clock.dataset.progress = progress ?? '';
      clock.replaceChildren(h('strong', '', clockText));
      if (progress) clock.append(h('span', '', progress));
    }
    visit =
      rail.at === 'depot' || rail.to
        ? undefined
        : ui.button(ui.foot, 'rail.play.visit', visitStop, { place: name(rail.at) });
    if(depotJobs)depotJobs.hidden=!!rail.to||rail.at!=='depot';
    route.hidden = !!rail.to;
    end.hidden = !rail.to;
    if (rail.to) {
      const minutes = routeMinutes(rail.at, rail.to);
      ui.notice('journey.moving', {
        place: name(rail.to),
        minutes: String(minutes),
        time: railwayClock(rail.clock + minutes),
      });
      return;
    }
    const cargo = rail.cargo,
      tickets = rail.tickets;
    const freight = goodsAt(rail.at)[0],
      people = ticketsAt(rail.at)[0];
    const unload = cargo && cargoDestinations[cargo.kind] === rail.at;
    const alight = tickets && tickets.to === rail.at;
    const next = journeyNext(rail);
    if (unload) tip('wagon', 'play.unload', 'play.unloadHint');
    else if (alight) tip('coach', 'play.off', 'play.offHint');
    else if (rail.route) {
      if (rail.green) tip('train', 'play.depart', 'play.driveHint', rail.route);
      else tip('signal', 'play.signal', 'play.signalHint', rail.route);
    } else if (next) {
      tip('train', 'journey.next', 'journey.nextHint', next);
    } else if (cargo || tickets) {
      const stop = cargo ? cargoDestinations[cargo.kind] : tickets!.to;
      tip('signal', 'play.signal', 'play.signalHint', stop);
    } else if (freight) tip('goods', 'play.crates', 'play.goods.' + freight);
    else if (people) tip('people', 'play.board', 'play.friends', people);
    else tip('train', 'journey.book', journeyResult(rail) ? 'journey.completeHint' : 'play.platform');
    if (rail.route && !unload && !alight) {
      const connected = rail.wired?.includes(linkKey(rail.at, rail.route));
      const install = () => {
        const dest = rail.route!;
        openSignalBox(el, rail.at, dest, opts.audio, () => change(wireLine(rail)));
      };
      if (!connected && !rail.green) {
        const wire = ui.button(el, 'work.wire', install);
        wire.className = 'signal-job';
      }
      if (cargo?.units)
        ui.notice('work.manifest', {
          items: String(cargo.units),
          loads: (cargo.loads ?? crateLoads(cargo.units, cargo.count)).join(' + '),
          place: name(cargoDestinations[cargo.kind]),
        });
      else if (tickets)
        ui.notice('work.list', {
          used: String(tickets.count),
          spare: String(rail.spareTickets ?? 0),
          place: name(tickets.to),
        });
    } else if (!cargo && !tickets && people && rail.spareTickets)
      ui.notice('work.spares', { n: String(rail.spareTickets) });
    if (focused) (action as HTMLButtonElement | undefined)?.focus({ preventScroll: true });
    if (freight && !cargo) ui.button(controls, 'play.crates', () => tap('goods'));
    if (people && !tickets) ui.button(controls, 'play.board', () => tap('people'));
    if (unload) ui.button(controls, 'play.unload', () => tap('wagon'));
    if (alight) ui.button(controls, 'play.off', () => tap('coach'));
    if (rail.route)
      ui.button(
        controls,
        rail.green ? 'play.depart' : 'play.signal',
        () => tap(rail.green ? 'train' : 'signal'),
        { place: name(rail.route) },
      );
    if (!rail.route && next)
      ui.button(controls, 'journey.next', () => tap('train'), { place: name(next) });
    ui.button(controls, 'journey.book', plan);
    ui.button(controls, rail.at === 'depot' ? 'railway.harbour.name' : 'railway.cliff.name', () =>
      opts.choose(rail.at === 'depot' ? 'harbour' : 'cliff'),
    );
  }
  function change(next: Railway) {
    if (disposed || rail === next) return;
    rail = next;
    save(rail);
    draw();
    renderer?.show(rail);
  }
  function applyOrder(effect: { railway?: Railway }) {
    if (disposed || !effect.railway) return;
    rail = effect.railway;
    draw();
    renderer?.show(rail);
  }
  function tap(id: PlatformTarget) {
    if (disposed || rail.to) return;
    const freight = goodsAt(rail.at)[0],
      people = ticketsAt(rail.at);
    if (id === 'people' || id === 'coach') {
      if (rail.tickets) {
        if (rail.tickets.to === rail.at) change(alightPassengers(rail));
        else change(setRoute(rail, rail.tickets.to));
      } else if (people.length) {
        const destination = people.find((s) => s === (rail.route ?? journeyNext(rail))) ?? people[0]!;
        if (rail.spareTickets) change(issueTickets(rail, destination, rail.spareTickets));
        else
          opts.order(
            'tickets',
            (quantity) => ({ railway: issueTickets(rail, destination, quantity) }),
            applyOrder,
          );
      }
    } else if (id === 'goods' || id === 'wagon') {
      if (rail.cargo) {
        const destination = cargoDestinations[rail.cargo.kind];
        if (destination === rail.at) change(unloadGoods(rail));
        else change(setRoute(rail, destination));
      } else if (freight) {
        opts.order(freight, (quantity, loads) => ({ railway: packFreight(rail, freight, quantity, loads) }), applyOrder);
      }
    } else if (id === 'signal') {
      const next = rail.route ?? journeyNext(rail) ?? (rail.cargo ? cargoDestinations[rail.cargo.kind] : rail.tickets?.to);
      if (!next) plan();
      else change(setSignal(setRoute(rail, next), !rail.green));
    } else if (id === 'train') {
      if (!rail.route && journeyNext(rail)) change(prepareJourneyLeg(rail));
      else if (!rail.route) plan();
      else if (!rail.green) ui.notice('play.signalHint', { place: name(rail.route) });
      else change(depart(rail));
    } else if (id === 'station') {
      if (rail.at === 'depot') plan();
      else visitStop();
    }
  }
  draw();
  void import('../../worlds/countryside/platform')
    .then(({ openPlatform }) => {
      if (disposed) return;
      renderer = openPlatform(ui.land, rail, opts.reduced, tap, () => change(arrive(rail)), showPoint);
    })
    .catch(() => {
      if (!disposed) opts.tools();
    });
  return () => {
    disposed = true;
    renderer?.destroy();
  };
}
