import * as T from 'three';
import type { Action, PlaceFrame } from '../valley/contract';
import type { Bench, Plan } from '../valley/bay/glasshouse/types';
import {
  box,
  brass,
  circuit,
  coachRoom,
  colours,
  cream,
  cylinder,
  darkWood,
  group,
  metres,
  miniature,
  navy,
  rails,
  railwayScene,
  red,
  station,
  straight,
  teal,
  traveller,
  wheelchair,
  wood,
} from './platform-art';
import {
  accessibleRun,
  bandRun,
  bandSpec,
  integer,
  placePerson,
  seatKey,
  seatRun,
  seatSpec,
} from './platform-model';

function command(id: string, label: string, run: () => void, object?: T.Group, pin = false): Action {
  return { id, label, run, object, instant: true, pin, pinHeight: 0.6 };
}
const names = ['Mara', 'Sam', 'Luca', 'Tess'];

export function seatsFrame(bench: Bench): PlaceFrame {
  const spec = seatSpec(bench.round, bench.level);
  const plan: Plan = { selected: integer(bench.plan.selected, 0, 4) };
  for (let i = 0; i < 4; i++) plan[seatKey(i)] = integer(bench.plan[seatKey(i)], 0, 4);
  const run = seatRun(plan, spec);
  const scene = railwayScene();
  const actions: Action[] = [],
    tools: Action[] = [];
  rails(scene, straight(-7, 7, -1.0), 3.0);
  box(scene, '#c4b79f', 0, 0.1, 2.7, 11.0, 0.2, 1.73);
  const coach = coachRoom(scene, bench.complete && bench.use === 1 ? 1.65 : 0, -1.0);
  const friends: T.Group[] = [];
  for (let person = 1; person <= 4; person++) {
    const index = run.seats.indexOf(person);
    const parent = index < 0 ? scene : coach.seats[index]!;
    const model = traveller(
      parent,
      person,
      index >= 0,
      person >= 3 ? ['#729a92', '#729a92'][person - 3] : undefined,
    );
    if (index >= 0) {
      model.position.set(0, 0.16, 0);
      model.rotation.y = index >= 2 ? Math.PI : 0;
    } else model.position.set(-2.8 + (person - 1) * 1.64, 0.23, 2.62);
    if (person >= 3) friends.push(model);
    if (!bench.complete) {
      const personAction = command(
        `RA10-person-${person}`,
        plan.selected && plan.selected !== person && index >= 0
          ? `Swap ${names[plan.selected! - 1]} into seat ${index + 1}`
          : `Choose ${names[person - 1]}`,
        () => {
          if (!bench.direct && plan.selected && plan.selected !== person && index >= 0)
            bench.edit(placePerson(plan, plan.selected, index), 'seat swap');
          else bench.edit({ selected: person }, 'passenger');
        },
        model,
        !bench.direct && (plan.selected === person || index < 0),
      );
      const target = bench.direct ? tools : actions;
      target.push({
        ...personAction,
        object: bench.direct ? undefined : model,
        selected: plan.selected === person,
      });
    }
  }
  for (const [i, seat] of coach.seats.entries()) {
    if (!bench.complete) {
      const choose = command(
        `RA10-seat-${i + 1}`,
        `Seat ${i + 1}${run.seats[i] ? ': ' + names[run.seats[i]! - 1] : ': vacant'}`,
        () => bench.edit(placePerson(plan, plan.selected!, i), 'seat list'),
        seat,
      );
      (bench.direct ? tools : actions).push({
        ...choose,
        object: bench.direct ? undefined : seat,
        disabled: !plan.selected,
      });
    }
  }
  if (bench.tested && !run.together && friends.length === 2) {
    // The gap or different bench is left visible in the actual arrangement.
    const a = run.seats.indexOf(3),
      b = run.seats.indexOf(4);
    if (a >= 0 && b >= 0)
      for (const seat of [coach.seats[a]!, coach.seats[b]!]) box(seat, red, 0, 0.43, 0, 0.86, 0.04, 0.06);
  }
  const picnic = group(coach.room, 0, 0.66, 0);
  if (bench.complete && bench.use === 2) {
    box(picnic, darkWood, 0, 0.32, 0, 0.12, 0.64, 0.11);
    box(picnic, wood, 0, 0.64, 0, 1.43, 0.11, 0.72);
    box(picnic, cream, 0, 0.71, 0, 1.22, 0.035, 0.54);
    for (const x of [-0.38, 0.38]) {
      cylinder(picnic, teal, x, 0.81, 0.12, 0.075, 0.16);
      box(picnic, brass, x, 0.76, -0.13, 0.22, 0.07, 0.15);
    }
    cylinder(picnic, '#ba7655', 0, 0.8, 0, 0.18, 0.13);
  } else {
    box(picnic, wood, -1.88, 0.35, -0.52, 0.13, 0.72, 0.65);
    box(picnic, brass, -1.79, 0.42, -0.52, 0.06, 0.13, 0.3);
  }
  if (bench.complete) {
    actions.push(command('RA10-ride', 'Ride beside the friends', () => bench.play(1), coach.room, true));
    actions.push(command('RA10-picnic', 'Fold out the picnic table', () => bench.play(2), picnic, true));
  }
  return {
    scene,
    actions,
    tools,
    focus: [0, -0.05, 11.65, 8.1],
    message: bench.complete
      ? 'Everyone is seated. Ride with the friends or unfold the picnic table.'
      : `Luca and Tess want ${spec.opposite ? 'seats facing one another' : 'adjacent places on the same bench'}. Mara and Sam can swap. Benches are 1–2 and 3–4.`,
    animate(seconds) {
      if (bench.complete && bench.use === 1) {
        coach.room.position.x = T.MathUtils.lerp(0, 1.65, Math.min(1, seconds / 2.6));
        coach.wheels.forEach((wheel) => {
          wheel.rotation.z = -coach.room.position.x / 0.32;
        });
      }
    },
  };
}

