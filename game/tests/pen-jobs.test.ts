import { describe, expect, it } from 'vitest';
import type { ChoreState } from '@core/types';
import { penJobs, penMood, petGate, withPenMoods } from '@core/session/penJobs';

const chore = (choreId: ChoreState['choreId'], habitat: string, status: ChoreState['status'] = 'available'): ChoreState =>
  ({ choreId, habitat, status, invitationsShown: 0 });

const goatPen = [chore('feeding', 'goat-pen'), chore('water', 'goat-pen'), chore('mucking-out', 'goat-pen')];
const finish = (chores: ChoreState[], n: number) => chores.map((c, i) => (i < n ? { ...c, status: 'done' as const } : c));

describe('petting waits for the pen\'s jobs', () => {
  it('offers the next job for the pen until every job is done', () => {
    const others = [chore('feeding', 'rabbit-run')];
    let chores = [...goatPen, ...others];
    expect(petGate('morning', chores, 'goat-pen')).toEqual({ ok: false, next: goatPen[0] });
    chores = [...finish(goatPen, 1), ...others];
    expect(petGate('morning', chores, 'goat-pen')).toMatchObject({ ok: false, next: { choreId: 'water' } });
    // A job in progress is still a job to do.
    chores = [...finish(goatPen, 2).map((c, i) => (i === 2 ? { ...c, status: 'inProgress' as const } : c)), ...others];
    expect(petGate('morning', chores, 'goat-pen')).toMatchObject({ ok: false, next: { choreId: 'mucking-out' } });
    // Another pen's jobs never hold this one back.
    chores = [...finish(goatPen, 3), ...others];
    expect(petGate('morning', chores, 'goat-pen')).toEqual({ ok: true });
  });

  it('lets every animal be petted once the gates open, whatever was skipped', () => {
    for (const phase of ['gatesOpen', 'settlement', 'spendSave', 'dayComplete'] as const) {
      expect(petGate(phase, goatPen, 'goat-pen')).toEqual({ ok: true });
    }
  });

  it('counts a pen with no jobs today as done', () => {
    expect(petGate('morning', goatPen, 'guinea-garden')).toEqual({ ok: true });
    expect(penJobs(goatPen, 'guinea-garden')).toEqual({ done: 0, total: 0, next: null });
  });
});

describe('a pen\'s mood follows its jobs', () => {
  it('lifts one even step per finished job, from mopey to cheerful', () => {
    const steps = [0, 1, 2, 3].map((n) => penMood('morning', finish(goatPen, n), 'goat-pen'));
    expect(steps.map((s) => s.mood)).toEqual(['mopey', 'perking', 'perking', 'cheerful']);
    expect(steps.map((s) => s.lift)).toEqual([0, 1 / 3, 2 / 3, 1]);
  });

  it('is cheerful outside the morning and for a pen with no jobs', () => {
    expect(penMood('gatesOpen', goatPen, 'goat-pen')).toEqual({ mood: 'cheerful', lift: 1 });
    expect(penMood('morning', goatPen, 'duck-pond')).toEqual({ mood: 'cheerful', lift: 1 });
  });

  it('writes the mood into the save\'s own field, and leaves an unchanged save alone', () => {
    const habitatOf = (s: string) => ({ goat: 'goat-pen', rabbit: 'rabbit-run' } as Record<string, string>)[s];
    // An old save's moods ('content', 'happy') are simply replaced.
    const animals = [
      { animalId: 'goat-0', speciesId: 'goat', mood: 'content' },
      { animalId: 'rabbit-0', speciesId: 'rabbit', mood: 'happy' },
      { animalId: 'odd-0', speciesId: 'unicorn', mood: 'content' },
    ];
    const chores = [...finish(goatPen, 1), chore('feeding', 'rabbit-run')];
    const moody = withPenMoods(animals, 'morning', chores, habitatOf);
    expect(moody.map((a) => a.mood)).toEqual(['perking', 'mopey', 'content']);
    expect(withPenMoods(moody, 'morning', chores, habitatOf)).toBe(moody);
    expect(withPenMoods(moody, 'gatesOpen', chores, habitatOf).map((a) => a.mood)).toEqual(['cheerful', 'cheerful', 'content']);
  });
});
