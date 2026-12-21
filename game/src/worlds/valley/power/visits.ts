import * as T from 'three';
import type { Level } from '@core/session/practicalSkills';
import { box, cylinder } from '../../countryside/scenery';
import { gridState, type Grid, type Need } from './grid';

export const needs = ['fair', 'path'] as const;
interface Visit {
  grid: Grid;
  complete: boolean;
}
export interface Visits {
  active: Need | null;
  jobs: Partial<Record<Need, Visit>>;
  served: Record<Need, number>;
}
export function visits(value: unknown): Visits {
  const raw = (value ?? {}) as Partial<Visits>;
  const count = (n: unknown) =>
    typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 1e6 ? n : 0;
  const jobs: Visits['jobs'] = {};
  for (const need of needs) {
    const job = raw.jobs?.[need];
    if (job && typeof job === 'object') {
      jobs[need] = {
        grid: { ...gridState(job.grid), need, free: false },
        complete: job.complete === true,
      };
    }
  }
  return {
    active: raw.active && needs.includes(raw.active) && jobs[raw.active] ? raw.active : null,
    jobs,
    served: { fair: count(raw.served?.fair), path: count(raw.served?.path) },
  };
}
export function visitGrid(need: Need, level: Level, round: number): Grid {
  return {
    ...gridState(undefined),
    need,
    level,
    round,
    // The fair can use either daytime energy mix. The night path has its
    // own previously charged battery, whose stored units are to be used.
    weather: need === 'fair' ? (round % 2 ? 3 : 5) : round % 2 ? 4 : 1,
    stored: need === 'path' ? level + 1 : 0,
  };
}
export function openVisit(previous: Visits, need: Need, level: Level): Visits {
  const job = previous.jobs[need];
  return {
    ...previous,
    active: need,
    jobs: {
      ...previous.jobs,
      [need]:
        job && !job.complete ? job : { grid: visitGrid(need, level, previous.served[need]), complete: false },
    },
  };
}
export function updateVisit(previous: Visits, grid: Grid, complete = false): Visits {
  const need = previous.active;
  if (!need) return previous;
  const alreadyDone = previous.jobs[need]?.complete === true;
  return {
    ...previous,
    jobs: { ...previous.jobs, [need]: { grid, complete: alreadyDone || complete } },
    served:
      complete && !alreadyDone
        ? { ...previous.served, [need]: Math.min(1e6, previous.served[need] + 1) }
        : previous.served,
  };
}

function ball(parent: T.Group, x: number, y: number, z: number, radius: number, colour: string) {
  const mesh = new T.Mesh(new T.SphereGeometry(radius, 10, 8), new T.MeshStandardMaterial({ color: colour }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function person(parent: T.Group, x: number, coat: string, hat: string, hair: string) {
  const figure = new T.Group();
  figure.position.x = x;
  parent.add(figure);
  for (const side of [-1, 1]) {
    box(figure, '#36536b', side * 0.11, 0.19, 0, 0.15, 0.37, 0.19);
    box(figure, '#513f36', side * 0.11, 0.075, 0.07, 0.19, 0.15, 0.28);
  }
  box(figure, coat, 0, 0.46, 0, 0.45, 0.4, 0.27);
  ball(figure, 0, 0.8, 0, 0.21, hair);
  cylinder(figure, hat, 0, 0.95, 0, 0.23, 0.27, 0.12);
  cylinder(figure, hat, 0, 1.04, 0, 0.16, 0.19, 0.11);
  for (const side of [-1, 1]) ball(figure, side * 0.075, 0.81, 0.178, 0.024, '#43392e');
  const wave = new T.Group();
  wave.position.set(0.21, 0.61, 0);
  wave.rotation.z = -0.25;
  figure.add(wave);
  box(wave, coat, 0, -0.16, 0, 0.14, 0.31, 0.15);
  ball(wave, 0, -0.31, 0, 0.075, hair);
  box(figure, coat, -0.27, 0.45, 0, 0.15, 0.32, 0.15);
  return wave;
}
const colours = ['#edbb4e', '#46a9a1', '#d8786e', '#9b84be', '#6baf62', '#74a6d4'];
export function customers(scene: T.Group, state: Visits, available: boolean) {
  const fair = new T.Group(),
    path = new T.Group();
  fair.position.set(5.3, 0, 6.2);
  path.position.set(-2.5, 0, 4.2);
  const arms: T.Group[] = [];
  if (available) {
    scene.add(fair, path);
    arms.push(person(fair, -0.3, '#c75d4a', '#ffd179', '#d89e79'));
    arms.push(person(fair, 0.3, '#428a8c', '#f6eee0', '#987052'));
    arms.push(person(path, 0, '#667e50', '#f3bb45', '#c68e65'));
    box(path, '#9d693f', -0.38, 0.48, -0.06, 0.08, 0.9, 0.08);
  }
  // Fair visitors hang celebration flags. The walking groups plant their own
  // permanent solar path markers, so improvements survive the next shift.
  for (let i = 0; i < Math.min(6, state.served.fair); i++) {
    const x = 5.4 + (i % 3) * 0.8,
      z = 5.72 - Math.floor(i / 3) * 0.55;
    cylinder(scene, '#875638', x, 0.66, z, 0.035, 0.045, 1.32);
    box(scene, colours[i]!, x + 0.26, 1.17, z, 0.51, 0.29, 0.055);
  }
  for (let i = 0; i < Math.min(6, state.served.path); i++) {
    const x = -1.9 + 0.76 * (i % 3),
      z = 3.26 + Math.floor(i / 3) * 0.8;
    cylinder(scene, '#566f69', x, 0.32, z, 0.06, 0.14, 0.64);
    ball(scene, x, 0.67, z, 0.17, colours[i]!);
    box(scene, '#243c6a', x, 0.85, z, 0.31, 0.09, 0.31);
  }
  return {
    fair,
    path,
    animate(t: number) {
      arms.forEach((arm, i) => (arm.rotation.z = -0.3 + 0.85 * Math.max(0, Math.sin(t * 2 + i))));
    },
  };
}
