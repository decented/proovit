/**
 * Time panel — grown-ups' area (spec §17): elapsed time read back honestly
 * and retrospectively. "About N minutes this week" is rounded to the
 * nearest `tuning.feel.parentDetail.minuteRoundingStep` so the figure reads
 * as an estimate, not a target to chase or a countdown to watch; "days on
 * the farm" is a lifetime count of distinct game-days, not a streak.
 *
 * Pure presentation over `PlaySession[]` (core/session/playHistory) — no
 * new time computation happens here, only rounding for display.
 */

import { localDateIso } from '@core/clock';
import { visibleMinutes } from '../../adventures/visits';
import type { JourneyLog } from '../../adventures/state';
import { placeLabel } from './worldPractice';
import type { AudioPromptService } from '@core/ports';
import type { PlayAggregates, PlaySession } from '@core/session/playHistory';
import { daysPlayedTotal, minutesInLastDays } from '@core/session/playHistory';
import { feel } from '@tuning/index';
import { clear, iconLabel, panel } from '@ui/overlays/dom';

function roundToNearest(value: number, step: number): number {
  return Math.round(value / step) * step;
}

export interface TimePanelDeps {
  audio: AudioPromptService;
}

export interface TimePanelApi {
  el: HTMLElement;
  /**
   * Renders for the given child's history and the current moment. An
   * absent/empty history renders the same calm zero state as a child who
   * has genuinely not played this week — never an error.
   */
  render(
    playHistory: readonly PlaySession[] | undefined,
    nowUtc: number,
    aggregates?: PlayAggregates,
    journeys?: JourneyLog | null,
  ): void;
}

export function createTimePanel(deps: TimePanelDeps): TimePanelApi {
  const el = panel('la-stack');

  function render(
    playHistory: readonly PlaySession[] | undefined,
    nowUtc: number,
    aggregates?: PlayAggregates,
    journeys?: JourneyLog | null,
  ): void {
    clear(el);
    const day = localDateIso(nowUtc);
    const other = Object.entries(journeys?.worlds ?? {}).flatMap(([id, region]) => {
      const name = placeLabel(id);
      const played = visibleMinutes(region.playDays, day);
      return name && played > 0 ? [{ name, played }] : [];
    });
    el.appendChild(iconLabel({ key: other.length ? 'parent.section.playTime' : 'parent.section.time', tag: 'h3', audio: deps.audio }));
    const history = playHistory ?? [];
    const weekMinutes = minutesInLastDays(history, feel.parentDetail.weekWindowDays, nowUtc);
    const roundedMinutes = roundToNearest(weekMinutes, feel.parentDetail.minuteRoundingStep);
    el.appendChild(
      iconLabel({
        key: !other.length ? 'parent.time.thisWeek' : weekMinutes && !roundedMinutes
          ? 'parent.time.shortWorld' : 'parent.time.otherWorld',
        slots: { name: placeLabel('little-acres')!, minutes: roundedMinutes },
        tag: 'p',
        audio: deps.audio,
      }),
    );
    el.appendChild(
      iconLabel({
        key: 'parent.time.daysOnFarm',
        slots: { days: daysPlayedTotal(history, aggregates) },
        tag: 'p',
        className: 'la-quiet-line',
        audio: deps.audio,
      }),
    );
    for (const { name, played } of other) {
      const minutes = roundToNearest(played, feel.parentDetail.minuteRoundingStep);
      el.appendChild(iconLabel({ key: minutes ? 'parent.time.otherWorld' : 'parent.time.shortWorld',
        slots: { name, minutes }, tag: 'p', audio: deps.audio }));
    }
  }

  return { el, render };
}
