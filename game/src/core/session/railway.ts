import { validManifest } from './freight';
export const stops = ['farm', 'village', 'depot', 'factory'] as const;
export type Stop = (typeof stops)[number];
export type Destination = Exclude<Stop, 'depot'>;
export const goods = ['seeds', 'parts', 'produce'] as const;
export type Cargo = (typeof goods)[number];
export type Focus = 'map' | 'station' | 'goods' | 'signals' | 'depot' | 'village';
export interface LandView {
  heading?: 1 | -1;
  at: Stop;
  to?: Stop;
  focus: Focus;
  cargo?: Cargo;
  route?: Stop;
  cargoCount?: number;
  passengerCount?: number;
  delivered: Record<Cargo, number>;
  colour: number;
  green: boolean;
}
export interface Freight {
  loads?: number[];
  units?: number;
  kind: Cargo;
  count: number;
}
export interface Tickets {
  to: Destination;
  count: number;
}
export interface Service {
  time: number;
  to: Stop;
  done: boolean;
}
export interface Itinerary {
  origin: Stop;
  stops: Stop[];
  next: number;
  startClock: number;
  elapsed: number;
  goal?: number;
}
export const maintenance = ['water', 'oil', 'clean'] as const;
export type Maintenance = (typeof maintenance)[number];
export interface Railway {
  /** The way the engine faces at the departure platform, even while travelling. */
  heading?: 1 | -1;
  spareTickets?: number;
  wired?: string[];
  itinerary?: Itinerary;
  at: Stop;
  to?: Stop;
  route?: Stop;
  green: boolean;
  cargo?: Freight;
  tickets?: Tickets;
  delivered: Record<Cargo, number>;
  passengers: number;
  trips: number;
  colour: number;
  day: number;
  clock: number;
  services: Service[];
  service?: number;
  care: Maintenance[];
  caredFor: number;
}

export const capacity = 4;
export const serviceTimes = [480, 540, 600, 660, 720, 780, 840, 900, 960, 1020] as const;
export const cargoDestinations: Record<Cargo, Destination> = {
  seeds: 'farm',
  parts: 'factory',
  produce: 'village',
};
export function goodsAt(at: Stop): readonly Cargo[] {
  if (at === 'depot') return ['parts'];
  if (at === 'village') return ['seeds'];
  if (at === 'farm') return ['produce'];
  return [];
}
export function ticketsAt(at: Stop): Destination[] {
  if (at === 'farm' || at === 'factory') return ['village'];
  if (at === 'village') return ['farm', 'factory'];
  return [];
}

