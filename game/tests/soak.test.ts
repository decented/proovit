/**
 * Soak — a whole farm life, played out, with the invariants held at every step.
 *
 * Every other suite here checks one subsystem in isolation with hand-made
 * fixtures. This one runs the real ones against each other for months of
 * simulated days and asserts the things that must NEVER be true, whatever
 * order events arrive in:
 *
 *   - no child is ever sent to an empty value box, or one they cannot count;
 *   - no money anywhere is negative, fractional, infinite or NaN;
 *   - a household is never told it owes more than the figure it set;
 *   - a child can never end up owing anyone anything;
 *   - the coins handed over always add back up to the figure exactly;
 *   - a save written on any day rehydrates to itself.
 *
 * Bugs that only appear on day 63 of a devoted farm, or after two hundred
 * generated tasks, or when a household switches currency mid-period, have
 * nowhere else to be caught. Long-run state is the point: nothing in here
 * resets between days.
 */

import { describe, expect, it } from 'vitest';

import type { GameDayState, MasteryTier, WorldSave } from '@core/types';
import type { TaskRequest, WorldSnapshot } from '@core/ports';
import { createRng } from '@core/rng';
import { feel, learning } from '@tuning/index';
import {
  addDiscrepancy,
  createWallet,
  purchase,
  resolveDiscrepancy,
} from '@core/economy/wallet';
import { applyEggCollection, basketCount, basketValueMinor, eggPriceMinorFor } from '@core/economy/produce';
import {
  computeVisitorTurnout,
  expectedDailyTakingsMinor,
  reputationDayScore,
  updateReputation,
  visitorCountFor,
} from '@core/economy/payments';
import { buildSettlement, completeSettlement, settlementTierFor } from '@core/economy/settlement';
import {
  accrueForPlayedDay,
  childSpentMinor,
  coinBreakdown,
  createPledge,
  isSettlementDue,
  normalisePledge,
  pocketDueMinor,
  pocketEarnedMinor,
  recordShopSpend,
  recordTakings,
  setPledgeTerms,
  settleUp,
} from '@core/economy/valueForValue';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { semanticallyEqual, solve } from '@core/generator/solver';
import { templates } from '@content/templates';
import { atoms } from '@content/atoms';
import { animalRegistry, starterSpecies } from '@content/animals';
import { shopItems } from '@content/shop';
import { wholesalerItems } from '@content/wholesaler';
import { eur, gbp, sats, usd } from '@content/currencies';
import { catalogue } from '@content/strings';

const DAY = 86_400_000;
const T0 = 1_700_000_000_000;

/** How the household plays. Drives trust, cleanliness and the days skipped. */
type CareStyle = 'neglectful' | 'ordinary' | 'devoted';

const CARE: Record<CareStyle, { trust: number; cleanliness: number; playEvery: number }> = {
  neglectful: { trust: 0.25, cleanliness: 0.2, playEvery: 4 },
  ordinary: { trust: 0.7, cleanliness: 0.7, playEvery: 2 },
  devoted: { trust: 0.98, cleanliness: 1, playEvery: 1 },
};

function makeDay(over: Partial<GameDayState> = {}): GameDayState {
  return {
    dayNumber: 1,
    phase: 'settlement',
    chores: [],
    visitorSeed: 1,
    deferredCues: [],
    mathsDecisionsMade: 0,
    momentsEnjoyed: 2,
    cleanliness: 0.8,
    optionalTasksDone: 0,
    closureOffersMade: 0,
    pendingConsequences: [],
    settlement: null,
    resumePoint: null,
    ...over,
  };
}

