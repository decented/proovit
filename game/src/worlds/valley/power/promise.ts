import * as T from 'three';
import { fairView } from './fair-framing';
import { createPromiseWheel } from './promise-wheel';
import type { Action, PlaceFrame } from '../contract';
import { box, brass, cream, cylinder, darkWood, group, navy, red, teal } from '../bay/scenery';
import { ground, meadow, rod, metres } from '../bay/glasshouse/measure-art';

export interface PromiseDay {
  stored: number;
  phase: 'sun' | 'dusk' | 'home';
  rides: number;
  fountain: boolean;
  walkway: boolean;
  exportLeft: number;
  day: number;
}
export function restoreDay(src?: Partial<PromiseDay>): PromiseDay {
  const amount = (v: number | undefined, max: number, fallback: number) =>
    Number.isInteger(v) && v! >= 0 && v! <= max ? v! : fallback;
  return {
    stored: amount(src?.stored, 6, 4),
    phase: src?.phase === 'dusk' || src?.phase === 'home' ? src.phase : 'sun',
    rides: amount(src?.rides, 3, 0),
    fountain: !!src?.fountain,
    walkway: !!src?.walkway,
    exportLeft: amount(src?.exportLeft, 2, 2),
    day: amount(src?.day, 1e6, 0),
  };
}
type Event = 'sun' | 'fountain' | 'ride' | 'walk' | 'export' | 'next';
export function operate(d: PromiseDay, event: Event): [PromiseDay, string] {
  if (event === 'next')
    return [
      { ...d, day: d.day + 1, phase: 'sun', fountain: false, walkway: false, rides: 0, exportLeft: 2 },
      'A new day. Your charge carries over.',
    ];
  if (event === 'export') {
    const amount = Math.min(d.exportLeft, 6 - d.stored);
    if (!amount) return [d, d.exportLeft ? 'The bank is full.' : 'Both spare units have already travelled.'];
    return [
      { ...d, stored: d.stored + amount, exportLeft: d.exportLeft - amount },
      amount + ' spare units travelled along the factory cable.',
    ];
  }
  if (event === 'sun' || event === 'fountain') {
    if (d.phase !== 'sun') return [d, 'That hour has already passed.'];
    const make = d.day % 2 ? 4 : 5,
      extra = make - 2 - Number(event === 'fountain'),
      stored = Math.min(6, d.stored + extra);
    return [
      { ...d, stored, phase: 'dusk', fountain: event === 'fountain' },
      'House used 2. ' +
        (stored - d.stored) +
        ' stored, ' +
        (extra + d.stored - stored) +
        ' unused. The sun has set.',
    ];
  }
  if (d.phase === 'sun') return [d, 'Run the sunny hour first.'];
  if (d.stored < 2) return [d, 'Two energy units needed. The motor stays still.'];
  if (event === 'ride') {
    if (d.rides >= 3) return [d, 'Three trips complete. Bring everyone home.'];
    return [{ ...d, rides: d.rides + 1, stored: d.stored - 2 }, 'One trip used 2. Keep 2 for the walk home.'];
  }
  if (d.walkway) return [d, 'Both lamps are already lit.'];
  return [
    { ...d, stored: d.stored - 2, walkway: true, phase: 'home' },
    'The gate and the path are lit.',
  ];
}
export function line(parent: T.Group, order: number, raised: boolean) {
  const rope = group(parent);
  for (const x of [-1.6, 1.6]) cylinder(rope, darkWood, x, 0.88, 0, 0.057, 1.76);
  const cloth = group(rope, 0, raised ? 1.61 : 1.24, 0);
  box(cloth, navy, 0, 0, 0, 3.2, 0.025, 0.03);
  const flags = Array.from({ length: 6 }, (_, i) => {
    const pennant = group(cloth, (i - 2.5) * 0.49, 0, 0);
    box(pennant, [red, teal, brass][(i + order) % 3]!, 0, -0.26, 0, 0.4, 0.51, 0.035);
    return pennant;
  });
  return {
    rope,
    wave: (t: number) => flags.forEach((f, i) => (f.rotation.x = 0.22 * Math.sin(2 * t + i * 0.93))),
  };
}
export function linkedPark(
  d: PromiseDay,
  send: (e: Event) => void,
  back: () => void,
  note: string,
  newRides = 0,
): PlaceFrame {
  const sun = d.phase === 'sun';
  const scene = ground(sun ? '#9cc779' : '#466975');
  meadow(scene, (x, z) => Math.abs(x) < 5.3 && z > -7.5 && z < 8);
  const tower = group(scene, -3.5, 0, 0.5);
  for (let i = 0; i < 6; i++) {
    const y = i * 0.46 + 0.31;
    box(tower, navy, 0, y, 0, 1.26, 0.43, 0.84);
    box(tower, i < d.stored ? brass : '#80979f', 0, y, 0.43, i < d.stored ? 1 : 0.12, 0.34, 0.05);
  }
  const pool = group(scene, -1.1, 0, -1.4);
  cylinder(pool, cream, 0, 0.14, 0, 1.25, 0.3);
  cylinder(pool, '#67bdd6', 0, 0.31, 0, 1.1, 0.08);
  if (d.fountain) for (let j = -1; j <= 1; j++) cylinder(pool, '#9cdcef', j * 0.43, 0.8, 0, 0.10, 1.1, 0.05);
  const ride = group(scene, 2.55, 0, -0.55);
  ride.scale.setScalar(1.24);
  for (const x of [-0.8, 0.8]) rod(ride, teal, new T.Vector3(x, 0, 0), new T.Vector3(0, 1.65, 0), 0.09);
  const wheel = createPromiseWheel(ride, d.rides, newRides);
  const path = group(scene, 0, 0, 2.25);
  box(path, '#cfba8c', 0, 0.05, 0, 6, 0.06, 1.12);
  for (const x of [-2, 2]) {
    cylinder(path, navy, x, 0.64, 0, 0.07, 1.28);
    cylinder(path, d.walkway ? '#fff4ac' : navy, x, 1.35, 0, 0.27, 0.41, 0.22);
    if (d.walkway) cylinder(path, '#f5d98d', x, 0.09, 0, 0.72, 0.025);
  }
  const choice = (id: Event, label: string, object?: T.Group): Action => ({
    id: 'promise-' + id,
    label,
    object,
    instant: true,
    run: () => send(id),
  });
  const actions = sun
    ? [choice('sun', 'Charge without fountain', tower), choice('fountain', 'Run fountain and charge', pool)]
    : [choice('ride', 'Ride for 2', ride), choice('walk', 'Light path for 2', path)];
  const tools = [
    ...actions,
    choice('export', 'Import spare power (' + d.exportLeft + ')'),
    choice('next', 'Next day'),
    { id: 'promise-back', label: 'Back to park', run: back },
  ];
  return {
    scene,
    actions,
    tools,
    focus: fairView.focus,
    workCamera: true,
    workPitch: fairView.pitch,
    stableRows: true,
    job: 'Our night fair',
    message:
      (note ? note + ' ' : '') +
      (sun
        ? 'Roof makes ' + (d.day % 2 ? 4 : 5) + '. House needs 2, fountain 1.'
        : 'Rides ' + d.rides + ' · path ' + (d.walkway ? 'lit' : 'dark') + '.') +
      ' Bank ' +
      d.stored +
      '/6.' +
      (d.rides >= 2 && d.walkway ? ' Everyone can get home.' : ' Aim for two rides and a lit walk.'),
    animate(t) {
      wheel.animate(t);
    },
  };
}
