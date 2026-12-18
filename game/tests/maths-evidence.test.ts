/**
 * N-81: the evidence a job records is the maths the job asked for.
 *
 * The two maths reviews found jobs whose records said more than the child
 * had shown: a basket job that asked "how many buckets?" credited sharing,
 * a tray job asked for full crates and recorded 504, "rows of three" took
 * three rows of two, and the till's own totalling question never
 * validated. Each case below was a failing test before its fix.
 */

import { describe, expect, it } from 'vitest';
import type { AtomId, SettlementState, TaskIntent, TaskInstance } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import { createRng } from '@core/rng';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { templateServesAtom } from '@core/generator/authoring';
import { solve } from '@core/generator/solver';
import { isOneEachDivision, matchesRequestedFact } from '@core/generator/deliveredFact';
import { buildSettlement } from '@core/economy/settlement';
import { buildSettlementSlotTask, buildTakingsTemplate } from '@core/economy/settlementTask';
import { animalRegistry } from '@content/animals';
import { atoms } from '@content/atoms';
import { templates } from '@content/templates';
import { currencies } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';
import { catalogue } from '@content/strings';
import { retryClue } from '@ui/minigames/shared/retry-clue';
import { TrayTensModel } from '@ui/minigames/models/tray-tens-model';
import { ArrayBuilderModel } from '@ui/minigames/models/array-builder-model';
import { arraySetup } from '@ui/minigames/shared/task-config';

const currencyRegistry = Object.fromEntries(currencies.map((c) => [c.code, c]));
const resolveString = (k: string): string => catalogue[k]?.text ?? k;
const generator = (): DeterministicTaskGenerator => new DeterministicTaskGenerator({
  templates, animals: animalRegistry, currencies: currencyRegistry, wholesaler: wholesalerItems, resolveString,
}, 'test');

/** A grown farm: herds of two or more, so every sharing story can be told. */
const HERD: Record<string, number> = { goat: 3, rabbit: 2, chicken: 4, 'guinea-pig': 2, sheep: 3, duck: 2 };
const grownAnimals = Object.entries(HERD).flatMap(([speciesId, n]) =>
  Array.from({ length: n }, (_, i) => ({ speciesId, name: `${speciesId}-${i}` })));
const world = (locationId: string | null): WorldSnapshot => ({
  animals: grownAnimals, unlockedSpecies: Object.keys(HERD), supplies: {}, currencyCode: 'GBP', locationId,
});
const PLACES: { chore: string; habitat: string | null }[] = [
  { chore: 'egg-collection', habitat: 'chicken-coop' },
  { chore: 'feeding', habitat: 'goat-pen' },
  { chore: 'water', habitat: 'rabbit-run' },
  { chore: 'mucking-out', habitat: 'goat-pen' },
  { chore: 'feeding', habitat: 'sheep-meadow' },
  { chore: 'water', habitat: 'guinea-garden' },
];

function intentFor(atomId: string, i = 0): TaskIntent {
  return {
    cueItemId: `${atomId}#story`, atomId: atomId as AtomId, familyId: atoms.find((a) => a.id === atomId)?.factFamilyId ?? `fam.${atomId}`,
    promptForm: 'story', targetRepresentation: i % 2 ? 'pictorial' : 'neutral-manipulative', stage: 'M1',
    purpose: 'due', schedulerReason: 'test', selectionReasonCodes: [], predictedRecall: null,
    previousIntervalSeconds: null, contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
  };
}

/** Every job the generator gives for an atom across places and seeds. */
function jobsFor(atomId: string, seeds = 30): TaskInstance[] {
  const out: TaskInstance[] = [];
  for (const place of PLACES) {
    for (let i = 0; i < seeds; i++) {
      out.push(generator().generate({
        profileId: 'p-ev', intent: intentFor(atomId, i), scaffold: 'A', recentContextFamilies: [],
        world: world(place.habitat), rng: createRng(`ev-${atomId}-${place.habitat}-${place.chore}-${i}`),
        scenarioTag: place.chore as never,
      }));
    }
  }
  return out;
}