/** The real starter farm, from the shipped registries. */
function makeSave(style: CareStyle): WorldSave {
  const care = CARE[style];
  const animals = animalRegistry
    .filter((d) => starterSpecies.includes(d.speciesId))
    .flatMap((def) =>
      def.defaultNames.slice(0, def.count).map((name, i) => ({
        animalId: `${def.speciesId}-${i}`,
        speciesId: def.speciesId,
        name,
        trust: care.trust,
        mood: 'content',
        fedToday: false,
        wateredToday: false,
      })),
    );
  return {
    schemaVersion: 1,
    profileId: 'soak',
    dayState: makeDay(),
    wallet: createWallet(),
    inventory: {
      supplies: {},
      owned: [],
      placedDecorations: {},
      equippedCostume: null,
      pendingDeliveries: [],
    },
    animals,
    habitatCleanliness: {},
    reputationStars: 1,
    reputationRolling: 0,
    unlockedSpecies: [...starterSpecies],
    totalsHistory: [],
    lastPlayedUtc: 0,
  };
}

/** Every money figure that reaches a child or a grown-up must be real. */
function expectSaneMinor(value: number, what: string): void {
  expect(Number.isFinite(value), `${what} is not finite: ${value}`).toBe(true);
  expect(Number.isInteger(value), `${what} is not an integer: ${value}`).toBe(true);
  expect(value >= 0, `${what} is negative: ${value}`).toBe(true);
}

interface SoakResult {
  save: WorldSave;
  pledge: ReturnType<typeof createPledge>;
  daysPlayed: number;
  settlements: number;
  purchases: number;
  periodsSettled: number;
  starsSeen: Set<number>;
}

/**
 * Plays `days` of farm life end to end, asserting as it goes. Nothing is
 * reset between days: reputation, wallet, basket, pledge and the generator's
 * exposure history all carry forward, which is the whole point.
 */
