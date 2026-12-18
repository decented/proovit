import { feel } from '@tuning/index';
import type { FrameScene, WorldEvents } from '@world/contract';
import type { QualityTier } from '@world/renderer';

interface FrameSample {
  scene: FrameScene;
  tier: QualityTier;
  count: number;
  totalMs: number;
  longestMs: number;
  longGaps: number;
}

/**
 * One optional visit per request. At most six running totals in memory,
 * with no keeper, device identifiers, wall clock, input or individual frames.
 * Saving and returning to the lobby leaves the result available to the adult.
 */
export class DeviceCheck {
  private next = false;
  private samples?: FrameSample[];

  get pending(): boolean { return this.next; }
  get results(): readonly FrameSample[] | undefined { return this.samples; }

  arm(): void {
    this.samples = undefined;
    this.next = true;
  }

  clear(): void {
    this.next = false;
    this.samples = undefined;
  }

  beginVisit(): WorldEvents['onFrameInterval'] {
    if (!this.next) return;
    this.next = false;
    const samples: FrameSample[] = [];
    this.samples = samples;
    return (scene, tier, ms) => {
      let row = samples.find(s => s.scene === scene && s.tier === tier);
      if (!row) {
        row = { scene, tier, count: 0, totalMs: 0, longestMs: 0, longGaps: 0 };
        samples.push(row);
      }
      row.count++;
      row.totalMs += ms;
      row.longestMs = Math.max(row.longestMs, ms);
      if (ms >= feel.quality.longFrameMs) row.longGaps++;
    };
  }
}
