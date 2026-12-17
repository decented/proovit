/**
 * Milestone registry (developmental-progression brief D9). DATA ONLY.
 *
 * A milestone names broad atom clusters — never one times table, never one
 * animal's "embodiment". Animal unlocks require BOTH a milestone and a wallet
 * price (economy); the animal registry's `unlockRequirements.milestoneId`
 * references these ids. The checking mechanism (`CurriculumGraph.checkMilestone`)
 * ships in v1 even though only the stretch duck consumes it.
 */

import type { MilestoneDef } from '@core/types';

/**
 * The v1 stretch animal gate (farm-park-game-design.md §7).
 *
 * Still names BROAD clusters (D9 — never one table), but with reachability
 * overrides so the pond is a path, not a wall: a quarter of the clusters'
 * atoms showing two unhinted successes across two sessions opens the gate.
 * At the default bar (every atom, six spaced successes, transfer, two-day
 * confirmation) a child was months from ever seeing the offer — the plot
 * only ever teased. The savings gate (£25) still applies on top.
 */
export const duckMilestone: MilestoneDef = {
  id: 'milestone.duck',
  atomClusterIds: ['bonds-to-20', 'tables-cluster-1', 'division-concepts'],
  minState: 'Introduced',
  requireTransfer: false,
  coverageShare: 0.25,
  minUnhintedSuccesses: 2,
  minSessions: 2,
  confirmDelayDays: 0,
};

export const milestones: readonly MilestoneDef[] = [duckMilestone];