function soak(opts: {
  days: number;
  style: CareStyle;
  currency: typeof gbp;
  seedBase: number;
  buyWhenAffordable?: boolean;
}): SoakResult {
  const { days, style, currency, seedBase } = opts;
  const care = CARE[style];
  let save = makeSave(style);
  let pledge = setPledgeTerms(createPledge(T0, currency.code), {
    amountMinor: 500,
    period: 'monthly',
  });
  const starsSeen = new Set<number>([save.reputationStars]);
  let settlements = 0;
  let purchases = 0;
  let periodsSettled = 0;
  let daysPlayed = 0;
  let yesterdayTotal: number | null = null;

  for (let d = 0; d < days; d++) {
    const nowUtc = T0 + d * DAY;
    // A household that plays a few days a week, not every one.
    if (d % care.playEvery !== 0) continue;
    daysPlayed++;

    const day = makeDay({
      dayNumber: d + 1,
      visitorSeed: seedBase + d,
      cleanliness: care.cleanliness,
      momentsEnjoyed: style === 'devoted' ? 4 : style === 'ordinary' ? 2 : 0,
    });

    // — The guests —
    const turnout = computeVisitorTurnout(day, save, shopItems);
    const amounts = turnout.contributions.filter((c) => c.amountMinor > 0).map((c) => c.amountMinor);

    expect(turnout.cameCount).toBe(visitorCountFor(save));
    expect(turnout.gaveCount).toBeLessThanOrEqual(turnout.cameCount);
    // The counting task must never face an empty box.
    expect(amounts.length).toBeGreaterThanOrEqual(
      Math.min(turnout.cameCount, feel.payments.minGiversPerDay),
    );
    for (const a of amounts) expectSaneMinor(a, `day ${d} contribution`);

    // — Counting it up —
    const tier: MasteryTier = d % 3 === 0 ? 'learning' : d % 3 === 1 ? 'consolidating' : 'fluent';
    const settlement = buildSettlement(amounts, settlementTierFor(tier), yesterdayTotal);
    expectSaneMinor(settlement.totalMinor, `day ${d} settlement total`);
    expect(settlement.totalMinor).toBeGreaterThan(0);
    // The day's total has to stay inside the range the child can work in.
    expect(settlement.totalMinor).toBeLessThanOrEqual(
      learning.generator.settlementAmountMaxCoreMinor,
    );
    expect(settlement.groups.reduce((s, g) => s + g.amountMinor * g.count, 0)).toBe(
      settlement.totalMinor,
    );

    const completed = completeSettlement(save.wallet, settlement);
    save = { ...save, wallet: completed.wallet };
    settlements++;
    yesterdayTotal = settlement.totalMinor;
    expectSaneMinor(save.wallet.balanceMinor, `day ${d} wallet`);

    // — Real pocket money rides on what the guests actually left —
    pledge = accrueForPlayedDay(pledge, nowUtc, expectedDailyTakingsMinor(day, save, shopItems));
    pledge = recordTakings(pledge, settlement.totalMinor);

    // — Sometimes they buy something —
    if (opts.buyWhenAffordable !== false) {
      const wanted = shopItems.find(
        (i) => !save.inventory.owned.includes(i.itemId) && i.priceMinor <= save.wallet.balanceMinor,
      );
      if (wanted && d % 3 === 0) {
        const result = purchase(save.wallet, wanted.priceMinor, gbp);
        expect(result.ok).toBe(true);
        expectSaneMinor(result.wallet.balanceMinor, `day ${d} wallet after purchase`);
        expect(result.changeCoins.reduce((s, c) => s + c, 0)).toBe(result.changeMinor);
        save = {
          ...save,
          wallet: result.wallet,
          inventory: {
            ...save.inventory,
            owned: [...save.inventory.owned, wanted.itemId],
            placedDecorations: wanted.worldSlot
              ? { ...save.inventory.placedDecorations, [wanted.worldSlot]: wanted.itemId }
              : save.inventory.placedDecorations,
          },
        };
        pledge = recordShopSpend(pledge, wanted.priceMinor);
        purchases++;
      }
    }

    // — Reputation drifts on care, never on maths —
    const rep = updateReputation(save.reputationRolling, reputationDayScore(day, save, shopItems));
    expect(rep.rolling).toBeGreaterThanOrEqual(0);
    expect(rep.rolling).toBeLessThanOrEqual(1);
    expect(rep.stars).toBeGreaterThanOrEqual(1);
    expect(rep.stars).toBeLessThanOrEqual(5);
    save = { ...save, reputationRolling: rep.rolling, reputationStars: rep.stars };
    starsSeen.add(rep.stars);

    // — The household's side, checked every single day —
    const earned = pocketEarnedMinor(pledge);
    const spent = childSpentMinor(pledge);
    const due = pocketDueMinor(pledge);
    expectSaneMinor(earned, `day ${d} earned`);
    expectSaneMinor(spent, `day ${d} spent`);
    expectSaneMinor(due, `day ${d} due`);
    // Never more than the grown-up budgeted.
    expect(earned).toBeLessThanOrEqual(pledge.amountMinor);
    // A child can never end up owing anyone.
    expect(spent).toBeLessThanOrEqual(earned);
    expect(due).toBe(earned - spent);
    // The coins always add back up to the figure, exactly.
    const coins = coinBreakdown(due, currency.denominationsMinor);
    expect(coins.reduce((s, c) => s + c.denominationMinor * c.count, 0)).toBe(due);
    for (const c of coins) expect(c.count).toBeGreaterThan(0);

    // — A save written today rehydrates to itself —
    expect(normalisePledge(JSON.parse(JSON.stringify(pledge)), nowUtc)).toEqual(pledge);

    // — Period end —
    if (isSettlementDue(pledge, nowUtc)) {
      pledge = settleUp(pledge, {
        handedToChildMinor: due,
        settledMinor: d % 2 === 0 ? 300 : 0,
        method: d % 2 === 0 ? 'card' : 'none',
        nowUtc,
      });
      periodsSettled++;
      expect(pocketEarnedMinor(pledge)).toBe(0);
      expect(pledge.childTakingsMinor).toBe(0);
    }
  }

  return { save, pledge, daysPlayed, settlements, purchases, periodsSettled, starsSeen };
}

