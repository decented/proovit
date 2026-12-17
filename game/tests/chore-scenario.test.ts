/**
 * Chore -> scenario coverage (decision I-2, closing the deferred content gap).
 *
 * The generator picks the atom first and treats the chore as a soft penalty,
 * so an atom with no on-theme template silently borrows another chore's
 * fiction: clicking "Mucking out" and being asked to count eggs. The maths is
 * right and the chore still completes, but the story the child is told is not
 * the one they chose.
 *
 * The rules below are self-adjusting: whatever the care chores can teach
 * between them, EVERY care chore must be able to host in its own fiction.
 */

import { describe, expect, it } from 'vitest';
import { templates } from '@content/templates';
import { choreMinigames, choreOwnsTemplate } from '@app/game';
import { atoms } from '@content/atoms';
import { isRetiredAtom } from '@core/curriculum/tableLadder';
import { templateServesAtom, type AuthoredTemplate } from '@core/generator/authoring';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { animalRegistry, starterSpecies } from '@content/animals';
import { currencies as realCurrencies } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';
import { catalogue } from '@content/strings';
import { createRng } from '@core/rng';
import type { Representation, TaskIntent, TaskPurpose } from '@core/types';
import type { WorldSnapshot } from '@core/ports';

const CARE_CHORES = ['feeding', 'water', 'mucking-out', 'egg-collection'] as const;

/** Same exclusion rankCandidates makes: embedded minigames are off the scheduler's pool. */
const EMBEDDED_MINIGAMES = new Set(['settlement', 'purchase', 'wholesaler']);

const live = templates.filter((t) => t.status === 'live' && !EMBEDDED_MINIGAMES.has(t.minigameId));
const careTemplates = live.filter((t) =>
  t.scenarioTags.some((tag) => (CARE_CHORES as readonly string[]).includes(tag)),
);

/** Atoms the care fiction can teach at all (excludes settlement/shop-only maths,
 *  and the retired unit facts, which are never asked for: N-60). */
const careAtomIds = atoms
  .map((a) => a.id)
  .filter((id) => !isRetiredAtom(id) && careTemplates.some((t) => templateServesAtom(t, id)));

function taggedFor(chore: string): AuthoredTemplate[] {
  return live.filter((t) => t.scenarioTags.includes(chore));
}

describe('the chore owns the template, not just the minigame (found live 6 Aug 2026)', () => {
  it('a money coin-tray task never rides a care chore', () => {
    // 'money-tray-total' mounts 'numeric' — a minigame every care chore
    // legitimately owns — so the minigame check alone let a coin task into
    // a water chore. The template-ownership check is what stops it.
    for (const chore of CARE_CHORES) {
      expect(choreOwnsTemplate('money-tray-total', chore), chore).toBe(false);
    }
  });

  it('each chore owns its own templates', () => {
    expect(choreOwnsTemplate('water-count-scoops', 'water')).toBe(true);
    expect(choreOwnsTemplate('feed-share-equal', 'feeding')).toBe(true);
    expect(choreOwnsTemplate('muck-bedding-groups', 'mucking-out')).toBe(true);
    expect(choreOwnsTemplate('egg-array', 'egg-collection')).toBe(true);
    expect(choreOwnsTemplate('water-count-scoops', 'feeding')).toBe(false);
    expect(choreOwnsTemplate('no-such-template', 'water')).toBe(false);
  });
});

