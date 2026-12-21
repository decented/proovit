import { describe, expect, it } from 'vitest';
import {
  issueTickets,
  packFreight,
  crateLoads,
  wireLine,
  arrive,
  depart,
  freshRailway,
  railwayState,
  setRoute,
  setSignal,
  loadGoods,
  unloadGoods,
  boardPassengers,
  alightPassengers,
  tendEngine,
  paintEngine,
  routeMinutes,
  routeVia,
  selectService,
  editService,
  newTimetable,
  type Railway,
} from '@core/session/railway';

function journey(rail: Railway, destination: Railway['at']): Railway {
  return arrive(depart(setSignal(setRoute(rail, destination), true)));
}

describe('countryside railway', () => {
  it('changes routes safely and only moves a train after the signal clears', () => {
    const rail = freshRailway();
    expect(setSignal(rail, true)).toBe(rail);
    expect(setRoute(rail, 'depot')).toBe(rail);
    const ready = setSignal(setRoute(rail, 'factory'), true);
    const changed = setRoute(ready, 'farm');
    expect(changed.green).toBe(false);
    expect(depart(changed)).toBe(changed);
    const underway = depart(ready);
    expect(underway).toMatchObject({ at: 'depot', to: 'factory' });
    expect(setRoute(underway, 'farm')).toBe(underway);
    expect(setSignal(underway, false)).toBe(underway);
    const stopped = arrive(railwayState(structuredClone(underway)));
    expect(stopped).toMatchObject({ at: 'factory', trips: 1, green: false, clock: 505 });
    expect(stopped.to).toBeUndefined();
    expect(arrive(stopped)).toBe(stopped);
    expect(routeVia('factory', 'farm')).toEqual(['depot', 'village']);
    expect(routeMinutes('factory', 'farm')).toEqual(routeMinutes('farm', 'factory'));
  });

  it('carries valid loads through visits and reloads, with delivery only once at the right stop', () => {
    const fresh = freshRailway();
    expect(loadGoods(fresh, 'seeds', 4)).toBe(fresh);
    expect(loadGoods(fresh, 'parts', 5)).toBe(fresh);
    let rail = loadGoods(fresh, 'parts', 4);
    expect(rail.route).toBe('factory');
    expect(unloadGoods(rail).delivered.parts).toBe(0); // returned to its origin
    rail = journey(rail, 'farm');
    expect(unloadGoods(rail)).toBe(rail);
    expect(loadGoods(rail, 'produce', 2)).toBe(rail);
    rail = depart(setSignal(setRoute(rail, 'factory'), true));
    expect(unloadGoods(rail)).toBe(rail);
    const arrived = arrive(railwayState(structuredClone(rail)));
    expect(arrived.delivered.parts).toBe(0);
    const delivered = unloadGoods(arrived);
    expect(delivered.delivered).toEqual({ parts: 4, seeds: 0, produce: 0 });
    expect(unloadGoods(delivered)).toBe(delivered);
    rail = journey(delivered, 'village');
    rail = unloadGoods(journey(loadGoods(rail, 'seeds', 3), 'farm'));
    rail = unloadGoods(journey(loadGoods(rail, 'produce', 2), 'village'));
    expect(rail.delivered).toEqual({ parts: 4, seeds: 3, produce: 2 });
    expect(fresh.delivered).toEqual({ parts: 0, seeds: 0, produce: 0 });
  });

  it('supports passengers and goods on the same route with independently chosen destinations', () => {
    let rail = journey(freshRailway(), 'farm');
    expect(boardPassengers(rail, 'factory', 2)).toBe(rail);
    rail = boardPassengers(rail, 'village', 2);
    rail = loadGoods(rail, 'produce', 4);
    rail = journey(rail, 'village');
    expect(rail.tickets?.count).toBe(2);
    rail = alightPassengers(railwayState(structuredClone(rail)));
    expect(alightPassengers(rail)).toBe(rail);
    expect(rail.passengers).toBe(2);
    rail = unloadGoods(rail);
    expect(rail.delivered.produce).toBe(4);
    rail = boardPassengers(rail, 'factory', 3);
    rail = journey(rail, 'factory');
    expect(alightPassengers(rail).passengers).toBe(5);
  });

  it('runs editable timetabled services at the requested time and carries the plan over a reload', () => {
    let rail = editService(freshRailway(), 0, 600, 'village');
    rail = selectService(rail, 0);
    rail = setSignal(rail, true);
    rail = editService(rail, 0, 660, 'farm');
    expect(rail).toMatchObject({ route: 'farm', green: false, service: 0 });
    rail = depart(setSignal(rail, true));
    expect(rail.clock).toBe(660);
    expect(editService(rail, 0, 720, 'factory')).toBe(rail);
    rail = arrive(railwayState(structuredClone(rail)));
    expect(rail.clock).toBe(695);
    expect(rail.services[0]).toEqual({ time: 660, to: 'farm', done: true });
    expect(selectService(rail, 0)).toBe(rail);
    rail = newTimetable(rail);
    expect(rail).toMatchObject({ day: 2, clock: 480, trips: 1 });
    expect(rail.services[0]).toEqual({ time: 660, to: 'farm', done: false });
  });

  it('serves and paints the engine at the depot without creating a travel gate', () => {
    let rail = paintEngine(freshRailway(), 3);
    rail = tendEngine(tendEngine(tendEngine(rail, 'water'), 'clean'), 'oil');
    expect(rail.caredFor).toBe(1);
    expect(tendEngine(rail, 'water')).toBe(rail);
    rail = journey(rail, 'farm');
    expect(rail.care).toEqual([]);
    expect(rail.caredFor).toBe(1);
    expect(paintEngine(rail, 0)).toBe(rail);
    expect(tendEngine(rail, 'oil')).toBe(rail);
    expect(journey(rail, 'factory')).toMatchObject({ at: 'factory', colour: 3 });
  });

  it('recovers useful delivered totals when other parts of the stored state are malformed', () => {
    const recovered = railwayState({
      ...freshRailway(),
      to: 'depot',
      green: true,
      colour: -1,
      delivered: { seeds: 6, parts: -1, produce: 3.2 },
      services: [],
      care: ['oil', 'oil'],
      cargo: { kind: 'parts', count: 99 },
    });
    expect(recovered).toMatchObject({
      delivered: { seeds: 6, parts: 0, produce: 0 },
      care: ['oil'],
      green: false,
      colour: 0,
    });
    expect(recovered.services).toEqual(freshRailway().services);
    expect(recovered.cargo).toBeUndefined();
    expect(recovered.to).toBeUndefined();
  });
});

