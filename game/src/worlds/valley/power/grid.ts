import type { Level } from '@core/session/practicalSkills';

export const capacity = 6;
export const weather = [
  { name: 'Sunny morning', sun: 2, wind: 0 },
  { name: 'Windy evening', sun: 0, wind: 1 },
  { name: 'Still night', sun: 0, wind: 0 },
  { name: 'Breezy afternoon', sun: 1, wind: 2 },
  { name: 'Stormy night', sun: 0, wind: 3 },
  { name: 'Bright and breezy', sun: 2, wind: 1 },
] as const;
export const buildings = ['Greenhouse', 'Ferris wheel', 'Street lamps'] as const;
export const watts = [3, 2, 1];
export type Source = 'solar' | 'wind' | 'fusion';
export type Need = 'fair' | 'path';
export interface Grid {
  solar: number;
  wind: number;
  fusion: number;
  weather: number;
  stored: number;
  connected: boolean;
  reserve: number;
  round: number;
  level: Level;
  free: boolean;
  // Bit mask of the destinations switched on in sandbox mode.
  lights: number;
  lit: number;
  flowers: number;
  deliveries: number;
  need?: Need;
  guided?: true;
}
export function gridState(value: unknown): Grid {
  const raw = (value ?? {}) as Grid;
  const n = (x: number, max: number, def = 0) => (Number.isSafeInteger(x) && x >= 0 && x <= max ? x : def);
  return {
    solar: n(raw.solar, 3),
    wind: n(raw.wind, 3),
    fusion: n(raw.fusion, 3),
    stored: n(raw.stored, capacity),
    reserve: n(raw.reserve, capacity),
    connected: raw.connected !== false,
    round: n(raw.round, 1e6),
    level: (n(raw.level, 3, 1) as Level) || 1,
    free: raw.free === true,
    weather: n(raw.weather, weather.length - 1),
    lights: n(raw.lights, 7, 1),
    lit: n(raw.lit, 7),
    flowers: n(raw.flowers, 18),
    deliveries: n(raw.deliveries, 1e6),
    ...(raw.need === 'fair' || raw.need === 'path' ? { need: raw.need } : {}),
    ...(raw.guided === true ? { guided: true } : {}),
  };
}
export function offer(g: Grid) {
  if (g.need === 'fair') {
    return {
      target: g.level * 3,
      delta: 0,
      label: 'Run the fair for ' + g.level + (g.level === 1 ? ' party' : ' parties') + ' at 3 each',
      lit: 6,
    };
  }
  if (g.need === 'path') {
    const draw = g.level + 1;
    return {
      target: draw * 2,
      delta: -draw,
      label: 'Light the footpath for ' + draw + ' groups at 2 each',
      lit: 4,
    };
  }
  const stage = g.round % 6;
  const extra = g.level - 1;
  const tasks = [
    { target: 3, delta: 1, label: 'Warm the greenhouse', lit: 1 },
    { target: 4, delta: -1, label: 'Run the lamps and greenhouse', lit: 5 },
    { target: 2 + 2 * extra, delta: 0, label: 'Power the growing lamps', lit: 5 },
    { target: 5 + extra, delta: 2, label: 'Open the fair', lit: 7 },
    { target: 5 + 3 * extra, delta: -2, label: 'Light the village', lit: 4 },
    { target: 6 + extra, delta: 0, label: 'Grow a moon garden', lit: 3 },
  ];
  return tasks[stage]!;
}
export function flow(g: Grid) {
  const w = weather[g.weather]!;
  const generated = g.solar * w.sun + g.wind * w.wind + g.fusion * 2;
  const demand = g.free
    ? watts.reduce((sum, cost, i) => sum + (g.lights & (1 << i) ? cost : 0), 0)
    : offer(g).target;
  const spare = generated - demand;
  const available = g.free ? Math.max(0, g.stored - g.reserve) : g.stored;
  const change = g.connected ? Math.min(capacity - g.stored, Math.max(-available, spare)) : 0;
  return {
    generated,
    demand,
    change,
    stored: g.stored + change,
    short: Math.max(0, change - spare),
    spill: Math.max(0, spare - change),
  };
}
export function check(g: Grid) {
  const f = flow(g),
    o = offer(g);
  if (f.short)
    return (
      (f.change < 0 ? 'Even with ' + -f.change + ' stored, still short by ' : 'Still short by ') +
      f.short +
      '. ' +
      (g.stored === 0
        ? 'The battery is empty. Add a source.'
        : !g.connected
          ? 'Connect the battery.'
          : g.free && g.reserve
            ? 'Release a saved cell or add a source.'
            : 'Make more energy.') +
      (f.change < 0 ? ' No charge used.' : '')
    );
  if (f.spill && !g.free)
    return (
      'There is ' + f.spill + ' left over. ' + (!g.connected ? 'Connect the battery.' : 'Turn down a source.')
    );
  if (!g.free && f.change !== o.delta)
    return o.delta < 0
      ? 'Save fuel. Use ' + -o.delta + ' from the battery. Turn down generation.'
      : o.delta > 0
        ? 'Make ' + o.delta + ' extra for storage.'
        : 'Leave the battery charge unchanged.';
  return '';
}
export function run(g: Grid) {
  if (check(g)) return g;
  const f = flow(g),
    lit = g.free ? g.lights : offer(g).lit;
  return {
    ...g,
    stored: f.stored,
    lit,
    flowers: Math.min(18, g.flowers + Number(Boolean(lit & 1))),
    deliveries: g.deliveries + Number(!g.free),
  };
}
export function next(g: Grid, level: Level): Grid {
  const round = g.round + 1;
  return { ...g, round, weather: round % 6, level, solar: 0, wind: 0, fusion: 0, connected: true, guided: undefined };
}
