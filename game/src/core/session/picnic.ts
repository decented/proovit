import type { GameDayState, HintEvent } from '../types';

/** The neighbours supply these baskets. A picnic never takes stock or changes the farm day. */
export const picnicDishes = [
  { fraction: 'half', fruit: 'apples', item: 'apple', numerator: 1, denominator: 2, quantities: [8, 10, 6, 12] },
  { fraction: 'quarter', fruit: 'strawberries', item: 'strawberry', numerator: 1, denominator: 4, quantities: [12, 8, 16, 4] },
  { fraction: 'three-quarters', fruit: 'plums', item: 'plum', numerator: 3, denominator: 4, quantities: [8, 16, 12, 4] },
] as const;
export type PicnicFruit = (typeof picnicDishes)[number]['fruit'];
export type PicnicCloth = 'blue' | 'yellow';

/** One current basket. Store the first attempt and any help across exits too. */
export interface PicnicDraft {
  input: string;
  plates: number[];
  usedPlates: boolean;
  keyboard: boolean;
  tapped: boolean;
  misses: number;
  firstWrong: number | null;
  hints: HintEvent[];
  replays: number;
  undos: number;
}

export interface PicnicProject {
  round: number;
  cloth: PicnicCloth;
  served: number;
  /** Absent between dishes and after the last one. */
  draft?: PicnicDraft;
}

export function canHostPicnic(day: GameDayState): boolean {
  return day.dayNumber > 1 || (day.chores.length > 0 && day.chores.every((job) => job.status === 'done'));
}

export function picnicDish(round: number, index: number) {
  const dish = picnicDishes[index]!;
  const quantity = dish.quantities[(round - 1) % dish.quantities.length]!;
  const perPlate = quantity / dish.denominator;
  const portion = perPlate * dish.numerator;
  return { ...dish, quantity, perPlate, portion, left: quantity - portion };
}

export function nextDish(project: PicnicProject): PicnicProject {
  if (project.draft || project.served >= picnicDishes.length) return project;
  return { ...project, draft: {
    input: '', plates: [], usedPlates: false, keyboard: false, tapped: false,
    misses: 0, firstWrong: null, hints: [], replays: 0, undos: 0,
  } };
}

export function startPicnic(cloth: PicnicCloth, previous?: PicnicProject): PicnicProject {
  return nextDish({ round: (previous?.round ?? 0) + 1, cloth, served: 0 });
}

/** One plate always stands for one whole equal part of this basket. A typed
 * amount replaces the selection, leaving no contradictory highlighted set. */
export function selectPlate(project: PicnicProject, index: number): PicnicDraft {
  const draft = project.draft!;
  const dish = picnicDish(project.round, project.served);
  if (!Number.isInteger(index) || index < 0 || index >= dish.denominator) return draft;
  const undo = draft.plates.includes(index);
  const plates = undo ? draft.plates.filter((i) => i !== index) : [...draft.plates, index];
  return {
    ...draft, plates, usedPlates: true, undos: draft.undos + Number(undo),
    input: plates.length ? String(plates.length * dish.perPlate) : '',
  };
}

export function picnicHelp(draft: PicnicDraft, atMs: number, requested: boolean): PicnicDraft {
  if (draft.hints.length >= 2) return draft;
  const hint = draft.hints.length === 0
    ? { stage: 3, kind: 'equal-plates', requested, atMs }
    : { stage: 6, kind: 'worked-portion', requested, atMs };
  return { ...draft, hints: [...draft.hints, hint] };
}

/** Reject empty, fractional and negative entries without grading a slip. */
export function assessPicnic(project: PicnicProject, atMs: number): { ready: boolean; next: PicnicProject } | null {
  const { draft, served, round, cloth } = project;
  if (!draft || served >= picnicDishes.length || !/^\d{1,2}$/.test(draft.input)) return null;
  const amount = Number(draft.input);
  if (amount === picnicDish(round, served).portion) {
    return { ready: true, next: { round, cloth, served: served + 1 } };
  }
  const misses = draft.misses + 1;
  const retry = { ...draft, misses, firstWrong: draft.firstWrong ?? amount };
  return { ready: false, next: { ...project, draft: misses >= 2 ? picnicHelp(retry, atMs, false) : retry } };
}
