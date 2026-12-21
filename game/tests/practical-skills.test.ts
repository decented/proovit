import { describe, it, expect } from 'vitest';
import {
  observe,
  challenge,
  skillBaseline,
  skillState,
  skills,
  type SkillState,
} from '@core/session/practicalSkills';
import type { ItemState } from '@core/types';
import {
  startVillageOrder,
  nextVillageOrder,
  villageState,
  villageOrder,
  villageProject,
  villagePattern,
} from '@core/session/village';

const practice = (state: SkillState, ...results: Parameters<typeof observe>[1][]) =>
  results.reduce(observe, state);
describe('keeper practice across places', () => {
  it('transfers only matching facts and leaves existing items untouched', () => {
    const items = [2, 3, 4].map(
      (i) =>
        ({ atomId: 'mult.fact.5.' + i, masteryState: 'secure', recentOutcomes: [] }) as unknown as ItemState,
    );
    const previous = structuredClone(items);
    for (const skill of skills) expect(skillBaseline(skill, items)).toBe(skill === 'groups' ? 3 : 1);
    expect(items).toEqual(previous);
  });
  it.each(skills)(
    'keeps %s steady after one slip, scaffolds, then rewards two independent solutions',
    (skill) => {
      const base = skillState(undefined, skill, 2);
      const first = observe(base, 'miss');
      expect(challenge(first)).toEqual({ level: 2, help: true });
      expect(observe(first, 'hint')).toEqual(first);
      const eased = practice(first, 'miss', 'miss', 'miss', 'success');
      expect(challenge(eased)).toEqual({ level: 1, help: true });
      const saved = skillState(JSON.parse(JSON.stringify({ [skill]: eased })), skill, 2);
      expect(saved).toEqual(eased);
      expect(challenge(observe(saved, 'success'))).toEqual({ level: 1, help: false });
      expect(practice(saved, 'success', 'success').level).toBe(2);
      expect(practice(saved, 'success', 'success', 'success', 'success').level).toBe(3);
      expect(skillState(undefined, skill, 1).successes).toBe(0);
    },
  );
  it('counts a repeated clue once and keeps assisted completions out of a streak', () => {
    const start = skillState(undefined, 'length', 2);
    expect(practice(start, 'hint', 'hint', 'hint', 'success').level).toBe(2);
    expect(practice(start, 'success', 'hint', 'success', 'success').level).toBe(2);
  });
  it('adapts the next village request without changing the finished flower beds', () => {
    const v = villageState({
      displays: { parts: 0, seeds: 0, produce: 0 },
      projects: { seeds: { round: 0, prepared: 2, allocation: [3, 3], done: true } },
    });
    const orders = ([1, 3] as const).map((level) => {
      const next = villageState(nextVillageOrder(v, 'seeds', level));
      expect(villagePattern(next)).toEqual(villagePattern(v));
      return villageOrder('seeds', villageProject(next, 'seeds')).total;
    });
    expect(orders[0]!).toBeLessThan(orders[1]!);
  });
});

it('borrows an established ability for a fresh village order without replacing one in progress', () => {
  const first = startVillageOrder(villageState(), 'seeds', 3);
  const project = villageProject(first, 'seeds');
  expect(villageOrder('seeds', project).total).toBe(12);
  expect(startVillageOrder(first, 'seeds', 1)).toBe(first);
});
