/**
 * Chore invitations must read as sentences, not as templates.
 *
 * The invite strings carry {habitat} and {animals} slots, but both the HUD
 * objective hint and the director's offer chip resolved them with no slots at
 * all, so a child choosing to muck out was told "The {habitat} could do with
 * a tidy". Every slot a chore invite declares has to be fillable from the
 * chore's own habitat.
 */

import { describe, expect, it } from 'vitest';
import { t } from '@content/strings/index';
import { buildChores } from '@core/session/director';
import { choreInviteSlots } from '@content/habitats';

/** Every habitat the four chores can be sent to across a full rotation. */
const habitats = [
  ...new Set(
    Array.from({ length: 12 }, (_, i) => buildChores(i + 1))
      .flat()
      .map((c) => c.habitat),
  ),
];

describe('chore invitations', () => {
  it('leaves no unfilled slot in any chore invite, on any day of the rotation', () => {
    const unfilled: string[] = [];
    for (let day = 1; day <= 12; day++) {
      for (const chore of buildChores(day)) {
        const text = t(`chore.${chore.choreId}.invite`, choreInviteSlots(chore.habitat));
        if (/[{}]/.test(text)) unfilled.push(`day ${day} ${chore.choreId}: ${text}`);
      }
    }
    expect(unfilled).toEqual([]);
  });

  it('names the mucking-out habitat in plain words', () => {
    const text = t('chore.mucking-out.invite', choreInviteSlots('chicken-coop'));
    expect(text).toContain('hen house');
    expect(text).not.toContain('chicken-coop');
  });

  it('has a readable name for every habitat in the rotation', () => {
    expect(habitats.length).toBeGreaterThan(1);
    for (const habitat of habitats) {
      const name = choreInviteSlots(habitat).habitat;
      expect(name, `habitat ${habitat} has no name`).not.toMatch(/[⟦{]/);
      expect(name).not.toBe(habitat);
    }
  });

  it('names the animals that live there, for the chores that ask', () => {
    expect(choreInviteSlots('goat-pen').animals).toBe('goats');
    expect(choreInviteSlots('rabbit-run').animals).toBe('rabbits');
    expect(choreInviteSlots('chicken-coop').animals).toBe('chickens');
  });

  it('falls back to a plain word for an unknown habitat', () => {
    const slots = choreInviteSlots('mystery-shed');
    expect(slots.animals).toBe('animals');
    expect(slots.habitat).not.toMatch(/[⟦{]/);
  });
});