describe('a year of farm life', () => {
  for (const style of ['neglectful', 'ordinary', 'devoted'] as CareStyle[]) {
    it(`holds every invariant across 365 days of a ${style} farm`, () => {
      const result = soak({ days: 365, style, currency: gbp, seedBase: 1000 });
      expect(result.settlements).toBeGreaterThan(0);
      expect(result.periodsSettled).toBeGreaterThanOrEqual(11);
    });
  }

  it('lets a well-kept farm climb, and never lets any farm leave 1..5 stars', () => {
    const devoted = soak({ days: 200, style: 'devoted', currency: gbp, seedBase: 7 });
    const neglected = soak({ days: 200, style: 'neglectful', currency: gbp, seedBase: 7 });
    expect(devoted.save.reputationStars).toBeGreaterThan(neglected.save.reputationStars);
    for (const stars of [...devoted.starsSeen, ...neglected.starsSeen]) {
      expect(stars).toBeGreaterThanOrEqual(1);
      expect(stars).toBeLessThanOrEqual(5);
    }
  });

  it('is deterministic: the same seed plays the same year twice', () => {
    const a = soak({ days: 120, style: 'ordinary', currency: gbp, seedBase: 42 });
    const b = soak({ days: 120, style: 'ordinary', currency: gbp, seedBase: 42 });
    expect(a.save.wallet).toEqual(b.save.wallet);
    expect(a.pledge).toEqual(b.pledge);
  });

  it('holds in every currency a household can choose', () => {
    for (const currency of [gbp, usd, eur, sats]) {
      const result = soak({ days: 120, style: 'ordinary', currency, seedBase: 99 });
      expectSaneMinor(result.pledge.amountMinor, `${currency.code} amount`);
      expectSaneMinor(pocketDueMinor(result.pledge), `${currency.code} due`);
    }
  });

  it('never lets a farm that buys everything overdraw or go strange', () => {
    const spender = soak({ days: 300, style: 'devoted', currency: gbp, seedBase: 5 });
    expect(spender.purchases).toBeGreaterThan(0);
    expectSaneMinor(spender.save.wallet.balanceMinor, 'final wallet');
    expect(new Set(spender.save.inventory.owned).size).toBe(spender.save.inventory.owned.length);
  });
});

describe('the shop can be cleared, but not in a weekend', () => {
  it('a devoted farm takes more than a week to own everything', () => {
    // The balance claim in decisions.md E-10, checked against real play
    // rather than against the arithmetic that produced it.
    let save = makeSave('devoted');
    let owned = 0;
    let day = 0;
    while (owned < shopItems.length && day < 400) {
      const d = makeDay({ dayNumber: day + 1, visitorSeed: 4000 + day, cleanliness: 1 });
      const turnout = computeVisitorTurnout(d, save, shopItems);
      const total = turnout.contributions.reduce((s, c) => s + c.amountMinor, 0);
      save = { ...save, wallet: { ...save.wallet, balanceMinor: save.wallet.balanceMinor + total } };
      const rep = updateReputation(save.reputationRolling, reputationDayScore(d, save, shopItems));
      save = { ...save, reputationRolling: rep.rolling, reputationStars: rep.stars };
      // Buy anything affordable, cheapest first — the fastest legal clear.
      for (const item of [...shopItems].sort((a, b) => a.priceMinor - b.priceMinor)) {
        if (save.inventory.owned.includes(item.itemId)) continue;
        if (item.priceMinor > save.wallet.balanceMinor) continue;
        const result = purchase(save.wallet, item.priceMinor, gbp);
        save = {
          ...save,
          wallet: result.wallet,
          inventory: { ...save.inventory, owned: [...save.inventory.owned, item.itemId] },
        };
        owned++;
      }
      day++;
    }
    expect(owned).toBe(shopItems.length);
    expect(day).toBeGreaterThan(7);
  });
});