export function freshRailway(): Railway {
  return {
    at: 'depot',
    heading: 1,
    green: false,
    delivered: { seeds: 0, parts: 0, produce: 0 },
    passengers: 0,
    trips: 0,
    colour: 0,
    day: 1,
    clock: 480,
    services: [
      { time: 480, to: 'factory', done: false },
      { time: 600, to: 'village', done: false },
      { time: 780, to: 'farm', done: false },
    ],
    care: [],
    caredFor: 0,
  };
}
const whole = (n: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
const numberOr = (value: unknown, fallback: number) => (whole(value) ? value : fallback);
const cappedAdd = (a: number, b: number) => Math.min(Number.MAX_SAFE_INTEGER, a + b);
export const maxJourneyStops = 6;
export const journeyGoals = [30, 45, 60, 90, 120, 180, 240, 360] as const;

function validJourney(origin: Stop, places: Stop[]): boolean {
  return (
    stops.includes(origin) &&
    Array.isArray(places) &&
    places.length >= 1 &&
    places.length <= maxJourneyStops &&
    places.every((place, i) => stops.includes(place) && place !== (i ? places[i - 1] : origin))
  );
}
function validGoal(goal: unknown): goal is number {
  return typeof goal === 'number' && journeyGoals.some((time) => time === goal);
}
function recoverItinerary(plan?: Itinerary): Itinerary | undefined {
  if (
    !plan ||
    !validJourney(plan.origin, plan.stops) ||
    !whole(plan.next, 0, plan.stops.length) ||
    !whole(plan.elapsed) ||
    !whole(plan.startClock, 0, 1439)
  )
    return undefined;
  return {
    origin: plan.origin,
    stops: [...plan.stops],
    next: plan.next,
    startClock: plan.startClock,
    elapsed: plan.elapsed,
    ...(validGoal(plan.goal) ? { goal: plan.goal } : {}),
  };
}

/** Recover each independently useful part of a saved railway. A valid underway
 * journey survives a reload with its freight, tickets and scheduled service. */
export function railwayState(value?: Railway): Railway {
  const defaults = freshRailway();
  if (!value || !stops.includes(value.at)) return defaults;
  const { at } = value;
  const to = value.to !== at && stops.includes(value.to!) ? value.to : undefined;
  const route = to ?? (value.route !== at && stops.includes(value.route!) ? value.route : undefined);
  const services =
    Array.isArray(value.services) &&
    value.services.length === 3 &&
    value.services.every(
      (s) => s && serviceTimes.includes(s.time as (typeof serviceTimes)[number]) && stops.includes(s.to),
    )
      ? value.services.map((s) => ({ time: s.time, to: s.to, done: s.done === true }))
      : defaults.services;
  const chosen = whole(value.service, 0, services.length - 1) ? services[value.service] : undefined;
  const service = chosen && chosen.to === route && !chosen.done ? value.service : undefined;
  const cargo =
    value.cargo && goods.includes(value.cargo.kind) && whole(value.cargo.count, 1, capacity)
      ? { ...value.cargo }
      : undefined;
  if (cargo?.loads && !validManifest(cargo.loads, cargo.units ?? 0, cargo.count)) delete cargo.loads;
  const { tickets } = value;
  const validTickets =
    tickets &&
    tickets.to !== ('depot' as Stop) &&
    stops.includes(tickets.to) &&
    whole(tickets.count, 1, capacity);
  const itinerary = recoverItinerary(value.itinerary);
  return {
    at,
    heading: at === 'farm' || (at !== 'factory' && value.heading === -1) ? -1 : 1,
    to,
    route,
    ...(itinerary ? { itinerary } : {}),
    ...(whole(value.spareTickets, 1, 144) ? { spareTickets: value.spareTickets } : {}),
    ...(Array.isArray(value.wired)
      ? {
          wired: [
            ...new Set(
              value.wired.filter((key) =>
                stops.some((a) => stops.some((b) => a !== b && linkKey(a, b) === key)),
              ),
            ),
          ],
        }
      : {}),
    green: !!route && value.green === true,
    cargo,
    tickets: validTickets ? { ...tickets } : undefined,
    delivered: {
      seeds: numberOr(value.delivered?.seeds, 0),
      parts: numberOr(value.delivered?.parts, 0),
      produce: numberOr(value.delivered?.produce, 0),
    },
    passengers: numberOr(value.passengers, 0),
    trips: numberOr(value.trips, 0),
    colour: whole(value.colour, 0, 3) ? value.colour : defaults.colour,
    day: whole(value.day, 1) ? value.day : 1,
    clock: whole(value.clock, 0, 1439) ? value.clock : defaults.clock,
    services,
    service,
    care: Array.isArray(value.care) ? maintenance.filter((task) => value.care.includes(task)) : [],
    caredFor: numberOr(value.caredFor, 0),
  };
}

// Stations sit on the same line. Each pair of neighbouring stations is a
// different distance apart, so an end-to-end journey can pass through two stops.
const lineMinutes = [15, 20, 25];
export function routeMinutes(from: Stop, to: Stop): number {
  const a = stops.indexOf(from),
    b = stops.indexOf(to);
  return lineMinutes.slice(Math.min(a, b), Math.max(a, b)).reduce((sum, minutes) => sum + minutes, 0);
}
export function routeVia(from: Stop, to: Stop): Stop[] {
  const a = stops.indexOf(from),
    b = stops.indexOf(to);
  const between = stops.slice(Math.min(a, b) + 1, Math.max(a, b));
  return a < b ? between : between.reverse();
}

export function journeyLegs(origin: Stop, places: readonly Stop[]) {
  return places.map((to, index) => {
    const from = places[index - 1] ?? origin;
    return { from, to, minutes: routeMinutes(from, to) };
  });
}
export function journeyNext(rail: Railway): Stop | undefined {
  return rail.itinerary?.stops[rail.itinerary.next];
}
export function startItinerary(rail: Railway, places: Stop[], goal?: number): Railway {
  if (rail.to || !validJourney(rail.at, places) || (goal !== undefined && !validGoal(goal))) return rail;
  const itinerary: Itinerary = {
    origin: rail.at,
    stops: [...places],
    next: 0,
    startClock: rail.clock,
    elapsed: 0,
    ...(goal === undefined ? {} : { goal }),
  };
  return { ...setRoute(rail, places[0]!), itinerary, service: undefined };
}
export function prepareJourneyLeg(rail: Railway): Railway {
  const next = journeyNext(rail);
  return next ? setRoute(rail, next) : rail;
}
export function leaveItinerary(rail: Railway): Railway {
  if (rail.to || !rail.itinerary) return rail;
  return { ...rail, itinerary: undefined };
}
function journeyTime(rail: Railway, minutes: number, place?: Stop): Itinerary | undefined {
  const plan = rail.itinerary;
  if (!plan || plan.next === plan.stops.length) return plan;
  return {
    ...plan,
    elapsed: cappedAdd(plan.elapsed, minutes),
    next: plan.next + Number(plan.stops[plan.next] === place),
  };
}

export function linkKey(from: Stop, to: Stop) {
  return [from, to].sort().join('/');
}
export function wireLine(rail: Railway): Railway {
  if (rail.to || !rail.route) return rail;
  return { ...rail, wired: [...new Set([...(rail.wired ?? []), linkKey(rail.at, rail.route)])], green: true };
}
export function issueTickets(rail: Railway, to: Destination, stock: number): Railway {
  if (!whole(stock, 1, 144)) return rail;
  const count = Math.min(stock, capacity);
  const next = boardPassengers(rail, to, count);
  return next === rail ? rail : { ...next, spareTickets: stock - count };
}
export function packFreight(rail: Railway, kind: Cargo, units: number, loads?: number[]): Railway {
  if (loads) {
    if (units === 0 && !loads.length && !rail.to && !rail.cargo && goodsAt(rail.at).includes(kind))
      return rail.route ? rail : setRoute(rail, journeyNext(rail) ?? cargoDestinations[kind]);
    if (!validManifest(loads, units, loads.length)) return rail;
    const loaded = loadGoods(rail, kind, loads.length);
    return loaded === rail ? rail : { ...loaded, cargo: { kind, count: loads.length, units, loads: [...loads] } };
  }
  if (!whole(units, 1, 144)) return rail;
  const count = Math.min(capacity, units);
  const next = loadGoods(rail, kind, count);
  return next === rail ? rail : { ...next, cargo: { kind, count, units } };
}
export function crateLoads(units: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => Math.floor(units / count) + Number(i < units % count));
}
export function setRoute(rail: Railway, route: Stop): Railway {
  if (rail.to || route === rail.at || !stops.includes(route) || rail.route === route) return rail;
  return {
    ...rail,
    route,
    green: rail.wired?.includes(linkKey(rail.at, route)) ?? false,
    service: undefined,
  };
}
export function selectService(rail: Railway, index: number): Railway {
  const service = rail.services[index];
  if (rail.to || !service || service.done || service.to === rail.at) return rail;
  return {
    ...rail,
    service: index,
    route: service.to,
    green: rail.wired?.includes(linkKey(rail.at, service.to)) ?? false,
  };
}
export function editService(rail: Railway, index: number, time: number, to: Stop): Railway {
  if (
    rail.to ||
    !rail.services[index] ||
    !stops.includes(to) ||
    !serviceTimes.includes(time as (typeof serviceTimes)[number])
  )
    return rail;
  const previous = rail.services[index];
  if (previous.done) return rail;
  const services = rail.services.map((s, i) => (i === index ? { time, to, done: false } : s));
  if (rail.service === index)
    return {
      ...rail,
      services,
      route: to === rail.at ? undefined : to,
      service: to === rail.at ? undefined : index,
      green: to !== rail.at && !!rail.wired?.includes(linkKey(rail.at, to)),
    };
  return { ...rail, services };
}
export function setSignal(rail: Railway, green: boolean): Railway {
  if (rail.to || (green && !rail.route)) return rail;
  return { ...rail, green };
}
export function depart(rail: Railway): Railway {
  if (rail.to || !rail.route || !rail.green || rail.at === rail.route) return rail;
  const scheduled = rail.service !== undefined ? rail.services[rail.service] : undefined;
  const clock = Math.max(rail.clock, scheduled?.time ?? 0);
  return {
    ...rail,
    to: rail.route,
    clock,
    itinerary: journeyTime(rail, clock - rail.clock),
    care: [],
  };
}
export function arrive(rail: Railway): Railway {
  if (!rail.to) return rail;
  const services =
    rail.service === undefined
      ? rail.services
      : rail.services.map((s, i) => (i === rail.service ? { ...s, done: true } : s));
  const minutes = routeMinutes(rail.at, rail.to);
  const arrival = rail.clock + minutes;
  const tomorrow = arrival >= 1440;
  // There is always another day of service. Finishing late never blocks a trip.
  return {
    ...rail,
    at: rail.to,
    heading: stops.indexOf(rail.to) > stops.indexOf(rail.at) ? 1 : -1,
    to: undefined,
    route: undefined,
    green: false,
    service: undefined,
    services: tomorrow ? services.map((s) => ({ ...s, done: false })) : services,
    trips: cappedAdd(rail.trips, 1),
    day: tomorrow ? cappedAdd(rail.day, 1) : rail.day,
    clock: arrival % 1440,
    itinerary: journeyTime(rail, minutes, rail.to),
  };
}
export function newTimetable(rail: Railway): Railway {
  if (rail.to) return rail;
  return {
    ...rail,
    day: cappedAdd(rail.day, 1),
    clock: 480,
    itinerary: journeyTime(rail, 1920 - rail.clock),
    service: undefined,
    green: false,
    services: rail.services.map((s) => ({ ...s, done: false })),
  };
}

