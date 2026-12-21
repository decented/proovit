import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { launchPlaytest } from './playtest-browser.mjs';

const base = process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5429/';
const DAY = 86_400_000;
const FACTS = [
  [2, 10],
  [3, 10],
  [4, 10],
];

// A legitimate spaced-review simulation: use the production scheduler to
// earn mastery from unassisted, correctly answered retrievals on separate
// dates. Only the farming history is simulated. Every Yard job below is
// completed through its normal visible controls in an isolated browser.
async function farmEvidence(profileId) {
  const cacheDir = await mkdtemp(join(tmpdir(), 'proovit-measure-fixture-'));
  let vite;
  try {
    vite = await createServer({
      mode: 'countryside',
      cacheDir,
      server: { middlewareMode: true, hmr: false, watch: null },
    });
    const { initItemState, applyOutcome } = await vite.ssrLoadModule('/src/core/scheduler/stability.ts');
    const { atoms } = await vite.ssrLoadModule('/src/content/atoms.ts');
    const start = Date.now() - 62 * DAY;
    const items = [],
      records = [];
    for (const [a, b] of FACTS) {
      const atomId = `mult.fact.${a}x${b}`;
      const atom = atoms.find((item) => item.id === atomId);
      assert.ok(atom);
      const cueItemId = `${atomId}#equal-groups`;
      const familyId = atom.factFamilyId;
      const result = a * b;
      let state = initItemState({
        profileId,
        atomId,
        cueItemId,
        familyId,
        difficultyDefault: atom.difficultyDefault,
      });
      for (let day = 0; day < 24; day++) {
        const timestamp = start + day * 2 * DAY;
        const elapsed = day === 0 ? null : (2 * DAY) / 1000;
        const seq = day * FACTS.length + FACTS.findIndex(([x, y]) => x === a && y === b) + 1;
        const record = {
          recordId: 'test-measure-farm-' + seq,
          schemaVersion: 1,
          appVersion: 'playtest',
          modelVersion: 'playtest',
          contentVersion: 'playtest',
          profileId,
          sessionId: 'simulated-farm-day-' + day,
          seq,
          timestamp,
          gameDay: day + 1,
          dayPhase: 'morning',
          task: {
            instanceId: 'simulated-equal-groups-' + seq,
            templateId: 'simulated-equal-groups',
            templateVersion: '1',
            seed: seq,
            contentHash: 'simulated',
            atomIds: [atomId],
            cueItemId,
            familyId,
            promptForm: 'equal-groups',
            representation: 'animal-manipulative',
            symbolicAlongside: true,
            stage: 'M1',
            contextTags: ['farm'],
            contextFamily: 'feeding',
            numericalParams: { groups: a, perGroup: b, total: result },
            difficultyBand: 1,
            languageDemand: 'none',
            interactionDemand: 'tap',
            demands: {},
            transferDistance: 'none',
            unknownSlot: 'total',
            scenarioTag: 'feeding',
            worldId: 'little-acres',
          },
          selection: {
            purpose: day === 0 ? 'new' : 'due',
            schedulerReason: 'documented simulated spaced retrieval',
            reasonCodes: [],
            predictedRecall: null,
            previousIntervalSeconds: elapsed,
            contextNovelty: 'practised',
            delayedRecallOpportunity: day > 0,
            longDelay: day > 0,
            lowEvidentialWeight: false,
            isBridgeItem: false,
            isDelayedCheck: day > 0,
          },
          response: {
            firstResponse: result,
            finalResponse: result,
            correct: true,
            selfCorrected: false,
            evidenceCredit: 1,
            errorType: null,
            matchedErrorRules: [],
            errorClass: 'none',
            strategyObservations: [],
            scored: true,
            postErrorRetest: false,
            completionState: 'completed',
          },
          support: {
            hints: [],
            assistLevel: 0,
            scaffoldLevel: 'C',
            scaffolds: null,
            workedSolutionShown: false,
            usedManipulative: false,
            representationRevealCount: 0,
          },
          interaction: {
            latency: {
              decisionMs: 1500,
              executionMs: 900,
              excludedMs: 0,
              interactionDemand: 'tap',
              renderReadyAt: 0,
              firstActionAt: 1500,
              submittedAt: 2400,
              interrupted: false,
              backgroundMs: 0,
            },
            misdropCount: 0,
            undoCount: 0,
            nearMissCount: 0,
            dragCancellations: 0,
            instructionReplays: 0,
            randomSearch: false,
            adaptation: {
              presentationModesOffered: [],
              presentationModesUsed: [],
              inputMode: 'tapToPlace',
              adaptationReasonsActive: [],
              accessDiscountApplied: 0,
              childRelativeLatencyZ: null,
            },
          },
          stateBefore: [],
          stateAfter: [],
          modelDeltaSummary: {},
        };
        state = applyOutcome(state, record);
        records.push(record);
      }
      assert.ok(
        ['secure', 'durable', 'maintenance'].includes(state.masteryState),
        `${atomId} should be fluent: ${state.masteryState}`,
      );
      items.push(state);
    }
    return { items, records };
  } finally {
    await vite?.close();
    await rm(cacheDir, { recursive: true, force: true });
  }
}