describe('two hundred tasks on one profile', () => {
  it('keeps generating valid, resolvable tasks and never runs the defect log away', () => {
    const generator = new DeterministicTaskGenerator(
      {
        templates,
        animals: animalRegistry,
        currencies: Object.fromEntries([gbp, usd, eur, sats].map((c) => [c.code, c])),
        wholesaler: wholesalerItems,
        resolveString: (key: string) => catalogue[key]?.text ?? key,
      },
      'soak-build',
    );
    const world: WorldSnapshot = {
      animals: animalRegistry
        .filter((d) => starterSpecies.includes(d.speciesId))
        .flatMap((def) =>
          def.defaultNames.slice(0, def.count).map((name) => ({ speciesId: def.speciesId, name })),
        ),
      unlockedSpecies: [...starterSpecies],
      supplies: {},
      currencyCode: 'GBP',
      locationId: null,
    };

    const seenPrompts = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const atom = atoms[i % atoms.length]!;
      const req: TaskRequest = {
        profileId: 'soak',
        intent: {
          cueItemId: `${atom.id}#symbolic`,
          atomId: atom.id,
          familyId: atom.factFamilyId ?? `fam.${atom.id}`,
          promptForm: 'symbolic',
          targetRepresentation: 'symbolic',
          stage: 'S0',
          purpose: 'due',
          schedulerReason: 'soak',
          selectionReasonCodes: [],
          predictedRecall: 0.6,
          previousIntervalSeconds: null,
          contextNovelty: 'practised',
          isBridgeItem: false,
          isDelayedCheck: false,
        },
        scaffold: 'B',
        world,
        recentContextFamilies: [],
        rng: createRng(i, 'soak'),
      };
      const instance = generator.generate(req);
      expect(instance, `atom ${atom.id} produced nothing`).toBeTruthy();

      // The prompt is a catalogue key plus slots, resolved at render time.
      // Both halves have to be right or a child reads a literal "{count}" —
      // which has happened before on this codebase (decisions.md V-).
      const entry = catalogue[instance.promptTextKey];
      expect(entry, `${atom.id}: prompt key ${instance.promptTextKey} is not in the catalogue`)
        .toBeTruthy();
      const rendered = entry!.text.replace(/\{(\w+)\}/g, (whole, slot: string) =>
        slot in instance.promptSlots ? String(instance.promptSlots[slot]) : whole,
      );
      expect(rendered, `${atom.id}: prompt has an unfilled slot`).not.toMatch(/\{\w+\}/);
      expect(rendered.trim().length).toBeGreaterThan(0);

      // The answer key must agree with the expression it claims to be.
      expect(
        semanticallyEqual(solve(instance.canonicalExpression), instance.canonicalAnswer),
        `${atom.id}: ${instance.canonicalExpression} does not give ${instance.canonicalAnswer}`,
      ).toBe(true);
      expect(Number.isFinite(instance.canonicalAnswer)).toBe(true);

      // Distractors must never quietly include the right answer.
      for (const d of instance.distractors ?? []) {
        expect(
          semanticallyEqual(d.value, instance.canonicalAnswer),
          `${atom.id}: distractor ${d.value} equals the answer`,
        ).toBe(false);
      }

      seenPrompts.add(rendered);
    }
    // Exposure control is doing something: 200 tasks are not 200 copies.
    expect(seenPrompts.size).toBeGreaterThan(20);
  });
});

