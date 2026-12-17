/**
 * Settlement overlay — the value box opens at closing time (farm-park-game-design.md §4.2).
 * Layout is tier-driven from SettlementState:
 *   - counting tier: coins laid on the tray, count-along;
 *   - grouped tier: "n visitors left a" cards, with a
 *     task slot where the orchestrator mounts the scheduler-chosen settlement
 *     task (the maths itself is not decided here);
 *   - stretch tier: grouped view + a quiet yesterday-comparison line.
 * A discrepancy slot surfaces fluent-tier standing discrepancies when the
 * child notices them (farm-park-game-design.md §4.5 — surfacing, never shaming).
 */

import type { CurrencyDef, SettlementState, VisitorTurnout } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { t } from '@content/strings/index';
import { h, clear, iconLabel, button, overlay } from './dom';
import { createCoinAnswer } from './coinAnswer';
import { createCoinTray, decomposeMinor } from './coinTray';

export interface SettlementDeps {
  state: SettlementState;
  currency: CurrencyDef;
  audio: AudioPromptService;
  tapToPlace: boolean;
  nowMs: () => number;
  /**
   * Who came and what they did — the value-for-value model shown as fact
   * before any counting starts. Quiet lines above the coins; the ones who
   * left nothing are named without a hint of grievance, because that is the
   * arrangement working, not failing.
   */
  turnout?: VisitorTurnout;
  /** Some coins were left in the box from an earlier, uncounted day (N-56). */
  carriedOver?: boolean;
  /** Child confirms the settled total goes into the wallet. */
  onConfirm: () => void;
  /** Leaving without settling is allowed; silent save (quit-anywhere). */
  onExit: () => void;
}

export interface SettlementApi {
  el: HTMLElement;
  /** Orchestrator mounts the grouped/stretch-tier task interaction here. */
  taskSlot: HTMLElement;
  /** Enable the confirm action once the task interaction resolves. */
  setConfirmEnabled(enabled: boolean): void;
  /** Surface a standing discrepancy (fluent tier) in the discrepancy slot. */
  showDiscrepancy(slots?: Record<string, string | number>): void;
  destroy(): void;
}

export function createSettlementOverlay(deps: SettlementDeps): SettlementApi {
  const { state, currency } = deps;
  const parts = overlay({
    titleKey: 'settlement.title',
    audio: deps.audio,
    onExit: deps.onExit,
    wide: true,
  });

  const taskSlot = h('div', 'la-stack');
  const discrepancySlot = h('div');
  discrepancySlot.hidden = true;

  // ——— Today's turnout (before the maths, never instead of it) ———
  if (deps.turnout) {
    const turnout = deps.turnout;
    const lines = h('div', 'la-stack la-quiet-line');
    lines.appendChild(
      iconLabel({ key: 'settlement.turnout.gave', slots: { count: turnout.gaveCount }, audio: deps.audio }),
    );
    if (turnout.firstVisitCount > 0) {
      lines.appendChild(
        iconLabel({
          key: 'settlement.turnout.firstVisit',
          slots: { count: turnout.firstVisitCount },
          audio: deps.audio,
        }),
      );
    }
    if (turnout.cameBackCount > 0) {
      lines.appendChild(
        iconLabel({
          key: 'settlement.turnout.cameBack',
          slots: { count: turnout.cameBackCount },
          audio: deps.audio,
        }),
      );
    }
    parts.body.appendChild(lines);
  }
  if (deps.carriedOver) {
    parts.body.appendChild(
      iconLabel({ key: 'settlement.carry.earlier', audio: deps.audio, tag: 'p' }),
    );
  }

  const confirmBtn = button({
    key: 'settlement.confirm',
    kind: 'primary',
    audio: deps.audio,
    onPress: deps.onConfirm,
  });

  if (state.tier === 'counting') {
    // ——— Counting tier: count the coins in the box, one by one ———
    parts.body.appendChild(iconLabel({ key: 'settlement.counting.prompt', audio: deps.audio, tag: 'p' }));
    const coins = decomposeMinor(state.totalMinor, currency.denominationsMinor);
    const totalLine = h('p', 'la-numeral');
    totalLine.hidden = true;
    const tray = createCoinTray({
      mode: 'count',
      denominationsMinor: currency.denominationsMinor,
      coinsToCount: coins,
      format: (m) => currency.format(m),
      audio: deps.audio,
      tapToPlace: deps.tapToPlace,
      nowMs: deps.nowMs,
      onChange: (trayState) => {
        const allCounted = trayState.countedCount === coins.length;
        confirmBtn.disabled = !allCounted;
        totalLine.hidden = !allCounted;
        if (allCounted) {
          if (!answer.el.querySelector('[disabled]')) answer.check(state.totalMinor);
          totalLine.textContent = t('settlement.counting.total', {
            total: currency.format(state.totalMinor),
          });
          deps.audio.attachHoldToHear(totalLine, 'settlement.counting.total', {
            total: currency.format(state.totalMinor),
          });
        }
        // TODO(feel): count-along voice (speaking "one, two, three…" as coins are
        // tapped) is a pacing/tone decision for the voice pass.
      },
    });
    confirmBtn.disabled = coins.length > 0;
    const answer = createCoinAnswer(state.totalMinor, currency, tray, deps.audio, { displayUnits: true });
    parts.body.prepend(answer.el);
    parts.body.appendChild(tray.el);
    parts.body.appendChild(totalLine);
  } else {
    // ——— Grouped / stretch tiers: n × amount cards + altogether prompt ———
    const grid = h('div', 'la-card-grid');
    for (const group of state.groups) {
      const card = h('div', 'la-card');
      const slots = { count: group.count, amount: currency.format(group.amountMinor) };
      card.appendChild(
        iconLabel({
          // "1 visitors left £1.50" would be the only ungrammatical line on
          // a screen a child is reading for meaning.
          key: group.count === 1 ? 'settlement.grouped.card.one' : 'settlement.grouped.card',
          slots,
          audio: deps.audio,
        }),
      );
      card.appendChild(
        h('span', 'la-numeral', `${group.count} × ${currency.format(group.amountMinor)}`),
      );
      grid.appendChild(card);
    }
    parts.body.appendChild(grid);
    // N-81: the task mounted below asks the question, once; the cards are
    // what it is asked about.
    parts.body.appendChild(taskSlot);
    confirmBtn.disabled = true; // enabled when the mounted task resolves

    // Only when the day is compared with yesterday. On a tie the task totals
    // today's takings instead, and this line would print its answer.
    if (
      state.tier === 'stretch' &&
      state.yesterdayTotalMinor !== null &&
      state.yesterdayTotalMinor !== state.totalMinor
    ) {
      const compareSlots = {
        yesterday: currency.format(state.yesterdayTotalMinor),
        today: currency.format(state.totalMinor),
      };
      const compare = iconLabel({
        key: 'settlement.stretch.compare',
        slots: compareSlots,
        audio: deps.audio,
        tag: 'p',
        className: 'la-quiet-line',
      });
      parts.body.appendChild(compare);
    }
  }

  parts.body.appendChild(discrepancySlot);
  parts.body.appendChild(confirmBtn);

  return {
    el: parts.root,
    taskSlot,
    setConfirmEnabled(enabled) {
      confirmBtn.disabled = !enabled;
    },
    showDiscrepancy(slots) {
      clear(discrepancySlot);
      discrepancySlot.appendChild(
        iconLabel({ key: 'settlement.discrepancy.notice', slots, audio: deps.audio, tag: 'p' }),
      );
      discrepancySlot.hidden = false;
    },
    destroy() {
      parts.root.remove();
    },
  };
}
