import type { scoutBot } from './art';

// Each key eases from the one before it: duration, distance from home along the heading,
// body yaw, head yaw, head pitch, lamp glow, wheel steering. Yaw only changes while the distance
// is zero and the wheels are fully steered; steering only changes while parked.
type Key = readonly [number, number, number, number, number, number, number];

const first = 0.95;
const second = -1.15;
const home: Key = [0, 0, first, 0, 0, 0.65, 0];
const keys: readonly Key[] = [
  // Look ahead, roll out diagonally, then inspect with a double blink.
  [0.3, 0, first, 0, 0.12, 0.65, 0],
  [1.45, 0.72, first, 0, 0.04, 0.65, 0],
  [0.35, 0.72, first, 0, 0.16, 0.65, 0],
  [0.25, 0.72, first, 0, 0.16, 1.15, 0],
  [0.25, 0.72, first, 0, 0.16, 0.65, 0],
  [0.25, 0.72, first, 0, 0.16, 1.15, 0],
  [0.35, 0.72, first, 0, 0.16, 0.65, 0],
  [0.5, 0.72, first, -0.45, 0.14, 0.65, 0],
  [0.6, 0.72, first, 0.35, 0.14, 0.65, 0],
  // Check over its shoulder and reverse home.
  [0.6, 0.72, first, 1.15, 0, 0.65, 0],
  [0.35, 0.72, first, 1.15, 0, 0.65, 0],
  [0.45, 0.72, first, 0, 0, 0.65, 0],
  [1.7, 0, first, 0, 0, 0.65, 0],
  [0.4, 0, first, 0, 0, 0.65, 0],
  // Scan round, stopping to say hello to the viewer.
  [0.55, 0, first, -0.95, 0, 0.65, 1],
  [1, 0, 0, -0.3, 0, 0.65, 1],
  [0.8, 0, 0, 0, -0.08, 0.95, 1],
  [0.45, 0, 0, -0.75, 0, 0.65, 1],
  [1.1, 0, second, 0, 0, 0.65, 1],
  // A shorter, differently timed excursion.
  [0.4, 0, second, 0, 0.12, 0.65, 0],
  [1.3, 0.52, second, 0, 0.05, 0.65, 0],
  [0.7, 0.52, second, 0, 0.18, 1.05, 0],
  [0.7, 0.52, second, 0.4, 0.16, 0.65, 0],
  [0.8, 0.52, second, -0.4, 0.14, 0.65, 0],
  [0.6, 0.52, second, -1.15, 0, 0.65, 0],
  [0.45, 0.52, second, 0, 0, 0.65, 0],
  [1.5, 0, second, 0, 0, 0.65, 0],
  [0.9, 0, second, 0, 0, 0.65, 0],
  [0.5, 0, second, 0.95, 0, 0.65, 1],
  [1.9, 0, first, 0, 0, 0.65, 1],
  [0.5, 0, first, 0, 0, 0.65, 0],
];

export const scoutCycleSeconds = keys.reduce((total, key) => total + key[0], 0);

/** Poses Scout from absolute seconds alone, without allocating. */
export function animateScout(scout: ReturnType<typeof scoutBot>, seconds: number) {
  let time = ((seconds % scoutCycleSeconds) + scoutCycleSeconds) % scoutCycleSeconds;
  let from = home;
  let to = home;
  for (let i = 0; i < keys.length; i++) {
    from = to;
    to = keys[i]!;
    if (time < to[0] || i === keys.length - 1) break;
    time -= to[0];
  }
  const u = Math.min(1, time / to[0]);
  const eased = u * u * u * (u * (u * 6 - 15) + 10);
  const along = from[1] + (to[1] - from[1]) * eased;
  const yaw = from[2] + (to[2] - from[2]) * eased;

  scout.bot.position.x = Math.sin(yaw) * along;
  scout.bot.position.z = Math.cos(yaw) * along;
  scout.bot.rotation.y = yaw;
  scout.head.rotation.y = from[3] + (to[3] - from[3]) * eased;
  scout.head.rotation.x = from[4] + (to[4] - from[4]) * eased;
  scout.lamp.material.emissiveIntensity = from[5] + (to[5] - from[5]) * eased;

  scout.steer(from[6] + (to[6] - from[6]) * eased);

  // The two sides counter-rotate along their shared circle to turn on the spot.
  const swing = (yaw - first) * scout.turnRadius;
  const scale = scout.dock.scale.x;
  scout.roll((along + swing) * scale, (along - swing) * scale);
}