describe('the corners a year of ordinary play never reaches', () => {
  it('a five-star farm with every decoration still fits the counting range', () => {
    // The dearest possible day: top reputation, every decoration placed, every
    // animal devoted, spotless, and a returner leaving double on top. If the
    // magnitude cap can be broken at all, it breaks here.
    const best = makeSave('devoted');
    const decorated: WorldSave = {
      ...best,
      reputationStars: 5,
      reputationRolling: 1,
      animals: best.animals.map((a) => ({ ...a, trust: 1 })),
      inventory: {
        ...best.inventory,
        owned: shopItems.map((i) => i.itemId),
        placedDecorations: Object.fromEntries(
          shopItems.filter((i) => i.worldSlot).map((i) => [i.worldSlot!, i.itemId]),
        ),
      },
    };
    for (let seed = 1; seed <= 500; seed++) {
      const day = makeDay({ dayNumber: seed, visitorSeed: seed, cleanliness: 1, momentsEnjoyed: 8 });
      const turnout = computeVisitorTurnout(day, decorated, shopItems);
      const total = turnout.contributions.reduce((sum, c) => sum + c.amountMinor, 0);
      expectSaneMinor(total, `seed ${seed} best-farm total`);
      expect(total, `seed ${seed} broke the counting cap`).toBeLessThanOrEqual(
        learning.generator.settlementAmountMaxCoreMinor,
      );
      expect(turnout.gaveCount).toBeGreaterThanOrEqual(
        Math.min(turnout.cameCount, feel.payments.minGiversPerDay),
      );
    }
  });

  it('a farm with no animals at all still pays out something countable', () => {
    // Reachable in principle through save corruption; must degrade, not throw.
    const empty: WorldSave = { ...makeSave('ordinary'), animals: [] };
    for (let seed = 1; seed <= 50; seed++) {
      const turnout = computeVisitorTurnout(makeDay({ visitorSeed: seed }), empty, shopItems);
      const total = turnout.contributions.reduce((sum, c) => sum + c.amountMinor, 0);
      expectSaneMinor(total, `empty-farm seed ${seed}`);
      expect(total).toBeGreaterThan(0);
    }
  });

  it('switching currency and period mid-period never invents or loses money', () => {
    let pledge = setPledgeTerms(createPledge(T0, 'GBP'), { amountMinor: 500, period: 'monthly' });
    for (let d = 0; d < 20; d++) {
      pledge = accrueForPlayedDay(pledge, T0 + d * DAY, 1650);
      pledge = recordTakings(pledge, 1650);
    }
    pledge = recordShopSpend(pledge, 4000);
    const before = pocketDueMinor(pledge);
    expectSaneMinor(before, 'due before switching');

    // The number is kept and the unit changes — re-denominating silently would
    // change what a household committed to (decisions.md E-4).
    for (const code of ['USD', 'EUR', 'SATS', 'GBP']) {
      pledge = setPledgeTerms(pledge, { currencyCode: code });
      expect(pledge.amountMinor).toBe(500);
      expectSaneMinor(pocketDueMinor(pledge), `due in ${code}`);
      expect(pocketDueMinor(pledge)).toBe(before);
    }

    // Lengthening the period lowers the share earned so far; shortening it
    // raises it. Neither may pass the amount or fall below nothing.
    for (const period of ['weekly', 'quarterly', 'monthly'] as const) {
      pledge = setPledgeTerms(pledge, { period });
      const earned = pocketEarnedMinor(pledge);
      const due = pocketDueMinor(pledge);
      expectSaneMinor(earned, `${period} earned`);
      expectSaneMinor(due, `${period} due`);
      expect(earned).toBeLessThanOrEqual(pledge.amountMinor);
      expect(due).toBeLessThanOrEqual(earned);
    }
  });

  it('dropping the amount to nothing mid-period owes nobody anything', () => {
    let pledge = setPledgeTerms(createPledge(T0), { amountMinor: 500, period: 'monthly' });
    for (let d = 0; d < 30; d++) {
      pledge = accrueForPlayedDay(pledge, T0 + d * DAY, 1650);
      pledge = recordTakings(pledge, 1650);
    }
    expect(pocketDueMinor(pledge)).toBe(500);
    pledge = setPledgeTerms(pledge, { amountMinor: 0 });
    expect(pocketEarnedMinor(pledge)).toBe(0);
    expect(pocketDueMinor(pledge)).toBe(0);
    expect(childSpentMinor(pledge)).toBe(0);
  });

  it('a season of discrepancies always nets back to the same wallet', () => {
    // The ledger is the one place money is added and taken outside a purchase.
    // Over a long run of them, applied-then-resolved has to be identity.
    let wallet = createWallet();
    const rng = createRng(11, 'discrepancies');
    for (let d = 0; d < 300; d++) {
      const before = wallet.balanceMinor;
      wallet = { ...wallet, balanceMinor: before + rng.int(0, 400) };
      const marker = wallet.balanceMinor;
      const amount = rng.int(-600, 600);
      wallet = addDiscrepancy(wallet, `d-${d}`, amount);
      expectSaneMinor(wallet.balanceMinor, `day ${d} wallet with discrepancy`);
      wallet = resolveDiscrepancy(wallet, `d-${d}`);
      expect(wallet.balanceMinor, `day ${d} did not net back`).toBe(marker);
      expect(wallet.discrepancies).toEqual([]);
    }
  });

  it('the egg basket never overflows or goes strange over a long run', () => {
    let save = makeSave('devoted');
    for (let d = 0; d < 200; d++) {
      for (const habitat of ['chicken-coop', 'duck-pond']) {
        save = applyEggCollection(save, habitat, animalRegistry);
      }
      const eggs = basketCount(save);
      expect(Number.isInteger(eggs), `day ${d} basket is fractional`).toBe(true);
      expect(eggs).toBeGreaterThanOrEqual(0);
      expect(eggs, `day ${d} basket overflowed`).toBeLessThanOrEqual(feel.produce.basketCapacity);
      const value = basketValueMinor(eggs, eggPriceMinorFor(d));
      expectSaneMinor(value, `day ${d} basket value`);
      expect(value).toBeLessThanOrEqual(learning.generator.settlementAmountMaxCoreMinor);
    }
  });
});