export function loadGoods(rail: Railway, kind: Cargo, count: number): Railway {
  if (rail.to || rail.cargo || !goodsAt(rail.at).includes(kind) || !whole(count, 1, capacity)) return rail;
  const loaded = { ...rail, cargo: { kind, count } };
  return rail.route ? loaded : setRoute(loaded, journeyNext(rail) ?? cargoDestinations[kind]);
}
export function unloadGoods(rail: Railway): Railway {
  if (rail.to || !rail.cargo) return rail;
  const { kind, count } = rail.cargo;
  if (rail.at === cargoDestinations[kind]) {
    return {
      ...rail,
      cargo: undefined,
      delivered: { ...rail.delivered, [kind]: cappedAdd(rail.delivered[kind], count) },
    };
  }
  if (goodsAt(rail.at).includes(kind)) return { ...rail, cargo: undefined };
  return rail;
}
export function boardPassengers(rail: Railway, to: Destination, count: number): Railway {
  if (rail.to || rail.tickets || !ticketsAt(rail.at).includes(to) || !whole(count, 1, capacity)) return rail;
  const boarded = { ...rail, tickets: { to, count } };
  return rail.route ? boarded : setRoute(boarded, journeyNext(rail) ?? to);
}
export function alightPassengers(rail: Railway): Railway {
  if (rail.to || rail.at !== rail.tickets?.to) return rail;
  return { ...rail, passengers: cappedAdd(rail.passengers, rail.tickets.count), tickets: undefined };
}
export function paintEngine(rail: Railway, colour: number): Railway {
  if (rail.to || rail.at !== 'depot' || !whole(colour, 0, 3)) return rail;
  return { ...rail, colour };
}
export function tendEngine(rail: Railway, task: Maintenance): Railway {
  if (rail.to || rail.at !== 'depot' || !maintenance.includes(task) || rail.care.includes(task)) return rail;
  const care = [...rail.care, task];
  return {
    ...rail,
    care,
    caredFor: care.length === maintenance.length ? cappedAdd(rail.caredFor, 1) : rail.caredFor,
  };
}
