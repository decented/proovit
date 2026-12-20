export const paints = ['#f7aa27', '#169889', '#eb6458', '#746ac8'] as const;
export type Command = 'forward' | 'left' | 'right';
export interface Design {
  paint: number;
  stripe: boolean;
  tank: boolean;
}
export interface Workshop extends Design {
  commands: Command[];
  course: number;
  wheels: number;
  capacity: 2 | 3;
  litres: number;
  tested?: Design;
  farm?: Design;
  seeds?: 'beans' | 'flowers';
}
export const newWorkshop = (): Workshop => ({
  paint: 0,
  stripe: true,
  tank: false,
  wheels: 0,
  commands: [],
  course: 0,
  capacity: 3,
  litres: 0,
});
export function validDesign(d: Design): boolean {
  return (
    !!d &&
    Number.isInteger(d.paint) &&
    !!paints[d.paint] &&
    typeof d.stripe === 'boolean' &&
    typeof d.tank === 'boolean'
  );
}
export const design = ({ paint, stripe, tank }: Design): Design => ({ paint, stripe, tank });
export const courses = [
  { target: 2, crates: [5, 10] },
  { target: 3, crates: [4, 9, 6] },
];
export const maxSteps = 24;
export function workshopState(w?: Workshop): Workshop {
  return w &&
    validDesign(w) &&
    Array.isArray(w.commands) &&
    w.commands.length <= maxSteps &&
    w.commands.every((c) => ['forward', 'left', 'right'].includes(c)) &&
    [0, 1].includes(w.course) &&
    [0, 2, 4].includes(w.wheels) &&
    [2, 3].includes(w.capacity) &&
    Number.isInteger(w.litres) &&
    w.litres >= 0 &&
    w.litres <= 6 &&
    w.litres % w.capacity === 0 &&
    (!w.farm || validDesign(w.farm)) &&
    (!w.tested || validDesign(w.tested)) &&
    (!w.seeds || ['beans', 'flowers'].includes(w.seeds))
    ? w
    : newWorkshop();
}
export function trace(w: Workshop, limit = w.commands.length) {
  const course = courses[w.course]!;
  let cell = 12,
    direction = 0,
    blocked = 0,
    step = 0;
  for (const cmd of w.commands.slice(0, limit)) {
    step++;
    if (cmd === 'forward') {
      const next = cell + [-4, 1, 4, -1][direction]!;
      if (next < 0 || next > 15 || Math.abs((next % 4) - (cell % 4)) > 1 || course.crates.includes(next)) {
        blocked = step;
        break;
      }
      cell = next;
    } else direction = (direction + (cmd === 'left' ? 3 : 1)) % 4;
  }
  return { cell, direction, blocked, step, arrived: cell === course.target && !blocked };
}
export function runTrip(w: Workshop): Workshop {
  if (w.wheels !== 4 || !trace(w).arrived) return w;
  const litres = w.tank ? Math.min(6, w.litres + w.capacity) : 0;
  return { ...w, litres, tested: !w.tank || litres === 6 ? design(w) : w.tested };
}
