import { describe, expect, it } from 'vitest';
import {
  alightPassengers,
  arrive,
  boardPassengers,
  depart,
  freshRailway,
  journeyLegs,
  journeyNext,
  leaveItinerary,
  loadGoods,
  newTimetable,
  prepareJourneyLeg,
  railwayState,
  setRoute,
  setSignal,
  startItinerary,
  unloadGoods,
  type Railway,
} from '@core/session/railway';

const run = (rail: Railway) => arrive(depart(setSignal(rail, true)));

describe('player railway journeys', () => {
  it('plans, drives and visits each chosen stop using the line’s real journey times', () => {
    const places = ['village', 'farm', 'factory'] as const;
    expect(journeyLegs('depot', places).map((leg) => leg.minutes)).toEqual([20, 15, 60]);
    let rail = startItinerary(freshRailway(), [...places], 120);
    expect(rail).toMatchObject({ route: 'village', itinerary: { next: 0, startClock: 480, elapsed: 0 } });
    // The depot supplies parts for the factory, the last chosen stop.
    rail = loadGoods(rail, 'parts', 4);
    expect(rail.route).toBe('village');
    rail = run(rail);
    expect(rail).toMatchObject({ at: 'village', clock: 500, itinerary: { next: 1, elapsed: 20 } });
    expect(rail.route).toBeUndefined();
    rail = railwayState(structuredClone(rail));
    rail = boardPassengers(rail, 'farm', 2);
    expect(journeyNext(rail)).toBe('farm');
    rail = alightPassengers(run(rail));
    expect(rail).toMatchObject({
      at: 'farm',
      clock: 515,
      passengers: 2,
      itinerary: { next: 2, elapsed: 35 },
    });
    rail = depart(setSignal(prepareJourneyLeg(rail), true));
    rail = railwayState(structuredClone(rail));
    expect(rail).toMatchObject({ to: 'factory', itinerary: { next: 2, elapsed: 35 } });
    rail = unloadGoods(arrive(rail));
    expect(rail).toMatchObject({
      at: 'factory',
      clock: 575,
      delivered: { parts: 4 },
      itinerary: { next: 3, elapsed: 95, goal: 120 },
    });
    expect(journeyNext(rail)).toBeUndefined();
    expect(arrive(rail)).toBe(rail);
    expect(startItinerary(rail, ['village', 'depot'], 60)).toMatchObject({
      itinerary: { next: 0, elapsed: 0, goal: 60 },
    });
  });

  it('counts the time for detours and never locks free travel or repeats a completed reward', () => {
    let rail = startItinerary(freshRailway(), ['factory', 'village'], 60);
    rail = run(setRoute(rail, 'farm'));
    expect(rail.itinerary).toMatchObject({ next: 0, elapsed: 35 });
    rail = run(prepareJourneyLeg(rail));
    expect(rail.itinerary).toMatchObject({ next: 1, elapsed: 95 });
    rail = run(prepareJourneyLeg(rail));
    expect(rail.itinerary).toMatchObject({ next: 2, elapsed: 140 });
    rail = run(setRoute(rail, 'farm'));
    expect(rail.itinerary).toMatchObject({ next: 2, elapsed: 140 });
    expect(leaveItinerary(rail).itinerary).toBeUndefined();
  });

  it('keeps arrival and elapsed time correct across midnight and an explicitly chosen new day', () => {
    let rail = startItinerary({ ...freshRailway(), clock: 1430 }, ['factory', 'depot'], 60);
    rail = run(rail);
    expect(rail).toMatchObject({ day: 2, clock: 15, itinerary: { elapsed: 25, next: 1 } });
    rail = railwayState(structuredClone(rail));
    expect(rail.clock).toBe(15);
    rail = newTimetable(rail);
    expect(rail).toMatchObject({ day: 3, clock: 480, itinerary: { elapsed: 1930 } });
    rail = run(prepareJourneyLeg(rail));
    expect(rail).toMatchObject({ day: 3, clock: 505, itinerary: { elapsed: 1955, next: 2 } });
  });

  it('recovers old saves and drops only invalid itinerary data', () => {
    const rail = { ...freshRailway(), delivered: { seeds: 5, parts: 1, produce: 2 } };
    expect(railwayState(rail).itinerary).toBeUndefined();
    expect(startItinerary(rail, ['depot'])).toBe(rail);
    expect(startItinerary(rail, ['farm', 'farm'])).toBe(rail);
    expect(startItinerary(rail, ['farm'], 13)).toBe(rail);
    const broken = startItinerary(rail, ['village', 'farm']);
    broken.itinerary!.next = 9;
    expect(railwayState(broken)).toMatchObject({ delivered: rail.delivered, route: 'village' });
    expect(railwayState(broken).itinerary).toBeUndefined();
  });
});
