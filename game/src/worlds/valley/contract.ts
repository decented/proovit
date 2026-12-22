import type { Skill, Challenge, PracticeResult } from '@core/session/practicalSkills';
import type { Group } from 'three';

export const newPlaces = ['builders-yard', 'wildwood', 'power-planet', 'moon-base'] as const;
export type Place = (typeof newPlaces)[number];
export type ProjectSave = { data: unknown; gifts: number; jobs: number };
// Older places retain their own controllers and existing saves. Additional
// projects live beside those saves, without putting a second place on the map.
export type ProjectPlace = Place | 'farm' | 'factory' | 'depot' | 'village';
export type ValleySave = Partial<Record<ProjectPlace, ProjectSave>>;

// The shared player supplies the character, scenery lights, camera, pointer and keyboard,
// pressed/focus feedback, animated approach, storage, navigation and accessible action list.
export interface Action {
  id: string;
  label: string;
  // The whole object can be tapped. A small caption appears on the main points of interest.
  object?: Group;
  // A second model that takes the same tap as `object`.
  hit?: Group;
  pin?: boolean;
  pinHeight?: number;
  // Aim the leader line this far above the object's origin, without moving the label.
  pinLeaderHeight?: number;
  pinBelow?: boolean;
  // 'instant' for small direct manipulations. Otherwise walk to the object before acting.
  instant?: boolean;
  // Stand beside small objects that the keeper would otherwise hide.
  approachX?: number;
  selected?: boolean;
  disabled?: boolean;
  run(): void;
}

export type Outcome = { check?: import('@core/session/practicalEvidence').PracticalCheck; jobs?: number; gifts?: number; skill?: Skill; result?: PracticeResult };
export interface PlaceContext {
  saved: unknown;
  gifts: Partial<Record<Place, number>>;
  challenge(skill: Skill,context?:string): Challenge;
  reduced: boolean;
  // Persist the full JSON-compatible snapshot, then redraw. Counts are increments, not totals.
  change(data: unknown, outcome?: Outcome): void;
  // Redraw without saving, e.g. for a camera or activity change.
  redraw(): void;
}
export interface PlaceFrame {
  // Terrain owned by the destination. Y up, X right, Z towards player. Ground y=0.
  // Overview fits width 22, depth 16 centred at origin. Add a ground filling at least 70x70.
  scene: Group;
  // Visible labelled hotspots + equivalents for direct objects. Aim <=4 pins in overview.
  actions: Action[];
  // Small row of contextual buttons, e.g. selected piece, undo, test, finish.
  tools?: Action[];
  // Persistent one- or two-line goal/feedback. Include quantities also as text for accessibility.
  message: string;
  // Optional focus for close work, [x,z, visible width, visible ground depth].
  focus?: [number, number, number, number];
  /** Enable the angled, zoomable camera on a focused non-project scene. */
  workCamera?: boolean;
  workPitch?: number;
  /** Reserve caption space so feedback does not move a row under the player's finger. */
  stableRows?: boolean;
  // On a free ride the camera can move in, then ease back to the work area.
  ride?: { subject: Group; seconds: number; width: number };
  spaceSuit?: boolean;
  invitation?: string;
  // Optional equipment travelling with the player in the same scene.
  vehicle?: Group;
  carried?: Group;
  canMove?(x: number, z: number): boolean;
  walkTo?: [number, number];
  keeperAt?: [number, number];
  // Optional readable name of the current job.
  job?: string;
  // Only requested for normal motion. Update existing meshes, no allocation per frame.
  animate?(seconds: number): void;
}
export type PlaceGame = (ctx: PlaceContext) => () => PlaceFrame;

export const placeNames: Record<Place, string> = {
  'builders-yard': 'Builder’s Yard',
  wildwood: 'Wildwood',
  'power-planet': 'Power Planet',
  'moon-base': 'Moon Base',
};
export const projectNames: Record<ProjectPlace,string>={
 ...placeNames,farm:'Little Acres',factory:'Robot Factory',depot:'The Railway',village:'Village Centre'
};
export function projectOf(save: ValleySave | undefined, place: ProjectPlace): ProjectSave {
  const entry = save?.[place];
  const positive = (value: number | undefined) => (Number.isSafeInteger(value) && value! > 0 ? value! : 0);
  return { data: entry?.data, gifts: positive(entry?.gifts), jobs: positive(entry?.jobs) };
}

export const placeDetails = {
  'builders-yard': ['gear', '#95542d', 'Measure a bridge, balance a crane or build a raft.'],
  wildwood: ['flower', '#316037', 'Follow fox tracks, put up nests or fill the pond.'],
  'power-planet': ['sun', '#366089', 'Bring power to the fair and save energy for night.'],
  'moon-base': ['star', '#5a5181', 'Launch a rocket, grow crops and drive the rover.'],
} as const;
