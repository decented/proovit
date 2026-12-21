import { parts, type Machine, type Yard } from './factoryYard';

export const paradeColours = [0, 1, 2, 3] as const;
export type ParadeColour = (typeof paradeColours)[number];
export const paradeMotions = ['wave', 'pairs', 'all'] as const;
export type ParadeMotion = (typeof paradeMotions)[number];

export interface ParadeDesign {
  lamps: ParadeColour[];
  motion: ParadeMotion;
}

export const bandInstruments = ['drum', 'bell', 'chime'] as const;
export type BandInstrument = (typeof bandInstruments)[number];
export const bandBeats = [0, 1, 2, 3] as const; // 3 is a rest.
export type BandBeat = (typeof bandBeats)[number];

export interface BandDesign {
  instruments: BandInstrument[];
  beats: BandBeat[];
}

interface Project<Design> {
  draft: Design;
  stage: 0 | 1;
  installed?: Design;
}

export type ProjectName = 'parade' | 'band';
export interface FactoryProjects {
  parade: Project<ParadeDesign>;
  band: Project<BandDesign>;
  open: ProjectName;
}

const newParade = (): ParadeDesign => ({ lamps: [0, 1, 0, 1, 0, 1], motion: 'wave' });
const newBand = (): BandDesign => ({ instruments: ['drum', 'bell', 'chime'], beats: [0, 1, 0, 2] });

function validSequence<T>(sequence: unknown, size: number, choices: readonly T[]): sequence is T[] {
  return (
    Array.isArray(sequence) &&
    sequence.length === size &&
    [...sequence].every((item) => choices.includes(item))
  );
}

function paradeDesign(value?: ParadeDesign): ParadeDesign | undefined {
  if (value && validSequence(value.lamps, 6, paradeColours) && paradeMotions.includes(value.motion)) {
    return { lamps: [...value.lamps], motion: value.motion };
  }
}

function bandDesign(value?: BandDesign): BandDesign | undefined {
  if (
    value &&
    validSequence(value.instruments, 3, bandInstruments) &&
    validSequence(value.beats, 4, bandBeats)
  ) {
    return { instruments: [...value.instruments], beats: [...value.beats] };
  }
}

/** Keep each valid draft and installation independently, even in an older or partial save. */
export function projectsState(input?: FactoryProjects): FactoryProjects {
  const parade = paradeDesign(input?.parade?.installed);
  const band = bandDesign(input?.band?.installed);
  return {
    open: input?.open === 'band' ? 'band' : 'parade',
    parade: {
      draft: paradeDesign(input?.parade?.draft) ?? paradeDesign(parade) ?? newParade(),
      stage: input?.parade?.stage === 1 ? 1 : 0,
      installed: parade,
    },
    band: {
      draft: bandDesign(input?.band?.draft) ?? bandDesign(band) ?? newBand(),
      stage: input?.band?.stage === 1 ? 1 : 0,
      installed: band,
    },
  };
}

export function hasNewDesign(state: FactoryProjects, project: ProjectName): boolean {
  const { draft, installed } = state[project];
  return !installed || JSON.stringify(draft) !== JSON.stringify(installed);
}

export function projectStation(state: FactoryProjects, project: ProjectName): Machine {
  if (project === 'parade') return state.parade.stage === 0 ? 'mill' : 'train';
  return state.band.stage === 0 ? 'train' : 'garden';
}

export function machineReady(yard: Yard, machine: Machine): boolean {
  return parts.every((part) => yard.installed[machine].includes(part)) && !yard.paused.includes(machine);
}

/** Each delivery uses generic supplies, so the design can change while they are in transit. */
export function advanceProject(yard: Yard, state: FactoryProjects, project: ProjectName): FactoryProjects {
  const station = projectStation(state, project);
  if (yard.at !== station || !machineReady(yard, station)) return state;
  if (state[project].stage === 0 && !hasNewDesign(state, project)) return state;
  if (project === 'parade') {
    const next =
      state.parade.stage === 0
        ? { ...state.parade, stage: 1 as const }
        : { ...state.parade, stage: 0 as const, installed: paradeDesign(state.parade.draft) };
    return { ...state, parade: next };
  }
  const next =
    state.band.stage === 0
      ? { ...state.band, stage: 1 as const }
      : { ...state.band, stage: 0 as const, installed: bandDesign(state.band.draft) };
  return { ...state, band: next };
}

export function paradeFrames(motion: ParadeMotion): number {
  return motion === 'wave' ? 6 : motion === 'pairs' ? 3 : 2;
}

/** One frame of the child's three possible lighting circuits. */
export function paradeFrame(motion: ParadeMotion, beat: number): boolean[] {
  const frame = beat % paradeFrames(motion);
  return Array.from({ length: 6 }, (_, i) => {
    if (motion === 'wave') return i === frame;
    if (motion === 'pairs') return Math.floor(i / 2) === frame;
    return frame === 0;
  });
}