const SHARE_SLOTS = ['amountEach', 'perGroup'];
const GROUP_SLOTS = ['groupCount', 'groups', 'jumps', 'trips'];
const isDivision = (t: Pick<TaskInstance, 'canonicalExpression'>): boolean => /^\d+ \/ \d+$/.test(t.canonicalExpression);

// ---------------------------------------------------------------------------
// 1. Sharing and grouping are credited only for the question that was asked
// ---------------------------------------------------------------------------

describe('1. sharing is credited for "how many in each", grouping for "how many groups"', () => {
  it('every sharing job asks how many each get, and every grouping job how many groups, over many places and seeds', () => {
    for (const [atom, slots] of [['div.concept.sharing', SHARE_SLOTS], ['div.concept.grouping', GROUP_SLOTS]] as const) {
      const jobs = jobsFor(atom);
      const wrong = jobs.filter((j) => !isDivision(j) || !slots.includes(j.unknownSlot));
      expect(wrong.map((j) => `${j.templateId} ${j.unknownSlot} ${j.canonicalExpression}`), `${atom}: ${wrong.length} of ${jobs.length}`).toEqual([]);
    }
  });

  it('every curated fallback of a template that serves a division concept asks that concept', () => {
    for (const [atom, slots] of [['div.concept.sharing', SHARE_SLOTS], ['div.concept.grouping', GROUP_SLOTS]] as const) {
      for (const t of templates.filter((x) => x.status === 'live' && templateServesAtom(x, atom))) {
        for (let i = 0; i < t.curatedFallbacks.length; i++) {
          const inst = generator().buildFromFallback(t, i, intentFor(atom), world(null));
          if (!inst) continue;
          expect(slots.includes(inst.unknownSlot) && isDivision(inst), `${atom} ${t.templateId}#${i} ${inst.unknownSlot}`).toBe(true);
        }
      }
    }
  });

  it('a job that asks the product or the other division is never a match for a division concept', () => {
    const q = (unknownSlot: string, canonicalExpression: string, divisionSemantics?: 'sharing' | 'grouping') => {
      const [a, op, b] = canonicalExpression.split(' ');
      const canonicalAnswer = op === '/' ? Number(a) / Number(b) : Number(a) * Number(b);
      return { unknownSlot, canonicalExpression, canonicalAnswer, ...(divisionSemantics ? { divisionSemantics } : {}) };
    };
    expect(matchesRequestedFact(q('total', '4 * 3', 'sharing'), 'div.concept.sharing')).toBe(false);
    expect(matchesRequestedFact(q('groups', '12 / 3'), 'div.concept.sharing')).toBe(false);
    expect(matchesRequestedFact(q('perGroup', '12 / 4'), 'div.concept.grouping')).toBe(false);
    expect(matchesRequestedFact(q('perGroup', '12 / 4'), 'div.concept.sharing')).toBe(true);
    expect(matchesRequestedFact(q('groupCount', '12 / 4', 'grouping'), 'div.concept.grouping')).toBe(true);
  });

  it('a sharing job comes out at more than one each wherever the herd allows it', () => {
    // n ÷ n and n ÷ 1 are counting (N-60); with two or more animals there is
    // always a real share to ask instead.
    const jobs = jobsFor('div.concept.sharing', 20).filter((j) => (j.variables.animalCount ?? 2) > 1);
    expect(jobs.filter((j) => isOneEachDivision(j)).map((j) => `${j.templateId} ${j.canonicalExpression}`)).toEqual([]);
  });

  it('can still pose sharing with baskets on a one-animal farm', () => {
    const id = 'div.concept.sharing';
    const single = { ...world(null), animals: grownAnimals.filter(a => a.name.endsWith('-0')) };
    for (const { chore, habitat } of PLACES) {
      const job = generator().generate({
        profileId:'one', intent:{ ...intentFor(id), targetRepresentation:'animal-manipulative' },
        world:{ ...single, locationId:habitat }, rng:createRng(chore), scaffold:'A',
        scenarioTag:chore as never, recentContextFamilies:[], smallGroups:true,
      });
      expect(job.unknownSlot, chore).toBe('perGroup');
      expect(job.representation).toBe('neutral-manipulative');
      expect(templates.find(t => t.templateId === job.templateId)?.scenarioTags).toContain(chore);
      expect(isOneEachDivision(job)).toBe(false);
    }
    expect(matchesRequestedFact({ canonicalExpression:'6 / 1', canonicalAnswer:6, unknownSlot:'amountEach' }, id)).toBe(false);
    expect(matchesRequestedFact({ canonicalExpression:'6 / 6', canonicalAnswer:1, unknownSlot:'amountEach' }, id)).toBe(false);
  });

  it('tries another sharing story when the herd would force an immediate repeat', () => {
    // Three goats, 1–4 scoops each and groups of 2, 5 or 10 leave exactly
    // one possible ration. A basket can ask a different sharing question.
    const ask = (recentAnswers: number[]) => generator().generate({
      profileId:'three', intent:{ ...intentFor('div.concept.sharing'), targetRepresentation:'animal-manipulative' },
      world:world('goat-pen'), rng:createRng('sharing'), scaffold:'A', scenarioTag:'feeding',
      recentContextFamilies:[], recentAnswers, smallGroups:true,
    });
    expect(ask([])).toMatchObject({ templateId:'feed-share-equal', canonicalAnswer:2 });
    const second = ask([2]);
    expect(second.unknownSlot).toBe('perGroup');
    expect(second.canonicalAnswer).not.toBe(2);
    expect(matchesRequestedFact(second, 'div.concept.sharing')).toBe(true);
  });

  it('the basket jobs come as a sharing job and a grouping job, each with one unknown', () => {
    const baskets = templates.filter((t) => t.minigameId === 'basket-planner');
    expect(baskets.length).toBe(8);
    for (const t of baskets) {
      const share = t.templateId.endsWith('-share');
      expect(t.unknownSlots).toEqual([share ? 'perGroup' : 'groups']);
      expect(t.divisionSemantics).toBe(share ? 'sharing' : 'grouping');
      expect(templateServesAtom(t, share ? 'div.concept.sharing' : 'div.concept.grouping')).toBe(true);
      expect(templateServesAtom(t, share ? 'div.concept.grouping' : 'div.concept.sharing')).toBe(false);
    }
  });

  it('the retry clue shares for "how many in each" and groups for "how many groups", even with no declared meaning', () => {
    const clue = (slot: string) => retryClue({ canonicalExpression: '10 / 5', canonicalAnswer: 2, unknownSlot: slot } as never)?.key;
    expect(clue('perGroup')).toBe('minigame.clue.share');
    expect(clue('cols')).toBe('minigame.clue.share');
    expect(clue('groups')).toBe('minigame.clue.group');
    expect(clue('rows')).toBe('minigame.clue.group');
  });
});