describe('a corrupt save degrades, and never empties the value box', () => {
  // Structured clone (what IndexedDB uses) preserves NaN and Infinity, so a
  // bad number written once is reloaded for ever. The validator rejects such
  // a record now, but the economy must ALSO hold on its own: defence at the
  // boundary and defence at the point of use, because only one of them has
  // to be missed for a child to meet an empty box.
  const HOSTILE: readonly (readonly [string, Partial<WorldSave>])[] = [
    ['NaN stars', { reputationStars: Number.NaN as never }],
    ['Infinite stars', { reputationStars: Number.POSITIVE_INFINITY as never }],
    ['zero stars', { reputationStars: 0 as never }],
    ['stars off the end', { reputationStars: 99 as never }],
    ['negative stars', { reputationStars: -5 as never }],
    ['fractional stars', { reputationStars: 2.7 as never }],
    ['NaN rolling', { reputationRolling: Number.NaN }],
    ['no animals', { animals: [] }],
  ];

  for (const [label, patch] of HOSTILE) {
    it(`survives ${label}`, () => {
      const save: WorldSave = { ...makeSave('ordinary'), ...patch };
      for (let seed = 1; seed <= 40; seed++) {
        const day = makeDay({ visitorSeed: seed, cleanliness: 0.7 });
        const count = visitorCountFor(save);
        expect(Number.isInteger(count), `${label}: visitor count is ${count}`).toBe(true);
        expect(count).toBeGreaterThan(0);

        const turnout = computeVisitorTurnout(day, save, shopItems);
        expect(turnout.cameCount).toBe(count);
        const amounts = turnout.contributions
          .filter((c) => c.amountMinor > 0)
          .map((c) => c.amountMinor);
        // The one guarantee that must survive anything.
        expect(amounts.length, `${label}: the value box was empty`).toBeGreaterThan(0);
        for (const a of amounts) expectSaneMinor(a, `${label} contribution`);

        const total = amounts.reduce((sum, a) => sum + a, 0);
        expectSaneMinor(total, `${label} total`);
        expect(total).toBeLessThanOrEqual(learning.generator.settlementAmountMaxCoreMinor);
      }
    });
  }

  it('survives an animal whose trust is not a number', () => {
    const save: WorldSave = {
      ...makeSave('ordinary'),
      animals: makeSave('ordinary').animals.map((a) => ({ ...a, trust: Number.NaN })),
    };
    const day = makeDay({ visitorSeed: 3, cleanliness: Number.NaN });
    const turnout = computeVisitorTurnout(day, save, shopItems);
    const amounts = turnout.contributions.filter((c) => c.amountMinor > 0);
    expect(amounts.length).toBeGreaterThan(0);
    for (const c of amounts) expectSaneMinor(c.amountMinor, 'NaN-trust contribution');
    expectSaneMinor(expectedDailyTakingsMinor(day, save, shopItems), 'NaN-trust expectation');
  });
});