it('keeps an automatic signal for the same line in both directions', () => {
  const wired = wireLine(setRoute(freshRailway(), 'factory'));
  const service = selectService(editService(wired, 0, 540, 'factory'), 0);
  expect(service.green).toBe(true);
  const diverted = editService(service, 0, 540, 'farm');
  expect(diverted.green).toBe(false);
  expect(editService(diverted, 0, 600, 'factory').green).toBe(true);
  const restored = railwayState(arrive(depart(wired)));
  expect(setRoute(restored, 'depot').green).toBe(true);
  expect(setRoute(restored, 'farm').green).toBe(false);
});
it('packs the whole order and keeps spare tickets for a later trip', () => {
  for (let n = 1; n <= 144; n++) {
    const load = packFreight(freshRailway(), 'parts', n).cargo!;
    expect(load.count).toBe(Math.min(n, 4));
    expect(crateLoads(load.units!, load.count).reduce((sum, count) => sum + count, 0)).toBe(n);
  }
  const railway = issueTickets({ ...freshRailway(), at: 'factory' }, 'village', 10);
  expect(railwayState(railway).spareTickets).toBe(6);
  expect(railway.tickets?.count).toBe(4);
  expect(issueTickets(railway, 'village', 2)).toBe(railway);
});

describe('terminal turning loops', () => {
  it('keeps the arrival heading until the next trip actually reaches its stop', () => {
    let train = freshRailway();
    const schedule = train.services;
    for (const [stop, sign] of [['factory', 1], ['village', -1], ['farm', -1], ['depot', 1], ['farm', -1], ['factory', 1]] as const) {
      const leaving = depart(setSignal(setRoute(train, stop), true));
      const restored = railwayState(JSON.parse(JSON.stringify(leaving)));
      expect(restored.heading).toBe(train.heading);
      const next = arrive(restored);
      expect(next.heading).toBe(sign);
      expect(next.clock).toBe(train.clock + routeMinutes(train.at, stop));
      expect(next.services).toEqual(schedule);
      expect(next.trips).toBe(train.trips + 1);
      train = railwayState(next);
    }
  });
  it('recovers older saves at both ends without moving goods or passengers', () => {
    for (const at of ['farm', 'factory'] as const) {
      const original = { ...freshRailway(), at, heading: undefined, cargo: { kind: 'parts' as const, count: 2, units: 7, loads: [4, 3] }, tickets: { to: 'village' as const, count: 3 } };
      expect(railwayState(original)).toMatchObject({ at, heading: at === 'farm' ? -1 : 1, cargo: original.cargo, tickets: original.tickets });
    }
  });
});