const guests = ['wheel', 'companion', 'other', 'extra'] as const;
const guestLabels = ['Wheelchair user', 'Companion', 'Ellis', 'Lee'];
export function boardingFrame(bench: Bench): PlaceFrame {
  const plan: Plan = { folded: integer(bench.plan.folded, 0, 2), plate: integer(bench.plan.plate, 0, 1) };
  for (const key of guests) plan[key] = integer(bench.plan[key], 0, 1);
  const run = accessibleRun(plan, bench.round, bench.level);
  const scene = railwayScene();
  const actions: Action[] = [],
    tools: Action[] = [];
  rails(scene, straight(-7, 7, -1.0), 3.0);
  box(scene, '#c4b79f', 0, 0.31, 2.5, 10.4, 0.6, 1.8);
  const coach = coachRoom(scene, bench.complete && bench.use === 1 ? 1.62 : 0, -1.0, 1, plan.folded);
  const bayZ = plan.folded === 2 ? 0.82 : -0.82;
  const plate = group(coach.room, 0.0, 0.66, 1.56);
  if (plan.plate && !(bench.complete && bench.use === 1)) {
    box(plate, '#94a8a3', 0, 0, 0.54, 0.93, 0.1, 1.25);
    for (let j = 0; j < 10; j++) box(plate, cream, 0, 0.06, 0.01 + j * 0.11, 0.83, 0.025, 0.045);
  } else box(plate, '#778f8a', 0, 0.08, -0.16, 0.92, 0.13, 0.13);
  if (plan.folded) {
    for (const side of [-1, 1])
      box(coach.room, bench.use === 2 ? brass : teal, side * 0.97, 0.7, bayZ, 0.08, 0.09, 0.71);
    if (bench.complete && bench.use === 2) {
      box(coach.room, brass, 0, 1.03, bayZ + (plan.folded === 2 ? 0.31 : -0.31), 1.88, 0.1, 0.1);
      for (const x of [-0.77, 0.77]) box(coach.room, brass, x, 1.2, bayZ, 0.1, 0.51, 0.1);
    }
  }
  let seatIndex = 0;
  const openSeats = plan.folded === 1 ? [2, 3] : plan.folded === 2 ? [0, 1] : [0, 1, 2, 3];
  // A separate waiting place makes the next service an ordinary part of
  // the station. A guest who cannot board can keep their ticket here.
  const waiting = group(scene, 4.1, 0.61, 2.80);
  waiting.name = 'Next service waiting place';
  for (const x of [-0.52, 0.52]) box(waiting, darkWood, x, 0.18, 0.05, 0.11, 0.36, 0.48);
  box(waiting, wood, 0, 0.4, 0.05, 1.36, 0.13, 0.48);
  box(waiting, cream, 0, 0.68, 0.24, 1.36, 0.1, 0.15);
  const nextTicket = group(waiting, 0.82, 0, -0.23);
  cylinder(nextTicket, navy, 0, 0.48, 0, 0.055, 0.96);
  box(nextTicket, teal, 0, 0.97, 0, 0.44, 0.30, 0.10);
  box(nextTicket, cream, 0, 1.13, 0, 0.48, 0.045, 0.13);
  const number = group(nextTicket, 0, 0.99, 0.062);
  number.rotation.x = Math.PI / 2;
  metres(number, 2, 0, 0, 0, 0.21, cream);

  // A red flag and the line beside the door hold the attempt at the
  // platform; the remaining guest stays standing rather than occupying
  // an imaginary fourth place in the converted coach.
  const blocked = bench.tested && !bench.complete && !run.ok;
  const excess = plan.folded === run.side && run.travellers > 3;
  const guard = traveller(scene, 2, false, navy);
  guard.position.set(1.05, 0.62, 2.53);
  guard.rotation.y = -0.55;
  const flag = group(guard, 0.24, 0.41, 0.08);
  flag.rotation.z = blocked ? -0.25 : run.ok ? -1.18 : -0.72;
  box(flag, darkWood, 0, 0.21, 0, 0.055, 0.42, 0.055);
  box(flag, blocked ? red : run.ok ? teal : cream, 0.14, 0.34, 0, 0.27, 0.20, 0.04);
  if (excess) {
    box(scene, blocked ? red : brass, 0.97, 0.63, 1.66, 0.79, 0.035, 0.11);
    const stop = group(scene, 1.86, 0.62, 1.91);
    cylinder(stop, navy, 0, 0.29, 0, 0.065, 0.58);
    box(stop, blocked ? red : brass, 0, 0.58, 0, 0.29, 0.16, 0.13);
  }
  const wheel = wheelchair(scene);
  const boardedBay = plan.wheel && plan.folded === run.side && plan.plate;
  if (boardedBay) {
    coach.room.add(wheel);
    wheel.position.set(0, 0.67, bayZ);
    wheel.rotation.y = plan.folded === 1 ? 0 : Math.PI;
  } else wheel.position.set(-3.45, 0.62, 2.45);
  if (!bench.complete && !bench.direct)
    actions.push({
      ...command(
        'RA11-person-wheel',
        `Wheelchair user ${plan.wheel ? 'assigned' : 'waiting'}`,
        () => bench.edit({ wheel: 1 - plan.wheel! }, 'board traveller'),
        wheel,
        !plan.wheel && plan.folded === run.side && !!plan.plate,
      ),
      selected: !!plan.wheel,
    });
  for (let i = 1; i < guests.length; i++) {
    const key = guests[i]!;
    const seated = !!plan[key] && seatIndex < openSeats.length;
    const seat = seated ? coach.seats[openSeats[seatIndex++]!]! : undefined;
    const person = traveller(seat ?? scene, i + 1, seated);
    const withoutPlace = !!plan[key] && !seat;
    if (seat) {
      person.position.y = 0.16;
      person.rotation.y = openSeats[seatIndex - 1]! >= 2 ? Math.PI : 0;
    } else if (withoutPlace) {
      person.position.set(1.58 + (i - 2) * 0.35, 0.62, 2.11);
      person.rotation.y = Math.PI;
    } else if (run.ok || bench.complete) {
      person.position.set(3.94, 0.62, 2.16);
      person.rotation.y = -0.36;
      // The next departure ticket is visible in the guest's hand.
      box(person, cream, 0.19, 0.35, 0.12, 0.19, 0.12, 0.04);
    } else person.position.set(-1.45 + i * 1.26, 0.62, 2.51);
    if (!bench.complete && !bench.direct)
      actions.push({
        ...command(
          `RA11-person-${key}`,
          withoutPlace ? `${guestLabels[i]}: move to next service` : `${guestLabels[i]} ${plan[key] ? 'assigned' : 'waiting'}`,
          () => bench.edit({ [key]: 1 - plan[key]! }, 'board traveller'),
          person,
          withoutPlace ||
            (!!boardedBay && !plan[key] &&
              (key === 'companion' || (!!plan.companion && !plan.other && !plan.extra))),
        ),
        selected: !!plan[key],
      });
  }
  const plateHandle = group(scene, 0, 0.61, 2.01);
  cylinder(plateHandle, navy, 0, 0.13, 0, 0.17, 0.21);
  box(plateHandle, plan.plate ? teal : red, 0, 0.32, 0, 0.6, 0.11, 0.12).rotation.z = plan.plate
    ? -0.35
    : 0.4;
  const routeFlag = station(scene, 3.68, -2.65, bench.use === 2 ? '#b59b68' : teal, 1.8);
  if (bench.complete) {
    actions.push(command('RA11-roll', 'Roll out to the village', () => bench.play(1), coach.room, true));
    actions.push(
      command('RA11-permanent-bay', 'Fit a permanent accessible bay', () => bench.play(2), routeFlag, true),
    );
  } else {
    for (const row of [1, 2]) {
      const model = coach.seats[(row - 1) * 2]!;
      const choose = command(
        `RA11-fold-${row}`,
        `${plan.folded === row ? 'Unfold' : 'Fold'} bench ${row}`,
        () => bench.edit({ folded: plan.folded === row ? 0 : row }, 'folding seats'),
        model,
        plan.folded === 0 && row === run.side,
      );
      actions.push({
        ...choose,
        object: model,
        selected: plan.folded === row,
      });
    }
    actions.push(
      command(
        'RA11-plate',
        plan.plate ? 'Retract boarding plate' : 'Extend level boarding plate',
        () => bench.edit({ plate: 1 - plan.plate! }, 'boarding plate'),
        plateHandle,
        plan.folded === run.side && !plan.plate,
      ),
    );
    if (bench.direct)
      for (const n of [0, 1, 2, 3, 4]) {
        // Keep exact numeric choices in the named action list. There are
        // only two visible count controls on the close phone view.
        const choice = {
          ...command(`RA11-count-${n}`, `${n} people`, () =>
            bench.edit(Object.fromEntries(guests.map((key, i) => [key, Number(i < n)])), 'passenger count'),
          ),
          selected: run.travellers === n,
        };
        if (Math.abs(n - run.travellers) === 1) tools.push(choice);
        else actions.push(choice);
      }
  }
  return {
    scene,
    actions,
    tools,
    focus: [0, -0.05, 11.7, 8.3],
    message: bench.complete
      ? 'Three travellers have places. The next-service guest has a ticket and seat on the platform. Roll out or fit permanent grab rails.'
      : `Bench ${run.side} folds to make one wheelchair bay beside the door. Board the wheelchair user, companion and one other traveller. ${run.travellers} assigned. Extend the level plate.`,
    animate(seconds) {
      if (bench.complete && bench.use === 1) {
        coach.room.position.x = T.MathUtils.lerp(0, 1.62, Math.min(1, seconds / 2.6));
        coach.wheels.forEach((wheel) => {
          wheel.rotation.z = -coach.room.position.x / 0.32;
        });
      }
    },
  };
}

