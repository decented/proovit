/**
 * Dedicated settlement task builder (farm-park-game-design.md §4.2; architecture game-day
 * loop: "settlement — value box: scaffolded totalling").
 *
 * The grouped/stretch tiers embed a totalling task in the settlement overlay.
 * That task must be ABOUT the day's REAL takings: the same visitor groups the
 * cards show, totalling to exactly what confirm banks. This module builds a
 * one-day task template whose variables are pinned to the actual payment
 * groups (or to the real today/yesterday totals for the stretch comparison),
 * then runs it through the ordinary generator + runtime validator — the
 * ValidatedTaskInstance brand is still minted only by the validator; there is
 * no bypass.
 *
 * Pure/headless: registries injected, no content imports, no DOM.
 */

import type {
  CurrencyDef,
  Minor,
  SettlementState,
  TaskIntent,
  ValidatedTaskInstance,
} from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import type { AuthoredTemplate } from '../generator/authoring';
import { DeterministicTaskGenerator } from '../generator/generator';
// Minting goes through the validator module's single brand site — the
// instance below has passed the ordinary runtime validation first.
import { mintValidated } from '../generator/validator';

/**
 * N-81: the till asks once, about the cards on the screen: "How much is in
 * the box altogether?". The older per-group sentences ("{count1} visitors
 * left…") never passed the validator's no-numerals rule, so the till always
 * fell back to an unrelated sampled sum; they are kept in the catalogue only
 * so older saved questions still read.
 */
const TAKINGS_PROMPT_KEY = 'tasks.settlement.takings.all';

const TEMPLATE_VERSION = '1.0.0';

/** Shared boilerplate for the one-day settlement templates. */
function baseTemplate(
  templateId: string,
  note: string,
): Pick<
  AuthoredTemplate,
  | 'templateId'
  | 'templateVersion'
  | 'status'
  | 'atomSelectors'
  | 'scenarioTags'
  | 'minigameId'
  | 'intrinsicIntegrationNote'
  | 'demands'
  | 'interactionDemand'
  | 'baseDifficultyBand'
  | 'itemKind'
> {
  return {
    templateId,
    templateVersion: TEMPLATE_VERSION,
    status: 'live',
    atomSelectors: ['money.total.*', 'money.change.*'],
    scenarioTags: ['settlement'],
    minigameId: 'settlement',
    intrinsicIntegrationNote: note,
    demands: { load: 2 },
    interactionDemand: 'number-entry',
    baseDifficultyBand: 2,
    itemKind: 'coin',
  };
}

/**
 * Grouped-tier template: variables pinned to the day's real payment groups,
 * every one of them (coins carried over from an earlier day included), so
 * the canonical answer IS the banked total. Returns null when there are no
 * groups (should not happen with visitors present).
 */
export function buildTakingsTemplate(
  settlement: SettlementState,
  dayNumber: number,
): AuthoredTemplate | null {
  const groups = settlement.groups;
  if (groups.length === 0) return null;

  const variables: AuthoredTemplate['variables'][number][] = [];
  const binding: Record<string, number> = {};
  const terms: string[] = [];
  const moneySlots: string[] = [];
  groups.forEach((g, i) => {
    const countVar = `count${i + 1}`;
    const amountVar = `amount${i + 1}`;
    variables.push({ name: countVar, kind: 'integer', min: g.count, max: g.count });
    variables.push({ name: amountVar, kind: 'minor', min: g.amountMinor, max: g.amountMinor });
    binding[countVar] = g.count;
    binding[amountVar] = g.amountMinor;
    terms.push(`${countVar} * ${amountVar}`);
    moneySlots.push(amountVar);
  });
  const expression = terms.join(' + ');
  variables.push({
    name: 'total',
    kind: 'minor',
    min: settlement.totalMinor,
    max: settlement.totalMinor,
  });
  binding.total = settlement.totalMinor;

  return {
    ...baseTemplate(
      `settle-takings-day${dayNumber}`,
      'The grouped totalling IS the till: the numbers are the real visitor groups, and the total is exactly what confirm banks.',
    ),
    representationModes: ['diagram', 'symbolic'],
    unknownSlots: ['total'],
    variables,
    constraints: [`total == ${expression}`],
    promptPatterns: {
      total: { textKey: TAKINGS_PROMPT_KEY, iconId: 'coin' },
    },
    difficultyFeatures: ['money', 'multi-step'],
    curatedFallbacks: [binding],
    solution: { total: expression },
    familyId: 'settlement-takings',
    moneySlots,
  };
}

