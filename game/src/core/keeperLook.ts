/**
 * The keeper's look (N-79): what the child chose, kept as ids and turned into
 * colours here. Pure data in and out, so a save with a missing, damaged or
 * future id still opens: whatever cannot be read falls back to the usual keeper.
 * Nothing in this file has a price; looking like yourself is never for sale.
 */

import { feel } from '@tuning/index';
import type { KeeperLook } from './types';

export const LOOK_PARTS = ['skin', 'hairStyle', 'hairColour', 'eyes', 'jumper', 'trousers', 'glasses'] as const;
export type LookPart = (typeof LOOK_PARTS)[number];

/** Every part decided: an id for each. */
export type ResolvedKeeperLook = Readonly<Record<LookPart, string>>;

const L = feel.keeperLook;

/** The ids a part may take, in the order the wardrobe shows them. */
export function lookChoices(part: LookPart): readonly string[] {
  return part === 'hairStyle' ? L.hairStyles : L[part].map((c) => c.id);
}

export function isLookChoice(part: LookPart, id: unknown): id is string {
  return typeof id === 'string' && lookChoices(part).includes(id);
}

/** What a part paints, from its id; `null` for no glasses. */
export function lookHex(part: Exclude<LookPart, 'hairStyle'>, id: string): string | null {
  const list = L[part] as readonly { id: string; hex: string | null }[];
  return (list.find((c) => c.id === id) ?? list.find((c) => c.id === L.defaults[part]))?.hex ?? null;
}

/** Anything stored (or nothing) to a complete look: unknown ids and wrong types become the default. */
export function resolveKeeperLook(raw: unknown): ResolvedKeeperLook {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const out = {} as Record<LookPart, string>;
  for (const part of LOOK_PARTS) {
    const id = from[part];
    out[part] = isLookChoice(part, id) ? id : L.defaults[part];
  }
  return out;
}

/** What is worth saving: only the known ids, or `undefined` when nothing differs from the usual keeper. */
export function tidyKeeperLook(raw: unknown): KeeperLook | undefined {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const kept: Record<string, string> = {};
  for (const part of LOOK_PARTS) {
    const id = from[part];
    if (isLookChoice(part, id) && id !== L.defaults[part]) kept[part] = id;
  }
  return Object.keys(kept).length > 0 ? (kept as KeeperLook) : undefined;
}

/** Whether this is the keeper every farm began with. */
export function isUsualLook(raw: unknown): boolean {
  return tidyKeeperLook(raw) === undefined;
}

/** The colours of the look's tinted zones, as the sculpted people take them. */
export function keeperLookColours(look: ResolvedKeeperLook): {
  skin: string; hair: string; iris: string; shirt: string; trousers: string; frame: string | null;
} {
  return {
    skin: lookHex('skin', look.skin)!,
    hair: lookHex('hairColour', look.hairColour)!,
    iris: lookHex('eyes', look.eyes)!,
    shirt: lookHex('jumper', look.jumper)!,
    trousers: lookHex('trousers', look.trousers)!,
    frame: lookHex('glasses', look.glasses),
  };
}

/** The string key naming a choice, for the wardrobe and for screen readers. */
export function lookNameKey(part: LookPart, id: string): string {
  return `shell.look.${part}.${id}`;
}
