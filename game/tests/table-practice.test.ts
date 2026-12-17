import { describe, expect, it } from 'vitest';
import { createSessionDirector } from '@core/session/director';
import { nextPracticeFact } from '@core/scheduler/tablePractice';
import { initItemState } from '@core/scheduler/stability';
import type { ItemState } from '@core/types';
import { referencesFor } from '@app/shell/parent/curriculumReference';
import { stockedStallNote } from '@content/eggStall';

const morning = () => createSessionDirector().startDay('keeper');

function reviewed(id: string, now: number) {
  return {...initItemState({profileId:'keeper', cueItemId:id + '#story', familyId:id, atomId:id, difficultyDefault:0.3}),
    lastScoredReviewAt:now, nextDueAt:now + 1000};
}

describe('personal table practice', () => {
  it('reaches eleven products and eleven ordered quotients in every table across visits, never a 1× fact', () => {
    for (let table = 2; table <= 12; table++) {
      const items = new Map<string,ItemState>();
      for (let i = 0; i < 22; i++) {
        const id = nextPracticeFact(table, morning(), items, i)!;
        expect(items.has(id + '#story')).toBe(false);
        expect(id).not.toMatch(/^mult\.fact\.1x|by1$/);
        items.set(id + '#story', reviewed(id, i));
      }
      for (let factor = 2; factor <= 12; factor++) {
        expect(items.has('mult.fact.' + Math.min(table,factor) + 'x' + Math.max(table,factor) + '#story')).toBe(true);
        expect(items.has('div.fact.' + table * factor + 'by' + table + '#story')).toBe(true);
      }
    }
  });
  it('rests after a decline, leaves intervening chores and caps focused work per morning', () => {
    const day = morning();
    const items = new Map<string,ItemState>();
    for (const bad of [0, 1, 13, NaN, 1.5, null]) expect(nextPracticeFact(bad,day,items,2)).toBeNull();
    expect(nextPracticeFact(7, {...day,restTablePractice:true},items,2)).toBeNull();
    expect(nextPracticeFact(7, {...day,tableFacts:['a','b','c']},items,2)).toBeNull();
    day.chores[0]!.status = 'done';
    expect(nextPracticeFact(7,day,items,2)).toBeNull();
  });
  it('prefers an overdue question and avoids same-day repeats and items in teaching mode', () => {
    const day = morning();
    const r = {...reviewed('div.fact.42by7',0),nextDueAt:1};
    const items = new Map([[r.cueItemId,r]]);
    expect(nextPracticeFact(7,day,items,5)).toBe(r.atomId);
    expect(nextPracticeFact(7,{...day,tableFacts:[r.atomId]},items,5)).not.toBe(r.atomId);
    r.teachingMode = true;
    expect(nextPracticeFact(7,day,items,5)).not.toBe(r.atomId);
  });
});

it('guides a stocked stall through morning care, opening, a closed gate and the next day', () => {
  const day = morning();
  expect(stockedStallNote(day)).toBe('project.readyCare');
  for (const task of day.chores) task.status = 'done';
  expect(stockedStallNote(day)).toBe('project.readyGate');
  expect(stockedStallNote({...day,phase:'gatesOpen',gateOpen:true})).toBe('project.readyVisitor');
  expect(stockedStallNote({...day,phase:'gatesOpen',gateOpen:false})).toBe('project.readyReopen');
  expect(stockedStallNote({...day,phase:'settlement',gateOpen:true})).toBe('project.readyTomorrow');
  expect(stockedStallNote({...day,phase:'dayComplete'})).toBe('project.readyTomorrow');
});

it('maps each chosen practice set to the relevant England arithmetic objectives', () => {
  for (const set of ['bonds-5','bonds-10','bonds-20'] as const)
    expect(referencesFor(set).map(r=>r.year)).toEqual([1,2]);
  for (const table of [2,5,10]) expect(referencesFor(table).map(r=>r.year)).toEqual([2,4]);
  for (const table of [3,4,8]) expect(referencesFor(table).map(r=>r.year)).toEqual([3,4]);
  for (const table of [1,6,7,9,11,12]) expect(referencesFor(table).map(r=>r.year)).toEqual([4]);
});
