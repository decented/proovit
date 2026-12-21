import type { Yard } from './factoryYard';
export const paints = ['#f7aa27', '#169889', '#eb6458', '#746ac8'] as const;
export type Command = 'forward' | 'left' | 'right';
export interface Design {
  paint: number;
  stripe: boolean;
  tank: boolean;
}
export interface RobotBuild extends Design {
  layout?: Course;
  programs?: Partial<Record<number, Command[]>>;
  commands: Command[];
  course: number;
  wheels: number;
  capacity: 2 | 3;
  litres: number;
}
export interface Workshop extends RobotBuild {
  yard?: Yard;
  garage?: RobotBuild[];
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
  { target: 0, crates: [4, 5, 9, 11] },
  { target: 1, crates: [0, 5, 8, 10] },
  { target: 3, crates: [1, 5, 11, 13] },
  { target: 2, crates: [] }, // personal course
];
export const maxSteps = 24;
function validBuild(w: RobotBuild): boolean {
  return (
    !!w &&
    validDesign(w) &&
    validProgram(w.commands) &&
    Number.isInteger(w.course) &&
    !!courses[w.course] &&
    (!w.layout || reachable(w.layout)) &&
    [0, 2, 4].includes(w.wheels) &&
    [2, 3].includes(w.capacity) &&
    Number.isInteger(w.litres) &&
    w.litres >= 0 &&
    w.litres <= 6 &&
    w.litres % w.capacity === 0
  );
}
export function workshopState(w?: Workshop): Workshop {
  if (
    !w ||
    !(
      validBuild(w) &&
      (!w.farm || validDesign(w.farm)) &&
      (!w.tested || validDesign(w.tested)) &&
      (!w.seeds || ['beans', 'flowers'].includes(w.seeds))
    )
  )
    return newWorkshop();
  if (w.garage === undefined) return w;
  return { ...w, garage: Array.isArray(w.garage) ? w.garage.filter(validBuild).map(snapshotBuild) : [] };
}
export function trace(w: RobotBuild, limit = w.commands.length) {
  const course = currentCourse(w);
  let cell = 12,
    direction = 0,
    blocked = 0,
    step = 0;
  for (const cmd of w.commands.slice(0, limit)) {
    step++;
    if (cmd === 'forward') {
      const next = forward(course, cell, direction);
      if (next === undefined) {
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

export type Course = { target: number; crates: number[] };
export function currentCourse(w: RobotBuild): Course {
  return w.course === courses.length - 1 && w.layout ? w.layout : courses[w.course]!;
}

// A legal layout has a path within the child's command budget, including
// quarter turns. Keep the direction in each search state.
export function reachable(course: Course): boolean {
  if (
    !course ||
    !Number.isInteger(course.target) ||
    course.target < 0 ||
    course.target > 3 ||
    !Array.isArray(course.crates) ||
    course.crates.length > 14 ||
    !course.crates.every((n) => Number.isInteger(n) && n >= 0 && n <= 15 && n !== 12 && n !== course.target)
  )
    return false;
  return routeToGoal(course, 12, 0, maxSteps) !== undefined;
}

function routeToGoal(course: Course, start: number, direction: number, limit: number): Command[] | undefined {
  const queue: { at: number; dir: number; plan: Command[] }[] = [{ at: start, dir: direction, plan: [] }];
  const seen = new Set<number>();
  for (const { at, dir, plan } of queue) {
    if (at === course.target) return plan;
    const key = 4 * at + dir;
    if (plan.length === limit || seen.has(key)) continue;
    seen.add(key);
    const next = forward(course, at, dir);
    if (next !== undefined) queue.push({ at: next, dir, plan: [...plan, 'forward'] });
    queue.push({ at, dir: (dir + 3) % 4, plan: [...plan, 'left'] });
    queue.push({ at, dir: (dir + 1) % 4, plan: [...plan, 'right'] });
  }
}

export function routeHint(
  w: RobotBuild,
): { kind: 'move'; command: Command } | { kind: 'blocked'; step: number } | { kind: 'arrived' | 'budget' } {
  const position = trace(w);
  if (position.blocked) return { kind: 'blocked', step: position.blocked };
  if (position.arrived) return { kind: 'arrived' };
  const plan = routeToGoal(currentCourse(w), position.cell, position.direction, maxSteps - w.commands.length);
  return plan?.[0] ? { kind: 'move', command: plan[0] } : { kind: 'budget' };
}
function forward(course: Course, at: number, dir: number) {
  const next = at + [-4, 1, 4, -1][dir]!;
  if (next < 0 || next > 15 || Math.abs((next % 4) - (at % 4)) > 1 || course.crates.includes(next)) return;
  return next;
}
function validProgram(commands: Command[]) {
  return (
    Array.isArray(commands) &&
    commands.length <= maxSteps &&
    commands.every((c) => ['forward', 'left', 'right'].includes(c))
  );
}
export function switchCourse(w: Workshop, course: number): Workshop {
  if (!Number.isInteger(course) || !courses[course] || w.course === course) return w;
  const programs = { ...w.programs, [w.course]: w.commands };
  const saved = programs[course];
  return { ...w, course, programs, litres: 0, commands: saved && validProgram(saved) ? saved : [] };
}

/** A garage entry owns its route data and contains only robot work. */
function snapshotBuild(w: RobotBuild): RobotBuild {
  const programs: NonNullable<RobotBuild['programs']> = {};
  courses.forEach((_, i) => {
    const saved = w.programs?.[i];
    if (i !== w.course && saved?.length && validProgram(saved)) programs[i] = [...saved];
  });
  return {
    ...design(w),
    course: w.course,
    wheels: w.wheels,
    capacity: w.capacity,
    litres: w.litres,
    commands: [...w.commands],
    programs,
    layout: w.layout
      ? { target: w.layout.target, crates: [...new Set(w.layout.crates)].sort((a, b) => a - b) }
      : undefined,
  };
}

export function keepBuild(w: Workshop): Workshop {
  const saved = snapshotBuild(w);
  const garage = w.garage ?? [];
  if (garage.some((entry) => JSON.stringify(snapshotBuild(entry)) === JSON.stringify(saved))) return w;
  return { ...w, garage: [...garage, saved] };
}

/** Opening a copy parks any work in progress without touching the yard or farm. */
export function openBuild(w: Workshop, index: number): Workshop {
  const saved = w.garage?.[index];
  if (!saved) return w;
  return { ...keepBuild(w), ...snapshotBuild(saved) };
}

export function removeBuild(w: Workshop, index: number): Workshop {
  if (!w.garage?.[index]) return w;
  return { ...w, garage: w.garage.filter((_, i) => i !== index) };
}