async function readProfile(page, profileId) {
  return page.evaluate(async (id) => {
    const read = (req) =>
      new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    const db = await read(indexedDB.open('little-acres'));
    try {
      const [profiles, items, evidence, journey] = await Promise.all([
        read(db.transaction('profiles').objectStore('profiles').getAll()),
        read(db.transaction('items').objectStore('items').getAll()),
        read(db.transaction('evidence').objectStore('evidence').getAll()),
        id
          ? read(
              db
                .transaction('meta')
                .objectStore('meta')
                .get('journey.' + id),
            )
          : undefined,
      ]);
      return {
        profiles,
        items: items.filter((i) => !id || i.profileId === id),
        evidence: evidence.filter((i) => !id || i.profileId === id),
        journey: journey?.current,
      };
    } finally {
      db.close();
    }
  }, profileId);
}

async function installEvidence(page, fixture) {
  await page.evaluate(async ({ items, records }) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('little-acres');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      const tx = db.transaction(['items', 'evidence'], 'readwrite');
      for (const item of items) tx.objectStore('items').put(item);
      for (const record of records) tx.objectStore('evidence').put(record);
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }, fixture);
}

const browser = await launchPlaytest(false, false);
try {
  const page = await browser.newPage({ viewport: { width: 950, height: 680 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const yard = page.locator('[data-land-target="builders-yard"]:visible');
  const prompt = page.locator('.place-message');
  async function message(part) {
    await prompt.filter({ hasText: part }).waitFor();
  }
  async function action(id) {
    const visible = page.locator(`.place-game [data-action="${id}"]:visible`);
    if (await visible.count()) {
      await visible.first().click();
    } else {
      await button('Actions').click();
      await page.locator(`.place-list[open] [data-action="${id}"]`).click();
    }
  }
  async function createKeeper(name, second = false) {
    await yard.waitFor();
    await button('Keepers').click();
    if (second) await button('New keeper').click();
    await page.locator('input').first().fill(name);
    await button('Straight into play').click();
    await yard.waitFor();
  }
  async function enter() {
    await yard.click();
    await page.locator('.place-game[data-place="builders-yard"] canvas').waitFor();
  }
  async function zoomOut() {
    await button('Zoom out').click();
    await yard.waitFor();
  }

  await page.goto(base);
  await createKeeper('Moss');
  const first = (await readProfile(page)).profiles.find((profile) => profile.displayName === 'Moss');
  assert.ok(first);
  await installEvidence(page, await farmEvidence(first.profileId));
  await page.reload();
  const seeded = await readProfile(page, first.profileId);
  assert.equal(seeded.items.length, 3);
  assert.equal(seeded.evidence.length, FACTS.length * 24);

  await enter();
  // Demonstrate the same keeper gets the fluent grouping challenge and the
  // beginner length challenge. Do not complete the grouping job.
  await action('bay-boat');
  await message('3 rows of 3');
  await action('bay-back');
  await action('bay-bridge');
  await message('3-unit gap');
  await page.screenshot({ path: '/tmp/proovit-measure-beginner.png' });
  await action('bay-span-1');
  await action('bay-cross-test');
  await message('2 spaces of water');
  await action('bay-span-1');
  await action('bay-cross-test');
  await message('1 space of water');
  await action('bay-bridge-help');
  await message('floating markers');
  await page.screenshot({ path: '/tmp/proovit-measure-help.png' });
  await action('bay-span-1');
  await action('bay-cross-test');
  await message('cart can cross');
  await action('bay-cart');
  await action('bay-new-bridge');
  await message('4-unit gap');
  await action('bay-span-2');
  await action('bay-span-2');
  await action('bay-cross-test');
  await message('cart can cross');
  await action('bay-new-bridge');
  await message('5-unit gap');
  await action('bay-span-2');
  await action('bay-span-3');
  await action('bay-cross-test');
  await message('cart can cross');
  await action('bay-new-bridge');
  await message('6-unit gap');
  await page.screenshot({ path: '/tmp/proovit-measure-harder.png' });

  await zoomOut();
  await page.reload();
  await enter();
  await action('bay-bridge');
  await message('6-unit gap');
  const advanced = await readProfile(page, first.profileId);
  assert.equal(advanced.journey.practical.length.level, 2);
  assert.equal(advanced.journey.practical.length.successes, 3);
  assert.equal(advanced.journey.valley['builders-yard'].jobs, 3);
  assert.equal(advanced.journey.valley['builders-yard'].gifts, 3);
  assert.equal(advanced.journey.valley['builders-yard'].data.bridge.target, 6);
  assert.deepEqual(advanced.items, seeded.items, 'measurement must preserve the multiplication item states');
  assert.deepEqual(
    advanced.evidence,
    seeded.evidence,
    'measurement must preserve the simulated farm evidence',
  );
  await action('bay-back');
  await action('bay-boat');
  await message('3 rows of 3');
  await action('bay-back');
  // A fluent equal-groups history and progress in length must not skip the first balance.
  await action('bay-crane');
  await message('Balance 2 stones');
  await action('bay-weight-3');
  await action('bay-crane-test');
  await message('take away 1');
  await action('bay-crane-undo');
  await action('bay-weight-2');
  await action('bay-crane-test');
  await message('Both sides match');
  await action('bay-hoist-yard');
  await message('builders');
  await zoomOut();
  await page.reload();
  await yard.waitFor();
  const balanced = await readProfile(page, first.profileId);
  assert.equal(balanced.journey.practical.balance.level, 1);
  assert.equal(balanced.journey.practical.balance.successes, 1);
  assert.equal(balanced.journey.practical.balance.independent, 0);
  assert.deepEqual(balanced.journey.practical.length, advanced.journey.practical.length);
  assert.deepEqual(balanced.items, seeded.items);
  assert.deepEqual(balanced.evidence, seeded.evidence);
  await createKeeper('Reed', true);
  await enter();
  await action('bay-bridge');
  await message('3-unit gap');
  await action('bay-back');
  await action('bay-boat');
  await message('1 row of 3');
  const all = (await readProfile(page)).profiles;
  const second = all.find((profile) => profile.displayName === 'Reed');
  assert.ok(second, 'a separate keeper was created');
  const independent = await readProfile(page, second.profileId);
  assert.equal(independent.items.length, 0);
  assert.equal(independent.journey.practical?.balance?.successes ?? 0, 0);
  assert.equal(independent.journey.valley['builders-yard'].data.bridge.target, 3);
  assert.equal(independent.journey.practical?.length?.successes ?? 0, 0);
  assert.equal(independent.journey.valley['builders-yard'].gifts, 0);
  assert.deepEqual(errors, []);
  console.log(
    'Simulated farm fluency and real Yard gameplay: independent skill levels, feedback, hints, harder repeated measurement, save/reload, untouched farm learning and separate keepers passed.',
  );
} finally {
  await browser.close();
}
