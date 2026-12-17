/**
 * Pack pictures reach the facts they were made for (progression slice 3, N-70).
 *
 * Drives the real generator as a chore does (`scenarioTag` = the chore) at the
 * hands-on stages. Every times-table fact with a factor that one of the
 * chore's packs holds must come back as that fact, drawn as packs: 7 × 12 as
 * seven dozen boxes (or twelve weeks), 10 × 12 as twelve trays of ten.
 */

import { describe, expect, it } from 'vitest';
import { templates } from '@content/templates';
import { PACKS, packForTemplate } from '@content/packs';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { matchesRequestedFact } from '@core/generator/deliveredFact';
import { animalRegistry } from '@content/animals';
import { currencies as realCurrencies } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';
import { catalogue } from '@content/strings';
import { createRng } from '@core/rng';
import { multAtomId } from '@content/atoms';
import type { RepresentationStage, TaskIntent } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import { representationForStage } from '@core/curriculum/stageEngine';

const gen = (): DeterministicTaskGenerator =>
  new DeterministicTaskGenerator(
    {
      templates,
      animals: animalRegistry,
      currencies: Object.fromEntries(realCurrencies.map((c) => [c.code, c])),
      wholesaler: wholesalerItems,
      resolveString: (key: string) => catalogue[key]?.text ?? key,
    },
    'test-build',
    {},
  );

/** A grown farm: every species present, so every pack's story can be told. */
function world(locationId: string | null = null, species?: readonly string[]): WorldSnapshot {
  const defs = animalRegistry.filter((d) => !species || species.includes(d.speciesId));
  return {
    animals: defs.flatMap((d) => d.defaultNames.slice(0, d.count).map((name) => ({ speciesId: d.speciesId, name }))),
    unlockedSpecies: defs.map((d) => d.speciesId),
    supplies: {},
    currencyCode: 'GBP',
    locationId,
  };
}

function intent(atomId: string, stage: RepresentationStage): TaskIntent {
  return {
    cueItemId: `${atomId}#story`,
    atomId,
    familyId: `fam.${atomId}`,
    promptForm: 'story',
    targetRepresentation: representationForStage(stage),
    stage,
    purpose: 'due',
    schedulerReason: 'test',
    selectionReasonCodes: [],
    predictedRecall: null,
    previousIntervalSeconds: null,
    contextNovelty: 'practised',
    isBridgeItem: false,
    isDelayedCheck: false,
  };
}

const CHORES = ['egg-collection', 'feeding', 'water', 'mucking-out'] as const;
const FACTORS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

describe('every pack is a live template with its own story', () => {
  it('has one template per pack, serving only times-table facts, sized as the pack', () => {
    for (const p of PACKS) {
      const t = templates.find((x) => x.templateId === p.templateId);
      expect(t, p.templateId).toBeDefined();
      expect(t!.minigameId).toBe('pack-shelf');
      expect(t!.atomSelectors).toEqual(['mult.fact.*']);
      const perPack = t!.variables.find((v) => v.name === 'perPack')!;
      expect([perPack.min, perPack.max]).toEqual([Math.min(...p.sizes), Math.max(...p.sizes)]);
      expect(catalogue[t!.promptPatterns.total!.textKey], p.slug).toBeDefined();
      expect(packForTemplate(p.templateId)).toBe(p);
    }
  });

  it('takes its sizes from the farm: rations, bags, a tray of ten, a dozen', () => {
    const sizes = (id: string) => PACKS.find((p) => p.templateId === id)!.sizes;
    // A day's ration and a feed bag: one story per size the farm's animals have.
    const ration = (s: string) => animalRegistry.find((a) => a.speciesId === s)!.care.dailyRation;
    const bag = (s: string) => wholesalerItems.find((w) => w.species === s)!.unitsPerBag;
    for (const p of PACKS.filter((x) => x.style === 'ration')) {
      for (const s of p.speciesPool!) expect(ration(s), `${p.templateId} ${s}`).toBe(p.sizes[0]);
    }
    for (const p of PACKS.filter((x) => x.style === 'bag')) {
      for (const s of p.speciesPool!) expect(bag(s), `${p.templateId} ${s}`).toBe(p.sizes[0]);
    }
    expect(sizes('packs-ration-4')).toEqual([ration('goat')]);
    expect(sizes('packs-ration-3')).toEqual([ration('rabbit')]);
    expect(sizes('packs-feed-bag-8')).toEqual([bag('goat')]);
    expect(sizes('packs-feed-bag-9')).toEqual([bag('sheep')]);
    expect(sizes('packs-feed-bag-12')).toEqual([bag('chicken')]);
    expect(sizes('packs-egg-tray')).toEqual([10]);
    expect(sizes('packs-egg-half-dozen')).toEqual([6]);
    expect(sizes('packs-egg-dozen')).toEqual([12]);
    expect(sizes('packs-egg-week')).toEqual([7]);
    expect(sizes('packs-egg-tray-and-one')).toEqual([11]);
    expect(sizes('packs-carrot-bunch')).toEqual([5]);
  });
});

