/**
 * Pure chore-stage state machine — no Three.js, no DOM, no mathematics.
 *
 * Units live either at the source or inside a container. Containers have a
 * capacity and may be latched once physically full. Latching is reversible:
 * exploration must stay safe, so nothing here is ever a one-way door.
 *
 * The lever is ALWAYS pullable (design §4.4). Gating it on a correct
 * arrangement would make the affordance announce the answer, so the stage
 * accepts every pull and leaves classification to the maths model.
 */

import type { StageIntent, StageLayout, StageOutcome, StageSnapshot } from './types';

const ok: StageOutcome = { accepted: true };
const no = (reason: NonNullable<StageOutcome['reason']>): StageOutcome => ({
  accepted: false,
  reason,
});

/** Where a unit is: `null` = at the source, a string = that container, `undefined` = unknown. */
type UnitLocation = string | null | undefined;

export class StageModel {
  private readonly capacity = new Map<string, number>();
  private readonly contents = new Map<string, string[]>();
  private source: string[];
  private readonly latched = new Set<string>();
  private held: string | null = null;

  constructor(private readonly layout: StageLayout) {
    this.source = layout.units.map((u) => u.id);
    for (const c of layout.containers) {
      this.capacity.set(c.id, c.capacity);
      this.contents.set(c.id, []);
    }
  }

  apply(intent: StageIntent): StageOutcome {
    switch (intent.kind) {
      case 'grab':
        return this.grab(intent.unitId);
      case 'drop':
        return this.drop(intent.unitId, intent.targetId);
      case 'cancelGrab':
        return this.cancelGrab(intent.unitId);
      case 'latch':
        return this.latch(intent.containerId);
      case 'unlatch':
        return this.unlatch(intent.containerId);
      case 'pullLever':
        return ok; // always available — see the module comment
    }
  }

  private locate(unitId: string): UnitLocation {
    if (this.source.includes(unitId)) return null;
    for (const [cid, items] of this.contents) if (items.includes(unitId)) return cid;
    return undefined;
  }

  private grab(unitId: string): StageOutcome {
    if (this.held !== null) return no('already-grabbed');
    const where = this.locate(unitId);
    if (where === undefined) return no('unknown-unit');
    if (where !== null && this.latched.has(where)) return no('container-latched');
    this.held = unitId;
    return ok;
  }

  private drop(unitId: string, targetId: string): StageOutcome {
    if (this.held !== unitId) return no('not-grabbed');
    const isSource = targetId === this.layout.sourceId;
    const target = this.contents.get(targetId);
    if (!isSource && !target) return no('unknown-target');
    if (target) {
      if (this.latched.has(targetId)) return no('container-latched');
      // A unit already in this container is being re-dropped into it; that is
      // a no-op move, not an overfill, so it must not trip the capacity check.
      const incoming = target.includes(unitId) ? 0 : 1;
      if (target.length + incoming > (this.capacity.get(targetId) ?? 0)) return no('container-full');
    }
    this.detach(unitId);
    if (isSource) this.source.push(unitId);
    else target!.push(unitId);
    this.held = null;
    return ok;
  }

  private cancelGrab(unitId: string): StageOutcome {
    if (this.held !== unitId) return no('not-grabbed');
    this.held = null;
    return ok;
  }

  private detach(unitId: string): void {
    this.source = this.source.filter((u) => u !== unitId);
    for (const [cid, items] of this.contents) {
      const next = items.filter((u) => u !== unitId);
      if (next.length !== items.length) this.contents.set(cid, next);
    }
  }

  private latch(containerId: string): StageOutcome {
    const items = this.contents.get(containerId);
    if (!items) return no('unknown-target');
    if (this.latched.has(containerId)) return ok;
    if (items.length !== this.capacity.get(containerId)) return no('not-full');
    this.latched.add(containerId);
    return ok;
  }

  private unlatch(containerId: string): StageOutcome {
    if (!this.contents.has(containerId)) return no('unknown-target');
    if (!this.latched.has(containerId)) return no('not-latched');
    this.latched.delete(containerId);
    return ok;
  }

  isFull(containerId: string): boolean {
    const items = this.contents.get(containerId);
    return items !== undefined && items.length === this.capacity.get(containerId);
  }

  snapshot(): StageSnapshot {
    const contents: Record<string, readonly string[]> = {};
    for (const [cid, items] of this.contents) contents[cid] = [...items];
    return {
      contents,
      source: [...this.source],
      latched: [...this.latched],
      grabbed: this.held,
    };
  }
}