describe.each(CARE_CHORES)('%s scenario coverage', (chore) => {
  it('hosts every atom the care chores can teach, so no task borrows another chore', () => {
    const own = taggedFor(chore);
    const orphaned = careAtomIds.filter((id) => !own.some((t) => templateServesAtom(t, id)));
    expect(orphaned).toEqual([]);
  });

  /**
   * rankCandidates gates on representation BEFORE it applies the chore
   * penalty, and that gate is hard whenever anything survives it. Serving the
   * atom is therefore not enough: the chore's template must also offer the
   * representation the scheduler asked for, or it is filtered out and the
   * child gets another chore's story anyway.
   */
  it('offers every representation the care chores offer for those atoms', () => {
    const own = taggedFor(chore);
    const gaps: string[] = [];
    for (const id of careAtomIds) {
      const offered = new Set(
        careTemplates
          .filter((t) => templateServesAtom(t, id))
          .flatMap((t) => t.representationModes),
      );
      for (const mode of offered) {
        const covered = own.some(
          (t) => templateServesAtom(t, id) && t.representationModes.includes(mode),
        );
        if (!covered) gaps.push(`${id} @ ${mode}`);
      }
    }
    expect(gaps).toEqual([]);
  });

  /**
   * The static rules above describe the registry; this one drives the real
   * generator exactly as runChore does (`generateFor(intent, choreId)`) and
   * asserts the story it hands back belongs to the chore the child chose.
   */
  it('never hands this chore another chore’s story', () => {
    const gen = new DeterministicTaskGenerator(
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
    const world: WorldSnapshot = {
      animals: animalRegistry
        .filter((d) => starterSpecies.includes(d.speciesId))
        .flatMap((d) => d.defaultNames.slice(0, d.count).map((name) => ({ speciesId: d.speciesId, name }))),
      unlockedSpecies: [...starterSpecies],
      supplies: {},
      currencyCode: 'GBP',
      locationId: null,
    };
    const REPRESENTATIONS: Representation[] = [
      'animal-manipulative',
      'neutral-manipulative',
      'pictorial',
      'diagram',
      'symbolic',
    ];
    const byTemplate = new Map(templates.map((t) => [t.templateId, t]));

    const borrowed: string[] = [];
    for (const atomId of careAtomIds) {
      for (const targetRepresentation of REPRESENTATIONS) {
        for (const purpose of ['new', 'due', 'relearn', 'transfer'] as TaskPurpose[]) {
          const intent: TaskIntent = {
            cueItemId: `${atomId}#story`,
            atomId,
            familyId: `fam.${atomId}`,
            promptForm: 'story',
            targetRepresentation,
            stage: 'M1',
            purpose,
            schedulerReason: 'test',
            selectionReasonCodes: [],
            predictedRecall: null,
            previousIntervalSeconds: null,
            contextNovelty: 'practised',
            isBridgeItem: false,
            isDelayedCheck: false,
          };
          // A fresh profile per case: generation history is per-profile, and
          // thousands of consecutive same-chore tasks would trip the
          // family-share penalty (10), which deliberately outranks the chore
          // penalty (8). Real play interleaves four chores a day.
          const out = gen.generate({
            profileId: `p-${chore}-${atomId}-${targetRepresentation}-${purpose}`,
            intent,
            scaffold: 'B',
            world,
            recentContextFamilies: [],
            rng: createRng(7, `${chore}:${atomId}:${targetRepresentation}:${purpose}`),
            scenarioTag: chore,
          });
          const chosen = byTemplate.get(out.templateId);
          if (chosen && !chosen.scenarioTags.includes(chore)) {
            borrowed.push(`${atomId} @ ${targetRepresentation}/${purpose} -> ${out.templateId}`);
          }
        }
      }
    }
    expect(borrowed).toEqual([]);
  });

  it('covers the day-1 counting atoms a new keeper meets first', () => {
    const own = taggedFor(chore);
    const countingAtoms = atoms.map((a) => a.id).filter((id) => id.startsWith('counting.'));
    expect(countingAtoms.length).toBeGreaterThan(0);
    for (const id of countingAtoms) {
      expect(
        own.some((t) => templateServesAtom(t, id)),
        `no ${chore} template serves ${id}`,
      ).toBe(true);
    }
  });
});

/**
 * The rules above describe the REGISTRY. This one describes what a child
 * actually meets, which is not the same thing: `runChore` generates against
 * the chore tag and then throws the scheduler's atom away unless the task it
 * produced uses one of the chore's own minigames, falling back to a fixed
 * per-chore atom instead.
 *
 * That gate used to be a hand-written list which had drifted behind the
 * content — water allowed one minigame while eleven water templates existed
 * across five — so most of the coverage the rules above guarantee never
 * reached the child, and the scheduler was overruled most of the time. It is
 * derived from the templates now, and these tests keep it that way.
 */
describe('the chore gate lets the scheduler through', () => {
  it('never tags a template for a chore it can never run in', () => {
    const unreachable: string[] = [];
    for (const chore of CARE_CHORES) {
      const allowed = new Set(choreMinigames(chore));
      // `taggedFor` already drops embedded minigames, matching rankCandidates.
      for (const t of taggedFor(chore)) {
        if (!allowed.has(String(t.minigameId))) {
          unreachable.push(`${chore}: ${t.templateId} (${String(t.minigameId)})`);
        }
      }
    }
    expect(unreachable).toEqual([]);
  });

  it('never offers a chore an embedded minigame', () => {
    // The value box, the till and the wholesaler's order form run in their own
    // flow. A template may carry a chore tag as well (`wholesale-jugs` is
    // tagged water), so the derivation has to exclude them by minigame.
    for (const chore of CARE_CHORES) {
      for (const minigame of choreMinigames(chore)) {
        expect(EMBEDDED_MINIGAMES.has(minigame), `${chore} offers ${minigame}`).toBe(false);
      }
    }
  });

  it('gives every chore more than one way to ask a question', () => {
    // A single-minigame chore is the shape the drift produced, and it is what
    // made the fallback fire on nearly every task.
    for (const chore of CARE_CHORES) {
      expect(choreMinigames(chore).length, `${chore} has one minigame`).toBeGreaterThan(1);
    }
  });

  it("keeps the scheduler's chosen atom for most of what it asks for", () => {
    const gen = new DeterministicTaskGenerator(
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
    const world: WorldSnapshot = {
      animals: animalRegistry
        .filter((d) => starterSpecies.includes(d.speciesId))
        .flatMap((d) =>
          d.defaultNames.slice(0, d.count).map((name) => ({ speciesId: d.speciesId, name })),
        ),
      unlockedSpecies: [...starterSpecies],
      supplies: {},
      currencyCode: 'GBP',
      locationId: null,
    };
    // Every fifth atom, so the sweep stays quick but still spans the domains.
    // The retired unit facts are never asked for (N-60).
    const sample = atoms.filter((a, i) => i % 5 === 0 && !isRetiredAtom(a.id));

    for (const chore of CARE_CHORES) {
      const allowed = new Set(choreMinigames(chore));
      let kept = 0;
      for (const atom of sample) {
        const intent: TaskIntent = {
          cueItemId: `${atom.id}#story`,
          atomId: atom.id,
          familyId: `fam.${atom.id}`,
          promptForm: 'story',
          targetRepresentation: 'pictorial',
          stage: 'M1',
          purpose: 'due',
          schedulerReason: 'test',
          selectionReasonCodes: [],
          predictedRecall: 0.6,
          previousIntervalSeconds: null,
          contextNovelty: 'practised',
          isBridgeItem: false,
          isDelayedCheck: false,
        };
        const out = gen.generate({
          profileId: `p-${chore}-${atom.id}`,
          intent,
          scaffold: 'B',
          world,
          recentContextFamilies: [],
          rng: createRng(7, `${chore}:${atom.id}`),
          scenarioTag: chore,
        });
        if (allowed.has(String(out.minigameId))) kept++;
      }
      const keptShare = kept / sample.length;
      // Before deriving the gate this was 0.12–0.50. The floor is deliberately
      // well below what the content gives today, so it catches a regression
      // rather than pinning a number nobody chose.
      expect(keptShare, `${chore} kept only ${(keptShare * 100).toFixed(1)}%`).toBeGreaterThan(0.75);
    }
  });
});