describe('2. comparisons and remainders ask the relationship they credit', () => {
  it('asks which pan holds more, across all four chores and counting representations', () => {
    const atom = 'counting.compare.to10';
    const jobs = jobsFor(atom);
    for (const job of jobs) {
      expect(job.unknownSlot, job.templateId).toBe('moreSide');
      expect(job.minigameId).toBe('balance-scale');
      expect(Math.max(job.variables.leftCount!, job.variables.rightCount!)).toBeLessThanOrEqual(10);
      expect(matchesRequestedFact(job, atom)).toBe(true);
    }
    expect(new Set(jobs.map(job => Math.sign(job.canonicalAnswer)))).toEqual(new Set([-1, 0, 1]));
    expect(new Set(jobs.map(job => job.representation))).toEqual(new Set(['animal-manipulative','pictorial']));
    expect(matchesRequestedFact({ unknownSlot: 'total', canonicalExpression: '7', canonicalAnswer: 7 }, atom)).toBe(false);
  });

  it('asks what stays behind after making full groups, with genuine leftovers in each chore', () => {
    const atom = 'div.concept.remainder';
    const jobs = jobsFor(atom);
    const answers = new Set<number>();
    for (const job of jobs) {
      const { total, groupSize } = job.variables;
      expect(job.unknownSlot, job.templateId).toBe('remainder');
      expect(job.canonicalAnswer).toBeGreaterThan(0);
      expect(job.canonicalAnswer).toBe(total! % groupSize!);
      expect(solve(job.canonicalExpression)).toBe(job.canonicalAnswer);
      const t = templates.find(template => template.templateId === job.templateId)!;
      const replayed = generator().buildFromSeed(t, job.seed, job.intent, world(null));
      expect(replayed?.canonicalExpression).toBe(job.canonicalExpression);
      expect(replayed?.canonicalAnswer).toBe(job.canonicalAnswer);
      expect(matchesRequestedFact(job, atom)).toBe(true);
      expect(matchesRequestedFact(job, 'div.concept.grouping')).toBe(false);
      expect(job.promptSlots).not.toHaveProperty('remainder');
      expect(retryClue(job)).toMatchObject({ key: 'minigame.clue.remainder', slots: { size: groupSize } });
      answers.add(job.canonicalAnswer);
    }
    expect(answers.size).toBeGreaterThan(1);
    const serving = templates.filter(t => templateServesAtom(t, atom));
    expect(new Set(serving.flatMap(t => t.scenarioTags))).toEqual(new Set(PLACES.map(p => p.chore)));
    for (const t of serving) for (let i = 0; i < t.curatedFallbacks.length; i++) {
      const job = generator().buildFromFallback(t, i, intentFor(atom), world(null));
      expect(job, t.templateId).not.toBeNull();
      expect(matchesRequestedFact(job!, atom)).toBe(true);
    }
  });

  it('withholds remainder credit from old saves that ask for whole groups or their total', () => {
    expect(matchesRequestedFact({ unknownSlot: 'groupCount', canonicalExpression: '12 / 3', canonicalAnswer: 4 },
      'div.concept.remainder')).toBe(false);
    expect(matchesRequestedFact({ unknownSlot: 'total', canonicalExpression: '4 * 3', canonicalAnswer: 12 },
      'div.concept.remainder')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 3. Tray-tens records the quantity it asked for
// ---------------------------------------------------------------------------

describe('3. tray-tens: the packing records the number asked for', () => {
  const packed = (asked: 'trays' | 'loose') => {
    const m = new TrayTensModel({ direction: 'decompose', trays: 5, loose: 4, total: 54, maxTrays: 9, asked });
    for (let i = 0; i < 5; i++) m.adjustTrays(1);
    for (let i = 0; i < 4; i++) m.adjustLoose(1);
    return m.classifyCommit();
  };

  it('54 cups packed by hand records 5 when full crates were asked and 4 when the leftovers were', () => {
    expect(packed('trays').producedValue).toBe(5);
    expect(packed('loose').producedValue).toBe(4);
    expect(packed('trays').correct).toBe(true);
    // Both numbers stay in the snapshot.
    expect(packed('trays').snapshot).toMatchObject({ trays: 5, loose: 4 });
  });

  it('the bigger crate is sometimes the near one and sometimes the far one', () => {
    const where = new Set<string>();
    for (const place of PLACES.slice(0, 4)) {
      for (let i = 0; i < 40; i++) {
        const j = generator().generate({
          profileId: 'p-ev', intent: intentFor('place.compare.2digit', i), scaffold: 'A', recentContextFamilies: [],
          world: world(place.habitat), rng: createRng(`cmp-${place.chore}-${i}`), scenarioTag: place.chore as never,
        });
        const v = j.variables;
        expect(j.canonicalAnswer).toBe(Math.max(v.aTotal!, v.bTotal!));
        where.add(v.aTotal! > v.bTotal! ? 'near' : 'far');
      }
    }
    expect([...where].sort()).toEqual(['far', 'near']);
  });
});

// ---------------------------------------------------------------------------
// 4. "Rows of three" means rows of three
// ---------------------------------------------------------------------------

describe('4. egg array: the orientation the words fix is the one that counts', () => {
  const build = (rows: number, cols: number, orientationFixed: boolean | undefined) => {
    const m = new ArrayBuilderModel({ targetTotal: 6, targetRows: 2, targetCols: 3, gridRows: 5, gridCols: 5, ...(orientationFixed === undefined ? {} : { orientationFixed }) });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) m.setCell(r, c, true);
    return m.classifyCommit();
  };

  it('"with 3 in each row" does not take three rows of two', () => {
    expect(build(2, 3, true).correct).toBe(true);
    expect(build(3, 2, true).correct).toBe(false);
  });

  it('an array whose words fix no orientation still takes either way round', () => {
    expect(build(3, 2, false).correct).toBe(true);
    expect(build(2, 3, false).correct).toBe(true);
  });

  it('every array job the farm poses names its rows, so its orientation is fixed', () => {
    for (const t of templates.filter((x) => x.minigameId === 'array-builder')) {
      for (const slot of t.unknownSlots) {
        const inst = generator().buildFromFallback({ ...t, unknownSlots: [slot, ...t.unknownSlots.filter((s) => s !== slot)] }, 0, intentFor('mult.concept.array'), world(null));
        if (!inst) continue;
        expect(arraySetup(inst as never).orientationFixed, `${t.templateId} ${slot}`).toBe(true);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 5. The till asks about the real takings
// ---------------------------------------------------------------------------

describe('5. the grouped till totals the real takings, with the real catalogue', () => {
  const intent = { ...intentFor('money.total.grouped'), purpose: 'settlement' as const };
  const slotTask = (amounts: readonly number[], tier: 'grouped' | 'stretch' = 'grouped', yesterday: number | null = null) => {
    const settlement: SettlementState = buildSettlement(amounts, tier, yesterday);
    return {
      settlement,
      task: buildSettlementSlotTask({
        settlement, yesterdayTotalMinor: yesterday, dayNumber: 4, intent, world: world(null),
        currencies: currencyRegistry, resolveString, generatorBuild: 'test',
      }),
    };
  };

  it('two 50p payments and £1 make a valid task whose answer is what goes in the wallet', () => {
    const { settlement, task } = slotTask([50, 50, 100]);
    expect(task).not.toBeNull();
    expect(task!.canonicalAnswer).toBe(settlement.totalMinor);
    expect(task!.canonicalAnswer).toBe(200);
  });

  it('every payment group counts, carried-over coins and a fourth amount included', () => {
    // Carried coins arrive in the payments list before today's (valueBoxMinor).
    const amounts = [20, 20, 50, 100, 100, 200, 10];
    const { settlement, task } = slotTask(amounts);
    expect(settlement.groups.length).toBeGreaterThan(3);
    expect(task).not.toBeNull();
    expect(task!.canonicalAnswer).toBe(amounts.reduce((a, b) => a + b, 0));
  });

  it('asks once, against the cards: "How much is in the box altogether?"', () => {
    const { task } = slotTask([50, 50, 100]);
    expect(resolveString(task!.promptTextKey!)).toBe('How much is in the box altogether?');
    const template = buildTakingsTemplate(buildSettlement([50, 50, 100], 'grouped', null), 4)!;
    expect(template.unknownSlots).toEqual(['total']);
  });

  it('a stretch day whose total ties yesterday totals the takings instead of comparing', () => {
    const { settlement, task } = slotTask([100, 100], 'stretch', 200);
    expect(task!.canonicalAnswer).toBe(settlement.totalMinor);
  });
});
