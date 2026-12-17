/**
 * Guards on the direct-manipulation feel constants. These values are versioned
 * hypotheses to be tuned from playtest evidence, but the bounds they sit
 * inside are not negotiable: accessibility floors, and the two BINDING rules
 * that keep the camera still and quantity undistorted while a child reasons.
 */

import { describe, expect, it } from 'vitest';
import { feel, floors } from '@tuning/index';

describe('interaction feel constants', () => {
  it('respects the accessibility target floor', () => {
    expect(feel.interaction.proxyMinTargetPx).toBeGreaterThanOrEqual(floors.minTargetPx);
  });

  it('never moves the camera during manipulation', () => {
    expect(feel.interaction.cameraMoveDuringManipulation).toBe(0);
  });

  it('never shakes the view while the child is reasoning', () => {
    expect(feel.interaction.shakeDuringReasoningPx).toBe(0);
  });

  it('keeps snap short enough to read as causal', () => {
    expect(feel.interaction.snapMs).toBeGreaterThanOrEqual(140);
    expect(feel.interaction.snapMs).toBeLessThanOrEqual(220);
  });

  it('caps overshoot so perceived quantity is never distorted', () => {
    expect(feel.interaction.snapOvershoot).toBeLessThanOrEqual(0.03);
  });

  it('tracks precision objects without smoothing lag', () => {
    expect(feel.interaction.followSmoothing).toBe(0);
  });
});

describe('chore-stage quality budgets', () => {
  it('reduces particle budgets on the low tier', () => {
    expect(feel.quality.particlesChoreCompletionLow).toBeLessThan(
      feel.quality.particlesChoreCompletionHigh,
    );
    expect(feel.quality.particlesGlobalCapLow).toBeLessThan(feel.quality.particlesGlobalCapHigh);
    expect(feel.quality.particlesRoutinePlacementLow).toBeLessThanOrEqual(
      feel.quality.particlesRoutinePlacementHigh,
    );
  });

  it('keeps completion restrained rather than celebratory', () => {
    // Research §10: routine placement 0-6, completion 8-16. No full-screen confetti.
    expect(feel.quality.particlesChoreCompletionHigh).toBeLessThanOrEqual(16);
  });

  it('warns above the draw-call target rather than at it', () => {
    expect(feel.quality.choreSceneDrawCallWarn).toBeGreaterThan(feel.quality.choreSceneDrawCallTarget);
  });
});
