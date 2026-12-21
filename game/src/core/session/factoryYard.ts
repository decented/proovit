import { validTrail, type LightTrail } from './lightTrail';
import type { Trail } from './helperTrail';
import { projectsState, type FactoryProjects } from './factoryProjects';
export const parts = ['bolt', 'cog', 'lamp'] as const;
export type Part = (typeof parts)[number];
export const machines = ['mill', 'train', 'garden'] as const;
export type Machine = (typeof machines)[number];
export const stations = [...machines, ...parts] as const;
export type Station = (typeof stations)[number];

export interface Yard {
  lights?: LightTrail;
  position?: { x: number; z: number };
  nextBed?: number;
  seeds?: number;
  at: Station;
  dusk?: boolean;
  layout?: Station[];
  trail?: Trail;
  projects?: FactoryProjects;
  guide?: Machine;
  cargo?: Part;
  installed: Record<Machine, Part[]>;
  colours: Record<Machine, number>;
  paused: Machine[];
  order?: 'packed' | 'delivered' | 'grown';
  border?: Partial<Record<number, Plant>>;
}

export function freshYard(): Yard {
  return {
    at: 'bolt',
    installed: { mill: [], train: [], garden: [] },
    colours: { mill: 2, train: 0, garden: 1 },
    paused: [],
  };
}

export function yardState(value?: Yard): Yard {
  if (
    !value ||
    !stations.includes(value.at) ||
    (value.cargo !== undefined && !parts.includes(value.cargo)) ||
    !Array.isArray(value.paused) ||
    !value.paused.every((m) => machines.includes(m))
  )
    return freshYard();
  for (const m of machines) {
    const fitted = value.installed?.[m];
    const paint = value.colours?.[m];
    if (
      !Array.isArray(fitted) ||
      fitted.length !== new Set(fitted).size ||
      !fitted.every((p) => parts.includes(p)) ||
      !Number.isInteger(paint) ||
      paint < 0 ||
      paint > 3
    )
      return freshYard();
  }
  if (value.order !== undefined && !['packed', 'delivered', 'grown'].includes(value.order))
    return freshYard();
  if (
    value.border &&
    Object.entries(value.border).some(([id, kind]) => !/^[0-5]$/.test(id) || !kind || !plants.includes(kind))
  )
    return freshYard();
  if (value.lights !== undefined && !validTrail(value.lights)) value = { ...value, lights: undefined };
  if(value.seeds!==undefined&&(!Number.isSafeInteger(value.seeds)||value.seeds<0))value={...value,seeds:undefined};
  if (value.projects !== undefined) value = { ...value, projects: projectsState(value.projects) };
  if (value.guide !== undefined && !machines.includes(value.guide)) value = { ...value, guide: undefined };
  if (value.layout !== undefined && yardStations(value) !== value.layout) {
    const recovered = { ...value };
    delete recovered.layout;
    return recovered;
  }
  return value;
}

// Spares are freely reusable. Sorting a tray gives a direct delivery shortcut,
// and never consumes another keeper's stock or awards evidence for driving.
export function collect(yard: Yard, part: Part): Yard {
  return { ...yard, position: undefined, at: part, cargo: part };
}

export function fit(yard: Yard, machine: Machine): Yard {
  const { cargo, installed } = yard;
  if (yard.at !== machine || !cargo || installed[machine].includes(cargo)) return yard;
  return {
    ...yard,
    cargo: undefined,
    installed: { ...installed, [machine]: [...installed[machine], cargo] },
  };
}

export function toggleMachine(yard: Yard, machine: Machine): Yard {
  if (yard.at !== machine || yard.installed[machine].length !== parts.length) return yard;
  const paused = yard.paused.includes(machine)
    ? yard.paused.filter((m) => m !== machine)
    : [...yard.paused, machine];
  return { ...yard, paused };
}

// Each delivery is a single saved transition. The railway can wait indefinitely
// while a keeper experiments with other machines or switches to the workshop.
export type Plant = 'flowers' | 'blossom' | 'pine';
export const plants: Plant[] = ['flowers', 'blossom', 'pine'];
export const beds = 6;
export function produce(yard: Yard): Yard {
  const at = machines.find((m) => m === yard.at);
  if (!at || yard.installed[at].length !== parts.length || yard.paused.includes(at)) return yard;
  if (at === 'mill' && !yard.order) return { ...yard, order: 'packed' };
  if (at === 'train' && yard.order === 'packed') return { ...yard, order: 'delivered' };
  if (at === 'garden' && yard.order === 'delivered') return { ...yard, order: 'grown' };
  return yard;
}
export function plant(yard: Yard, index: number, kind: Plant): Yard {
  if (
    yard.order !== 'grown' ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= beds ||
    !plants.includes(kind)
  )
    return yard;
  return { ...yard, order: undefined, border: { ...yard.border, [index]: kind } };
}

// Machines and stores use different foundations. A layout is only a permutation
// of the two rows, so changing it never moves progress between machines.
export function yardStations(yard: Yard): readonly Station[] {
  const { layout } = yard;
  if (!Array.isArray(layout) || layout.length !== stations.length) return stations;
  return stations.every((s, i) => Math.floor(layout.indexOf(s) / 3) === Math.floor(i / 3))
    ? layout
    : stations;
}

export function swapStations(yard: Yard, a: Station, b: Station): Yard {
  const layout = [...yardStations(yard)];
  const i = layout.indexOf(a),
    j = layout.indexOf(b);
  if (i < 0 || j < 0 || i === j || Math.floor(i / 3) !== Math.floor(j / 3)) return yard;
  layout[i] = b;
  layout[j] = a;
  return { ...yard, layout };
}
