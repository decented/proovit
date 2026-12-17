/**
 * Economy tests — deterministic seeded payments, settlement tiers, tiered
 * consequences, the no-hunger guarantee, wallet maths, display conversion.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { GameDayState, MasteryTier, WorldSave } from '@core/types';
import { startGateVisit, latchGateVisit, visitTimeLeft } from '@core/economy/gateVisit';
import { feel, learning } from '@tuning/index';
import {
  addDiscrepancy,
  convertForDisplay,
  createWallet,
  credit,
  enumerateDenominations,
  noticeDiscrepancy,
  purchase,
  resolveDiscrepancy,
} from '@core/economy/wallet';
import {
  computeVisitorPayments,
  computeVisitorTurnout,
  paymentMeanMinor,
  updateReputation,
  visitorCountFor,
} from '@core/economy/payments';
import {
  buildSettlement,
  buildSettlementFor,
  completeSettlement,
  groupPayments,
  settlementTierFor,
  surfaceStandingDiscrepancies,
} from '@core/economy/settlement';
import {
  canFeedAllAnimals,
  createEconomyPort,
  dailyBagsNeeded,
  planCareConsequence,
  planConsequence,
} from '@core/economy/consequences';
import { chores as choreStrings } from '@content/strings/en-GB/chores';
import { animalRegistry, goatDef, starterSpecies } from '@content/animals';
import { shopItems } from '@content/shop';
import { wholesalerItems } from '@content/wholesaler';
import { gbp, illustrativeMajorPerGbp, sats, usd } from '@content/currencies';

function makeDay(over: Partial<GameDayState> = {}): GameDayState {
  return {
    dayNumber: 3,
    phase: 'settlement',
    chores: [],
    visitorSeed: 123456,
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

function makeSave(over: Partial<WorldSave> = {}): WorldSave {
  return {
    schemaVersion: 1,
    profileId: 'p1',
    dayState: makeDay(),
    wallet: createWallet(),
    inventory: {
      supplies: { 'feed-bag-goat': 2, 'feed-bag-rabbit': 1, 'grain-bag': 1 },
      owned: [],
      placedDecorations: {},
      equippedCostume: null,
      pendingDeliveries: [],
    },
    animals: [
      { animalId: 'a1', speciesId: 'goat', name: 'Bramble', trust: 0.8, mood: 'content', fedToday: false, wateredToday: false },
      { animalId: 'a2', speciesId: 'rabbit', name: 'Hazel', trust: 0.7, mood: 'content', fedToday: false, wateredToday: false },
    ],
    habitatCleanliness: {},
    reputationStars: 3,
    reputationRolling: 0.5,
    unlockedSpecies: [...starterSpecies],
    totalsHistory: [],
    lastPlayedUtc: 0,
    ...over,
  };
}

describe('visitor payments (pure, seeded — motivation D7)', () => {
  it('identical inputs produce identical outputs', () => {
    const day = makeDay();
    const save = makeSave();
    const a = computeVisitorPayments(day, save, shopItems);
    const b = computeVisitorPayments(day, save, shopItems);
    expect(a).toEqual(b);
    const port = createEconomyPort({ shopItems, animals: animalRegistry, wholesalerItems });
    expect(port.computeVisitorPayments(day, save)).toEqual(a);
  });

  it('only the visitors who left something put a coin in the box', () => {
    const save = makeSave();
    const day = makeDay();
    const turnout = computeVisitorTurnout(day, save, shopItems);
    const payments = computeVisitorPayments(day, save, shopItems);
    // Value for value: everyone gets in, not everyone pays, and the box only
    // ever holds what was actually left in it.
    expect(turnout.cameCount).toBe(visitorCountFor(save));
    expect(payments).toHaveLength(turnout.gaveCount);
    expect(turnout.gaveCount).toBeLessThanOrEqual(turnout.cameCount);
    expect(payments.every((p) => Number.isInteger(p) && p > 0)).toBe(true);
  });

  it('never sends the child to an empty value box', () => {
    // A day with no coins at all would leave the counting task with nothing
    // to count, so a floor of givers is guaranteed whatever the seed says.
    for (let seed = 1; seed <= 200; seed++) {
      const turnout = computeVisitorTurnout(makeDay({ visitorSeed: seed }), makeSave(), shopItems);
      expect(turnout.gaveCount).toBeGreaterThanOrEqual(
        Math.min(turnout.cameCount, feel.payments.minGiversPerDay),
      );
    }
  });

  it('stays within the variation band — or exactly double it, for a returner', () => {
    const day = makeDay();
    const save = makeSave();
    const mean = paymentMeanMinor(day, save, shopItems);
    const band = feel.payments.variationBand;
    const lo = Math.ceil(mean * (1 - band));
    const hi = Math.floor(mean * (1 + band));
    for (const c of computeVisitorTurnout(day, save, shopItems).contributions) {
      if (c.kind === 'first-visit') {
        expect(c.amountMinor).toBe(0);
      } else if (c.kind === 'came-back') {
        // Settling up for the free visit as well: one band amount, twice.
        expect(c.amountMinor).toBeGreaterThanOrEqual(lo * 2);
        expect(c.amountMinor).toBeLessThanOrEqual(hi * 2);
      } else {
        expect(c.amountMinor).toBeGreaterThanOrEqual(lo);
        expect(c.amountMinor).toBeLessThanOrEqual(hi);
      }
    }
  });

  it('nobody can come back on the farm\'s very first day', () => {
    const turnout = computeVisitorTurnout(makeDay({ dayNumber: 1 }), makeSave(), shopItems);
    expect(turnout.cameBackCount).toBe(0);
  });

  it('pays the same for the same care across an overnight return and every gate position', () => {
    const save = makeSave();
    for (const daysCompleted of [0,3]) {
      const farm = {...save, daysCompleted};
      for (let visitorSeed=0; visitorSeed<32; visitorSeed++) {
        const start = makeDay({visitorSeed, dayNumber:1, gateOpen:true});
        const later = {...start, dayNumber:2, gateOpen:false};
        expect(computeVisitorTurnout(later,farm,shopItems)).toEqual(computeVisitorTurnout(start,farm,shopItems));
      }
    }
  });

  it('opens the same box at 30 seconds or eight hours, across closure, reload and extra jobs', () => {
    const save = makeSave(), day = makeDay({phase:'gatesOpen',gateOpen:true});
    const visit = startGateVisit(day,save,shopItems,1_000);
    expect(visitTimeLeft(visit,30_999)).toBe(1);
    expect(visitTimeLeft(visit,31_000)).toBe(0);
    const closed = latchGateVisit(visit,false,11_000);
    expect(visitTimeLeft(closed,90_000)).toBe(20_000);
    const reopened = latchGateVisit(JSON.parse(JSON.stringify(closed)),true,90_000);
    expect(visitTimeLeft(reopened,109_999)).toBe(1);
    expect(visitTimeLeft(reopened,110_000)).toBe(0);
    const afterHours = latchGateVisit(reopened,false,90_000+8*3_600_000);
    expect(afterHours.openMs).toBe(30_000);
    expect(afterHours.turnout).toEqual(visit.turnout);
    expect(afterHours.expectedMinor).toBe(visit.expectedMinor);
    expect(afterHours.careScore).toBe(visit.careScore);
  });

  it('keeps the day total inside the core-tier totalling range', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const total = computeVisitorPayments(
        makeDay({ visitorSeed: seed }),
        makeSave(),
        shopItems,
      ).reduce((sum, p) => sum + p, 0);
      expect(total).toBeLessThanOrEqual(learning.generator.settlementAmountMaxCoreMinor);
    }
  });

  it('caps enjoyed moments — grinding moments cannot farm income', () => {
    const save = makeSave();
    const atCap = computeVisitorPayments(
      makeDay({ momentsEnjoyed: feel.payments.maxMomentsCounted }),
      save,
      shopItems,
    );
    const wayOver = computeVisitorPayments(makeDay({ momentsEnjoyed: 500 }), save, shopItems);
    expect(wayOver).toEqual(atCap);
  });

  it('never calls Math.random or Date.now anywhere in economy/session/evidence', () => {
    const dirs = ['src/core/economy', 'src/core/session', 'src/core/evidence'];
    for (const dir of dirs) {
      for (const file of readdirSync(join(process.cwd(), dir))) {
        const raw = readFileSync(join(process.cwd(), dir, file), 'utf8');
        // Strip comments so prose like "never call Math.random" doesn't trip the check.
        const source = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        expect(source, `${dir}/${file}`).not.toContain('Math.random(');
        expect(source, `${dir}/${file}`).not.toContain('Date.now(');
        expect(source, `${dir}/${file}`).not.toContain('new Date(');
      }
    }
  });

  it('updates reputation as a rolling blend, one day cannot crater it', () => {
    const dropped = updateReputation(0.9, 0);
    expect(dropped.rolling).toBeCloseTo(0.9 - 0.9 / feel.reputation.smoothingDays);
    expect(dropped.stars).toBeGreaterThanOrEqual(3);
    const raised = updateReputation(0.5, 1);
    expect(raised.rolling).toBeGreaterThan(0.5);
    expect(raised.stars).toBeGreaterThanOrEqual(1);
    expect(raised.stars).toBeLessThanOrEqual(5);
  });
});

describe('settlement (tier from money-skill mastery — farm-park-game-design.md §4.2)', () => {
  const amounts = [250, 250, 250, 300, 300, 350];

  it('maps mastery tiers onto scaffolding tiers', () => {
    expect(settlementTierFor('learning')).toBe('counting');
    expect(settlementTierFor('consolidating')).toBe('grouped');
    expect(settlementTierFor('fluent')).toBe('stretch');
  });

  it('grouped and stretch require multiplication readiness, not just totalling (G-14)', () => {
    // A child who totals fluently by counting-on but has never met a times
    // table must NOT be shown "5 × 50p" — the numbers stay real, the
    // presentation drops to counting every coin.
    expect(settlementTierFor('consolidating', false)).toBe('counting');
    expect(settlementTierFor('fluent', false)).toBe('counting');
    expect(settlementTierFor('consolidating', true)).toBe('grouped');
    expect(settlementTierFor('fluent', true)).toBe('stretch');
  });

  it('differs by mastery tier via the single tier API', () => {
    const learnerState = {} as never;
    const tiers: MasteryTier[] = ['learning', 'consolidating', 'fluent'];
    const multSecure = { atomMasteryState: () => 'ConceptSecure' as const };
    const built = tiers.map((tier) =>
      buildSettlementFor(
        { masteryTier: () => tier, ...multSecure },
        learnerState,
        amounts,
        1200,
        ['mult.fact.2x5'],
      ),
    );
    expect(built.map((s) => s.tier)).toEqual(['counting', 'grouped', 'stretch']);
    // Only the stretch tier carries the yesterday comparison.
    expect(built[0]!.yesterdayTotalMinor).toBeNull();
    expect(built[1]!.yesterdayTotalMinor).toBeNull();
    expect(built[2]!.yesterdayTotalMinor).toBe(1200);
  });

  it('a consolidating totaller with no mult evidence settles by counting (G-14)', () => {
    const learnerState = {} as never;
    const s = buildSettlementFor(
      {
        masteryTier: () => 'consolidating',
        atomMasteryState: () => 'NotIntroduced' as const,
      },
      learnerState,
      amounts,
      1200,
      ['mult.fact.2x5', 'mult.fact.3x4'],
    );
    expect(s.tier).toBe('counting');
  });

  it('groups payments cleanly for the grouped tier', () => {
    const s = buildSettlement(amounts, 'grouped', null);
    expect(s.totalMinor).toBe(1700);
    const groups = groupPayments(s.payments);
    expect(groups.reduce((n, g) => n + g.count, 0)).toBe(amounts.length);
    expect(groups).toContainEqual({ count: 3, amountMinor: 250 });
    expect(groups).toContainEqual({ count: 2, amountMinor: 300 });
  });

  it('seeded payments cluster into few distinct amounts (clean grouping)', () => {
    const payments = computeVisitorPayments(makeDay(), makeSave(), shopItems);
    const distinct = new Set(payments);
    expect(distinct.size).toBeLessThanOrEqual(3);
  });

  it('credits the wallet exactly once on completion', () => {
    const s = buildSettlement(amounts, 'counting', null);
    const first = completeSettlement(createWallet(), s);
    expect(first.wallet.balanceMinor).toBe(1700);
    expect(first.settlement.completed).toBe(true);
    const again = completeSettlement(first.wallet, first.settlement);
    expect(again.wallet.balanceMinor).toBe(1700);
  });

  it('surfaces unnoticed discrepancies at settlement (fluent safety net)', () => {
    let wallet = credit(createWallet(), 1000);
    wallet = addDiscrepancy(wallet, 'd1', -120);
    const { wallet: after, surfaced } = surfaceStandingDiscrepancies(wallet);
    expect(surfaced).toEqual([{ id: 'd1', amountMinor: -120 }]);
    expect(after.discrepancies[0]!.noticed).toBe(true);
    // Already-noticed entries are not surfaced twice.
    expect(surfaceStandingDiscrepancies(after).surfaced).toEqual([]);
  });
});

describe('tiered consequences (farm-park-game-design.md §4.5)', () => {
  const ctx = {
    kind: 'overpayment' as const,
    amountMinor: -50,
    discrepancyId: 'd-test',
  };

  it('learning tier: caught in the moment, no world-side event', () => {
    expect(planConsequence('learning', ctx)).toBeNull();
  });

  it('consolidating tier: nudge queued after N activities', () => {
    const e = planConsequence('consolidating', ctx);
    expect(e?.kind).toBe('callback');
    expect(e?.afterActivities).toBe(feel.consequences.nudgeDelayActivities);
  });

  it('fluent tier: standing wallet discrepancy / surplus stack', () => {
    const walletSide = planConsequence('fluent', ctx);
    expect(walletSide?.kind).toBe('walletDiscrepancy');
    expect(walletSide?.walletDeltaMinor).toBe(-50);
    const orderSide = planConsequence('fluent', {
      kind: 'over-order',
      itemKind: 'feed-bag-goat',
      quantityDelta: 4,
      discrepancyId: 'd2',
    });
    expect(orderSide?.kind).toBe('surplusStack');
    expect(orderSide?.inventoryDelta).toEqual({ 'feed-bag-goat': 4 });
  });

  it('care chores get the same tiering: nothing while learning, a diegetic nudge after (G-16)', () => {
    // A care task whose error was let through (second identical commit).
    expect(planCareConsequence('learning', 'water')).toBeNull();
    const consolidating = planCareConsequence('consolidating', 'water');
    expect(consolidating?.kind).toBe('careNudge');
    expect(consolidating?.choreId).toBe('water');
    expect(consolidating?.afterActivities).toBe(feel.consequences.nudgeDelayActivities);
    // Fluent: the world mentions it later still — noticed, never announced.
    const fluent = planCareConsequence('fluent', 'mucking-out');
    expect(fluent?.kind).toBe('careNudge');
    expect(fluent?.afterActivities).toBe(feel.consequences.fluentCareNudgeDelayActivities);
    // Every care chore's nudge has its string in the catalogue.
    for (const choreId of ['feeding', 'water', 'mucking-out', 'egg-collection'] as const) {
      expect(choreStrings[`care.consequence.${choreId}`]?.text).toBeTruthy();
    }
  });

  it('PROPERTY: no animal can go hungry from a wrong wholesaler order at any tier', () => {
    const port = createEconomyPort({ shopItems, animals: animalRegistry, wholesalerItems });
    const tiers: MasteryTier[] = ['learning', 'consolidating', 'fluent'];
    const feedKinds = wholesalerItems.filter((w) => w.species).map((w) => w.itemKind);
    for (const _tier of tiers) {
      for (const feedKind of feedKinds) {
        for (let orderedBags = 0; orderedBags < 4; orderedBags++) {
          // The child's order was wrong at this tier: the morning starts
          // with whatever the (possibly zero) order left in the barn.
          let save = makeSave({
            inventory: {
              supplies: { [feedKind]: orderedBags },
              owned: [],
              placedDecorations: {},
              equippedCostume: null,
              pendingDeliveries: [],
            },
          });
          for (const kind of feedKinds) {
            save = port.emergencyTopUp(save, kind);
          }
          expect(canFeedAllAnimals(save, animalRegistry, wholesalerItems)).toBe(true);
        }
      }
    }
  });

  it('daily bag needs are whole numbers for the starter herds', () => {
    expect(dailyBagsNeeded(goatDef)).toBe(2);
    for (const def of animalRegistry) {
      expect(Number.isInteger(dailyBagsNeeded(def))).toBe(true);
    }
  });
});

describe('wallet maths (integer minor units — decisions.md A-11)', () => {
  it('computes change for the coin tray with greedy denominations', () => {
    const wallet = credit(createWallet(), 500);
    const result = purchase(wallet, 350, gbp, 500);
    expect(result.ok).toBe(true);
    expect(result.wallet.balanceMinor).toBe(150);
    expect(result.changeMinor).toBe(150);
    expect(result.changeCoins).toEqual([100, 50]);
  });

  it('breaks awkward amounts into valid coins that sum correctly', () => {
    const coins = enumerateDenominations(188, gbp.denominationsMinor);
    expect(coins.reduce((s, c) => s + c, 0)).toBe(188);
    expect(coins.every((c) => gbp.denominationsMinor.includes(c))).toBe(true);
  });

  it('refuses a purchase on insufficient funds without state change', () => {
    const wallet = credit(createWallet(), 100);
    const result = purchase(wallet, 350, gbp);
    expect(result.ok).toBe(false);
    expect(result.wallet).toBe(wallet);
  });

  it('discrepancy ledger: standing error is applied, noticeable, reversible', () => {
    let wallet = credit(createWallet(), 1000);
    wallet = addDiscrepancy(wallet, 'd1', -120);
    expect(wallet.balanceMinor).toBe(880);
    expect(wallet.discrepancies).toEqual([{ id: 'd1', amountMinor: -120, noticed: false }]);
    wallet = noticeDiscrepancy(wallet, 'd1');
    expect(wallet.discrepancies[0]!.noticed).toBe(true);
    wallet = resolveDiscrepancy(wallet, 'd1');
    expect(wallet.balanceMinor).toBe(1000);
    expect(wallet.discrepancies).toEqual([]);
  });

  it('resolving a shortfall bigger than the wallet gives back only what was taken', () => {
    // `debit` clamps at zero so a child never sees a negative wallet. That
    // clamp used to be invisible to the ledger: a 120p shortfall against a
    // 30p wallet removed 30p and recorded 120p, so putting it right handed
    // back 120p and minted 90p out of nothing. Reachable by overpaying at
    // the shop for something that nearly emptied the wallet.
    let wallet = credit(createWallet(), 30);
    wallet = addDiscrepancy(wallet, 'd1', -120);
    expect(wallet.balanceMinor).toBe(0);
    wallet = resolveDiscrepancy(wallet, 'd1');
    expect(wallet.balanceMinor).toBe(30);
    expect(wallet.discrepancies).toEqual([]);
  });

  it('a discrepancy applied and resolved always returns the wallet exactly where it started', () => {
    for (const start of [0, 5, 30, 120, 999]) {
      for (const amount of [-500, -120, -1, 0, 1, 120, 500]) {
        const before = credit(createWallet(), start);
        const after = resolveDiscrepancy(addDiscrepancy(before, 'd', amount), 'd');
        expect(after.balanceMinor, `start ${start}, discrepancy ${amount}`).toBe(start);
        expect(after.discrepancies).toEqual([]);
      }
    }
  });

  it('converts GBP-minor for display with fixed illustrative rates', () => {
    expect(convertForDisplay(100, usd, illustrativeMajorPerGbp['USD']!)).toBe(125);
    expect(convertForDisplay(100, sats, illustrativeMajorPerGbp['SATS']!)).toBe(2500);
    expect(convertForDisplay(250, usd, illustrativeMajorPerGbp['USD']!)).toBe(313);
  });

  it('formats currencies without float artefacts', () => {
    expect(gbp.format(1234)).toBe('£12.34');
    expect(gbp.format(100000)).toBe('£1,000.00');
    expect(sats.format(2500)).toBe('2,500 sats');
  });
});