const bandColours = ['#4f8a83', '#b87a52', '#9b85af'];
function musician(parent: T.Group, id: number, groupId: number, seated = false) {
  const p = traveller(parent, (id % 4) + 1, seated, bandColours[groupId]);
  if (!seated) {
    const instrument = group(p, 0.19, 0.44, 0.16);
    if (groupId === 0) {
      cylinder(instrument, brass, 0, 0, 0, 0.13, 0.26, 0.13, 12).rotation.z = Math.PI / 2;
      cylinder(instrument, cream, 0.14, 0, 0, 0.12, 0.055, 0.12, 12).rotation.z = Math.PI / 2;
    } else if (groupId === 1) {
      box(instrument, wood, 0, 0, 0, 0.18, 0.27, 0.08).rotation.z = -0.22;
      box(instrument, darkWood, 0.055, 0.17, 0, 0.055, 0.28, 0.05).rotation.z = -0.22;
    } else {
      cylinder(instrument, brass, 0, 0.03, 0, 0.075, 0.32, 0.045, 12).rotation.x = Math.PI / 2;
    }
  }
  return p;
}

function shuttleFrame(bench: Bench, spec: ReturnType<typeof bandSpec>, plan: Plan): PlaceFrame {
  const run = bandRun(plan, spec);
  const scene = railwayScene(),
    line = circuit();
  rails(scene, line.line, 0.34);
  rails(scene, line.factory, 0.34);
  rails(scene, line.farm, 0.34);
  const factory = station(scene, 4.8, -2.58, teal, 2.2),
    village = station(scene, 0, -1.85, '#ad8856', 3.2);
  const train = miniature(scene, 0.34, true, 4);
  const journeyIds = run.loads.map((n, i) => (n > 0 ? i + 1 : 0)).filter((n) => n > 0);
  const journeys = journeyIds.map((id) => run.loads[id - 1]!);
  const from = line.start(1),
    period = 7.7;
  const musicians: { person: T.Group; trip: number }[] = [];
  for (let groupId = 0; groupId < spec.groups.length; groupId++) {
    for (let i = 0; i < spec.groups[groupId]!; i++) {
      const player = musician(scene, i, groupId);
      player.scale.setScalar(0.82);
      player.position.set(-1.15 + musicians.length * 0.29, 0.15, -2.65);
      musicians.push({ person: player, trip: journeyIds.indexOf(plan[`g${groupId}`]!) });
    }
  }
  train.pose(from, line.route);
  train.seats(0);
  return {
    scene,
    actions: [
      command('RA12-shuttle', 'Drive the shuttle again', () => bench.play(1), train.engine, true),
      command('RA12-rehearse', 'Rehearse at the village', () => bench.play(2), village, true),
    ],
    ride: {subject:train.engine, seconds:period*journeys.length, width:6},
    focus: [0, 0, 15.1, 8.4],
    message: `${journeys.length} shuttle services carry the whole band in its groups. Rehearse at the village or drive again.`,
    animate(seconds) {
      const phase = Math.min(journeys.length, seconds / period);
      const journey = Math.min(journeys.length - 1, Math.floor(phase));
      const progress = phase >= journeys.length ? 1 : phase - journey;
      const villageAt = 1.1 + line.span + line.length / 2;
      const segment =
        progress < 0.42
          ? (villageAt * progress) / 0.42
          : progress < 0.52
            ? villageAt
            : T.MathUtils.lerp(villageAt, line.total, (progress - 0.52) / 0.48);
      train.pose(from + journey * line.total + segment, line.route);
      train.seats(progress < 0.48 ? journeys[journey]! : 0);
      for (const [i, rider] of musicians.entries()) {
        const delivered = rider.trip < journey || (rider.trip === journey && progress >= 0.48);
        rider.person.visible = delivered || rider.trip > journey;
        rider.person.position.set(
          delivered ? -1.15 + i * 0.29 : 4.15 + (i % 3) * 0.28,
          0.15,
          delivered ? -2.65 : -3.02 - Math.floor(i / 3) * 0.31,
        );
      }
    },
  };
}

