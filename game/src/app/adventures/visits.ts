import type { Clock } from '@core/types';
import { DAY_MS } from '@core/clock';
import { feel } from '@tuning/index';
import type { Adventure } from '../../worlds/contract';

/** Keep only a rolling week of local daily totals. No background time,
 * device identity, open timestamps or navigation trail in the save. */
export type PlayDays = Readonly<Record<string, number>>;

function recent(days: PlayDays, today: string) {
  const end = Date.parse(today);
  return Object.entries(days).filter(([day]) => {
    const age = end - Date.parse(day);
    return age >= 0 && age < DAY_MS * feel.parentDetail.weekWindowDays;
  });
}

export function visibleMinutes(days: PlayDays | undefined, today: string): number {
  const ms = recent(days ?? {}, today).reduce((sum, [, value]) => sum + value, 0);
  return ms / 60_000;
}

export function visibleClock(clock: Clock) {
  let current: Adventure | undefined;
  let since = 0;
  let counted = 0;
  function start(world?: Adventure) {
    current = world;
    since = clock.monotonicMs();
    counted = 0;
  }
  function collect(world: Adventure, existing: PlayDays | undefined): PlayDays | undefined {
    if (world !== current) return existing;
    const now = clock.monotonicMs();
    const elapsed = Math.max(0, Math.min(Math.floor(now - since), feel.parentDetail.sessionCapMs - counted));
    if (!elapsed) return existing;
    since = now;
    counted += elapsed;
    const date = clock.localDate();
    const days = Object.fromEntries(recent(existing ?? {}, date));
    return { ...days, [date]: (days[date] ?? 0) + elapsed };
  }
  return { current: () => current, start, collect };
}