describe.each(CHORES)('%s: facts with a pack factor are drawn as packs at the hands-on stages', (chore) => {
  const sizes = new Set(PACKS.filter((p) => p.chore === chore).flatMap((p) => p.sizes));
  const facts: string[] = [];
  for (const a of FACTORS) for (const b of FACTORS) if (a <= b && (sizes.has(a) || sizes.has(b))) facts.push(multAtomId(a, b));

  it.each(['M0', 'M1', 'R0'] as RepresentationStage[])('at %s', (stage) => {
    const g = gen();
    const misses: string[] = [];
    for (const atomId of facts) {
      const out = g.generate({
        profileId: `p-${chore}-${atomId}-${stage}`,
        intent: intent(atomId, stage),
        scaffold: 'B',
        world: world(),
        recentContextFamilies: [],
        rng: createRng(11, `${chore}:${atomId}:${stage}`),
        scenarioTag: chore,
      });
      const pack = packForTemplate(out.templateId);
      // At R0 a fact inside 6 × 6 may keep the pictures it already had (an
      // egg crate, a feed tray): the fact and the picture are what count.
      const [a, b] = atomId.slice('mult.fact.'.length).split('x').map(Number) as [number, number];
      if (!pack && stage === 'R0' && Math.max(a, b) <= 6 && out.representation === 'pictorial'
        && matchesRequestedFact(out, atomId)) continue;
      if (!pack || pack.chore !== chore || !matchesRequestedFact(out, atomId)) {
        misses.push(`${atomId} -> ${out.templateId} ${out.canonicalExpression}`);
        continue;
      }
      expect(pack.sizes).toContain(out.variables.perPack);
      expect(out.variables.packs! * out.variables.perPack!).toBe(out.canonicalAnswer);
      expect(out.representation).toBe(representationForStage(stage));
    }
    expect(misses).toEqual([]);
  });
});

describe('a pen tells its own animals’ story', () => {
  it('the goat paddock draws goat rations and goat bags for 4 × 6 and 8 × 9', () => {
    const g = gen();
    for (const [atomId, ids] of [
      ['mult.fact.4x6', ['packs-ration-4']],
      ['mult.fact.8x9', ['packs-feed-bag-8']],
    ] as const) {
      const goat = animalRegistry.find((a) => a.speciesId === 'goat')!;
      const out = g.generate({
        profileId: `paddock-${atomId}`,
        intent: intent(atomId, 'M0'),
        scaffold: 'B',
        world: world(goat.habitat, ['goat', 'rabbit', 'chicken']),
        recentContextFamilies: [],
        rng: createRng(3, atomId),
        scenarioTag: 'feeding',
      });
      expect(ids as readonly string[]).toContain(out.templateId);
      expect(out.scenarioBinding.animalSpecies).toBe('goat');
      expect(matchesRequestedFact(out, atomId)).toBe(true);
    }
  });

  it('no sheep, no sheep bag: 9 × 9 at the feed store is never a bag of nine', () => {
    const out = gen().generate({
      profileId: 'no-sheep',
      intent: intent('mult.fact.9x9', 'M0'),
      scaffold: 'B',
      world: world(null, ['goat', 'rabbit', 'chicken']),
      recentContextFamilies: [],
      rng: createRng(5, 'no-sheep'),
      scenarioTag: 'feeding',
    });
    expect(out.templateId).not.toBe('packs-feed-bag-9');
    expect(matchesRequestedFact(out, 'mult.fact.9x9')).toBe(true);
  });
});

describe('a chore has to be the chore: every pack holds that chore’s own things', () => {
  // What each chore handles; a feed pack's item follows its species (scoops, carrot pieces).
  const OWN: Record<string, (item: string | undefined) => boolean> = {
    'egg-collection': (i) => i === 'egg',
    water: (i) => i === 'jug',
    'mucking-out': (i) => i === 'straw-bundle',
    feeding: (i) => i === undefined || i === 'carrot-piece',
  };
  it('each pack is tagged for its own chore only, with that chore’s objects', () => {
    for (const p of PACKS) {
      const t = templates.find((x) => x.templateId === p.templateId)!;
      expect(t.scenarioTags, p.templateId).toEqual([p.chore]);
      expect(OWN[p.chore]!(p.itemKind), `${p.templateId} holds ${p.itemKind}`).toBe(true);
    }
  });
  it.each(CHORES)('at %s no other chore’s pack is ever served, for any fact up to 12 × 12, at any stage', (chore) => {
    const g = gen();
    const wrong: string[] = [];
    for (const stage of ['M0', 'M1', 'R0', 'R1', 'S0'] as RepresentationStage[]) {
      for (const a of FACTORS) for (const b of FACTORS) {
        if (a > b) continue;
        const atomId = multAtomId(a, b);
        const out = g.generate({
          profileId: `own-${chore}-${atomId}-${stage}`, intent: intent(atomId, stage), scaffold: 'B', world: world(),
          recentContextFamilies: [], rng: createRng(5, `own:${chore}:${atomId}:${stage}`), scenarioTag: chore,
        });
        const pack = packForTemplate(out.templateId);
        if (pack && pack.chore !== chore) wrong.push(`${atomId}@${stage} -> ${out.templateId}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