export function bandFrame(bench: Bench): PlaceFrame {
  const spec = bandSpec(bench.round, bench.level);
  const plan: Plan = { selected: integer(bench.plan.selected, -1, spec.groups.length - 1) };
  for (let i = 0; i < spec.groups.length; i++) plan[`g${i}`] = integer(bench.plan[`g${i}`], 0, 3);
  const run = bandRun(plan, spec);
  if (bench.complete && bench.use === 1) return shuttleFrame(bench, spec, plan);
  const scene = railwayScene();
  const actions: Action[] = [],
    tools: Action[] = [];
  const models: ReturnType<typeof coachRoom>[] = [];
  const bandMembers: T.Group[] = [];
  for (let trip = 0; trip < 3; trip++) {
    const z = (trip - 1) * 2.82;
    rails(scene, straight(0.15, 5.95, z), 1.74);
    const coach = coachRoom(scene, 2.7, z, 0.58);
    models.push(coach);
    const brake = group(scene, 4.63, 0, z + 0.68);
    cylinder(brake, navy, 0, 0.25, 0, 0.075, 0.5);
    box(brake, bench.tested && run.loads[trip]! > 4 ? red : teal, 0, 0.52, 0, 0.55, 0.15, 0.1);
    const plate = group(scene, 5.52, 0.09, z);
    box(plate, navy, 0, 0.1, 0, 0.61, 0.19, 0.56);
    metres(plate, trip + 1, 0, 0.23, 0, 0.33, cream);
    if (!bench.complete) {
      const choose = {
        ...command(
          `RA12-trip-${trip + 1}`,
          `Departure ${trip + 1}, four places`,
          () => bench.edit({ [`g${plan.selected}`]: trip + 1, selected: -1 }, 'departure ticket'),
          coach.room,
          !bench.direct && plan.selected! >= 0,
        ),
        disabled: plan.selected! < 0,
      };
      (bench.direct ? tools : actions).push({ ...choose, object: bench.direct ? undefined : choose.object });
    }
  }
  const assigned = [0, 0, 0];
  const rehearsal = bench.complete && bench.use === 2;
  const firstTrip = run.loads.findIndex((n) => n > 0) + 1;
  for (let i = 0; i < spec.groups.length; i++) {
    const count = spec.groups[i]!,
      destination = plan[`g${i}`]!,
      z = (i - 1) * 2.82;
    const strip = group(scene, -3.35, 0, z + 0.84);
    box(strip, plan.selected === i ? brass : wood, 0, 0.14, 0, 2.15, 0.27, 0.68);
    box(strip, bandColours[i]!, 0, 0.3, 0, 1.94, 0.07, 0.56);
    for (let k = 0; k < count; k++) box(strip, cream, -0.73 + k * 0.35, 0.35, 0, 0.27, 0.035, 0.42);
    metres(strip, destination, 0.79, 0.36, 0, 0.25, navy);
    if (!bench.complete) {
      const choose = command(
        `RA12-group-${i}`,
        `Choose group of ${count} musicians${destination ? `, departure ${destination}` : ', waiting'}`,
        () => bench.edit({ selected: i }, 'whole group strip'),
        strip,
        !bench.direct && plan.selected! < 0,
      );
      (bench.direct ? tools : actions).push({
        ...choose,
        object: bench.direct ? undefined : strip,
        selected: plan.selected === i,
      });
    }
    for (let k = 0; k < count; k++) {
      const trip = destination - 1;
      const n = trip >= 0 ? assigned[trip]! : -1;
      if (trip >= 0) assigned[trip] = n + 1;
      if (rehearsal && destination === firstTrip) {
        const p = musician(scene, k, i);
        p.position.set(-3.95 + bandMembers.length * 0.65, 0.2, -3.6);
        bandMembers.push(p);
      } else if (trip >= 0 && n < 4) {
        const seat = models[trip]!.seats[n]!;
        const p = musician(seat, k, i, true);
        p.position.y = 0.16;
        p.rotation.y = n >= 2 ? Math.PI : 0;
      } else {
        // The people themselves share the ticket's tap target.
        const p = musician(strip, k, i);
        p.position.set(-0.77 + k * 0.52, 0.15, -0.99);
      }
    }
  }
  if (rehearsal) {
    box(scene, '#b9a386', -3.0, 0.08, -3.6, 3.7, 0.16, 1.2);
    box(scene, cream, -3.0, 0.19, -4.05, 3.9, 0.07, 0.18);
  }
  const shuttle = station(scene, -0.35, -3.8, teal, 1.5);
  const bandstand = group(scene, -3.0, 0, -3.85);
  box(bandstand, '#b17b5a', 0, 0.08, 0, 2.6, 0.16, 0.75);
  for (const side of [-1, 1]) box(bandstand, cream, side * 1.2, 0.65, 0, 0.1, 1.02, 0.1);
  box(bandstand, teal, 0, 1.2, 0, 2.65, 0.14, 0.77);
  if (bench.complete) {
    actions.push(
      command('RA12-shuttle', 'Drive the shuttle for the groups', () => bench.play(1), shuttle, true),
    );
    actions.push(
      command(
        'RA12-rehearse',
        'Rehearse with the first arriving group',
        () => bench.play(2),
        bandstand,
        true,
      ),
    );
  }
  return {
    scene,
    actions,
    tools,
    focus: [0, -0.2, 12.4, 10.5],
    message: bench.complete
      ? rehearsal
        ? 'The first arrival is rehearsing while the other service runs. Choose another shuttle.'
        : 'Every group has a complete service. Drive the shuttle or rehearse at the village.'
      : `Musicians travel in groups of ${spec.groups.join(', ')}. Tap a group, then its coach. Keep groups together. Use the fewest four-seat departures.`,
    animate(seconds) {
      if (rehearsal)
        bandMembers.forEach((p, i) => {
          p.rotation.z = 0.07 * Math.sin(seconds * 3 + i * 0.8);
        });
    },
  };
}