/**
 * Stretch-tier comparison template over the REAL today/yesterday totals
 * ("how much more/less than yesterday"). Null when there is no yesterday or
 * the totals are equal (nothing to compare — grouped totalling runs instead).
 */
export function buildCompareTemplate(
  todayMinor: Minor,
  yesterdayMinor: Minor | null,
  dayNumber: number,
): AuthoredTemplate | null {
  if (yesterdayMinor === null || yesterdayMinor === todayMinor) return null;
  const more = todayMinor > yesterdayMinor;
  const difference = Math.abs(todayMinor - yesterdayMinor);
  const expression = more ? 'today - yesterday' : 'yesterday - today';
  return {
    ...baseTemplate(
      `settle-compare-day${dayNumber}`,
      "Comparing today's box with yesterday's is how the farm notices a good day — both amounts are the real takings.",
    ),
    representationModes: ['symbolic', 'diagram'],
    unknownSlots: ['difference'],
    variables: [
      { name: 'today', kind: 'minor', min: todayMinor, max: todayMinor },
      { name: 'yesterday', kind: 'minor', min: yesterdayMinor, max: yesterdayMinor },
      { name: 'difference', kind: 'minor', min: difference, max: difference },
    ],
    constraints: [
      more ? 'today > yesterday' : 'yesterday > today',
      `difference == ${expression}`,
    ],
    promptPatterns: {
      difference: {
        textKey: more ? 'tasks.settlement.compare.more' : 'tasks.settlement.compare.less',
        iconId: 'coin',
      },
    },
    difficultyFeatures: ['money', 'multi-step', 'comparison'],
    curatedFallbacks: [{ today: todayMinor, yesterday: yesterdayMinor, difference }],
    solution: { difference: expression },
    familyId: 'settlement-compare',
    moneySlots: ['today', 'yesterday'],
    baseDifficultyBand: 3,
  };
}

export interface SettlementTaskDeps {
  settlement: SettlementState;
  /** Yesterday's banked total, when one exists (stretch comparison input). */
  yesterdayTotalMinor: Minor | null;
  dayNumber: number;
  intent: TaskIntent;
  world: WorldSnapshot;
  currencies: Record<string, CurrencyDef>;
  resolveString: (key: string) => string;
  generatorBuild: string;
}

/**
 * Builds the embedded settlement task from the day's REAL settlement state:
 * stretch tier prefers the yesterday comparison (when one exists), otherwise
 * the grouped totalling of the actual visitor groups. The instance passes the
 * ordinary runtime validator; null means the caller should fall back to a
 * generator-sampled task (and never block the child's day).
 */
export function buildSettlementSlotTask(deps: SettlementTaskDeps): ValidatedTaskInstance | null {
  const template =
    (deps.settlement.tier === 'stretch'
      ? buildCompareTemplate(deps.settlement.totalMinor, deps.yesterdayTotalMinor, deps.dayNumber)
      : null) ?? buildTakingsTemplate(deps.settlement, deps.dayNumber);
  if (!template) return null;

  const generator = new DeterministicTaskGenerator(
    {
      templates: [template],
      animals: [],
      currencies: deps.currencies,
      resolveString: deps.resolveString,
    },
    deps.generatorBuild,
  );
  const instance = generator.buildFromFallback(template, 0, deps.intent, deps.world);
  if (!instance) return null;
  const result = generator.validate(instance, deps.world);
  if (!result.ok) return null;
  // generate() cannot serve an exact (non-sampled) binding; the validation +
  // minting path is identical to the one generate() uses internally.
  return mintValidated(instance, result);
}
