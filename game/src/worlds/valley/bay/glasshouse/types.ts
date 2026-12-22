import type { PlaceFrame } from '../../contract';
import type { Skill } from '@core/session/practicalSkills';

export type Plan = Record<string, number>;
export type Check = {
  reasoning?: boolean;
  decisions?: Partial<Record<Skill, number[]>>;
  ok: boolean;
  feedback: string;
  skills: Partial<Record<Skill, boolean>>;
};
export interface Bench {
  plan: Plan;
  round: number;
  level: number;
  direct: boolean;
  tested: boolean;
  helped: boolean;
  // True only after the player asks for a clue. helped is also true after a miss.
  requested?: boolean;
  complete: boolean;
  // Last selected free use, 0 before use. Increment on repeated use.
  use: number;
  plays: number;
  edit(patch: Plan, tool?: string): void;
  // Optional free-play inventory is separate from the assessed plan.
  supplies?: Plan;
  play(use: 1 | 2, supplies?: Plan): void;
}
export interface Brief {
  title: string;
  discloses?: boolean;
  // For single-answer tasks, avoid a coincident answer at a level boundary.
  varyOnPromotion?: boolean;
  skill: Skill;
  // Extra inputs added after an earlier saved version. Existing plans may omit them.
  optionalFields?: Plan;
  initial(round: number, level: number): Plan;
  check(plan: Plan, round: number, level: number): Check;
  hint(bench: Bench): string;
  frame(bench: Bench): PlaceFrame;
}
