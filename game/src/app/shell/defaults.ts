/**
 * Default AccessibilityPreferences for a new profile (accessibility brief:
 * speech + captions default on; reducedMotion defaults to the OS setting;
 * volumes from feel.sound; joystick/tap-to-place off until chosen/offered).
 */

import { newId } from '../ids';
import { hash32 } from '@core/rng';
import type { Profile, AccessibilityPreferences } from '@core/types';
import { feel } from '@tuning/index';

export const PREFS_SCHEMA_VERSION = 1;

export function defaultPreferences(): AccessibilityPreferences {
  return {
    schemaVersion: PREFS_SCHEMA_VERSION,
    instructionSpeech: true,
    captions: true,
    textScale: 1.0,
    easierReading: false,
    highContrast: false,
    reducedMotion:
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    musicVolume: feel.sound.musicDefault,
    effectsVolume: feel.sound.effectsDefault,
    speechVolume: feel.sound.speechDefault,
    inputMode: 'auto',
    virtualJoystick: false,
    tapToPlace: false,
    muteAll: false,
    lowStressMode: false,
    visualQuality: 'auto',
  };
}

export function createKeeperProfile(displayName: string, farmName: string, createdAtUtc: number): Profile {
  const profileId = newId();
  return {profileId, displayName, farmName, createdAtUtc, avatarSeed:hash32(profileId), settings:defaultPreferences()};
}
