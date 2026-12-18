/**
 * Shell tests: string catalogue hygiene (style guide §3) and the pure
 * coin-decomposition helper. Headless — no DOM is constructed here.
 */

import { describe, expect, it } from 'vitest';
import { shell } from '../../src/content/strings/en-GB/shell';
import { parent } from '../../src/content/strings/en-GB/parent';
import { picnic } from '../../src/content/strings/en-GB/picnic';
import { economy } from '../../src/content/strings/en-GB/economy';
import { decomposeMinor } from '../../src/ui/overlays/coinTray';

const all = { ...shell, ...parent, ...picnic };

// Style-guide §3 banned lexemes + school register (word-boundary matched).
const BANNED = [
  'wrong',
  'incorrect',
  'oops',
  'try again',
  'hurry',
  'quick',
  'streak',
  'missed you',
  'waiting for you',
  "don't go",
  'lonely',
  'sad because',
  'last chance',
  'expires',
  'clever',
  'genius',
  'question',
  'answer',
  'correct',
  'test',
  'score',
  'level',
];

describe('shell + parent string catalogues', () => {
  it('every entry has non-empty text', () => {
    for (const [key, entry] of Object.entries(all)) {
      expect(entry.text.trim().length, key).toBeGreaterThan(0);
    }
  });

  it('no banned lexemes or school register in any player-facing string', () => {
    for (const [key, entry] of Object.entries(all)) {
      const text = entry.text.toLowerCase();
      for (const banned of BANNED) {
        const re = new RegExp(`\\b${banned.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        expect(re.test(text), `"${banned}" in ${key}: "${entry.text}"`).toBe(false);
      }
    }
  });

  it('action/object labels carry an iconId (IconLabel pattern, brief D8)', () => {
    const actionKeys = [
      'shell.lobby.play',
      'shell.lobby.wardrobe',
      'shell.lobby.settings',
      'shell.lobby.parentArea',
      'shell.lobby.newKeeper',
      'shell.create.begin',
      'shell.wardrobe.equip',
      'hud.pause',
      'care.chore.feeding',
      'care.chore.water',
      'care.chore.mucking-out',
      'care.chore.egg-collection',
      'care.board.later',
      'pause.resume',
      'settlement.confirm',
      'shop.buy',
      'shop.pay.commit',
      'shop.change.commit',
      'shop.leave',
      'wholesaler.more',
      'wholesaler.fewer',
      'wholesaler.order',
      'wholesaler.leave',
      'parent.profiles.create',
      'parent.profiles.delete',
      'parent.gate.clear',
    ];
    for (const key of actionKeys) {
      expect(all[key], `${key} missing`).toBeDefined();
      expect(all[key]?.iconId, `${key} lacks iconId`).toBeTruthy();
    }
  });

  it('parent-summary keys exist for every domain (learner-model contract)', () => {
    const domains = ['counting', 'bonds', 'addsub', 'mult', 'div', 'place', 'money', 'fractions'];
    for (const domain of domains) {
      expect(all[`parent.domain.${domain}`], `parent.domain.${domain}`).toBeDefined();
      expect(all[`parent.summary.${domain}.secure`], `secure ${domain}`).toBeDefined();
      expect(all[`parent.summary.${domain}.growing`], `growing ${domain}`).toBeDefined();
    }
  });

  it('parent summary language avoids scores, comparisons, ages and speed (spec §17)', () => {
    const forbidden = [/\d+\s?%/, /\bage\b/i, /\byear\s?\d/i, /\bfaster\b/i, /\bslower\b/i, /\bbehind\b/i, /\bahead\b/i];
    for (const [key, entry] of Object.entries(all)) {
      if (!key.startsWith('parent.summary.')) continue;
      for (const re of forbidden) {
        expect(re.test(entry.text), `${key}: "${entry.text}"`).toBe(false);
      }
    }
  });

  it('no player-facing timer language anywhere in shell strings', () => {
    for (const [key, entry] of Object.entries(all)) {
      expect(/\b(seconds|countdown|timer|time left|remaining)\b/i.test(entry.text), key).toBe(false);
    }
  });
});

describe('shop change wording', () => {
  it('asks for the change as change, and names both amounts when it is out', () => {
    // "what comes back?" never said what was being asked for. And taking the
    // wrong change used to end the sale in silence — the shop knew, recorded
    // it, and told the child nothing.
    const textOf = (key: string): string => {
      const entry = economy[key];
      if (!entry) throw new Error(`missing string: ${key}`);
      return entry.text;
    };
    expect(textOf('shop.change.prompt')).toContain('change');
    const corrected = textOf('shop.change.corrected');
    expect(corrected).toContain('{taken}');
    expect(corrected).toContain('{due}');
    expect(textOf('shop.change.take').trim().length).toBeGreaterThan(0);
  });

  it('corrects without ever saying the child got it wrong (style guide §3.2)', () => {
    for (const key of ['shop.change.prompt', 'shop.change.corrected', 'shop.change.take'] as const) {
      const text = (economy[key]?.text ?? '').toLowerCase();
      for (const banned of [...BANNED, 'mistake']) {
        expect(new RegExp(`\\b${banned}\\b`).test(text), `${key} says "${banned}"`).toBe(false);
      }
    }
  });
});

describe('decomposeMinor (value-box coin layout)', () => {
  const gbp = [1, 2, 5, 10, 20, 50, 100, 200];

  it('sums back to the amount for a spread of values', () => {
    for (const amount of [0, 1, 7, 36, 99, 123, 360, 1234, 2000]) {
      const coins = decomposeMinor(amount, gbp);
      expect(coins.reduce((a, b) => a + b, 0)).toBe(amount);
    }
  });

  it('uses largest denominations first (fewest coins to count)', () => {
    expect(decomposeMinor(388, gbp)).toEqual([200, 100, 50, 20, 10, 5, 2, 1]);
  });

  it('never returns negative or fractional coins', () => {
    const coins = decomposeMinor(736, gbp);
    for (const coin of coins) {
      expect(coin).toBeGreaterThan(0);
      expect(Number.isInteger(coin)).toBe(true);
    }
  });
});
