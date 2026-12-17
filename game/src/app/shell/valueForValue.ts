/**
 * Pocket money and the ask, for the grown-ups' area (adult register — style guide §6).
 *
 * Three panes, in this order:
 *
 *  1. "Pocket money" — where the amount field lives. The amount is real money
 *     the household may give its OWN CHILD, and the whole panel is framed that
 *     way: how they earn it, what the farm shop costs them, and the arithmetic
 *     spelled out with a worked example BEFORE they commit to a figure.
 *
 *  2. "Settling up" — offered when the period is up (and always available on
 *     demand). The child's handover comes first and in full; the invitation to
 *     us comes second, smaller, with no figure attached to it.
 *
 *  3. "Why this is free" — the arrangement in plain words, with no input box
 *     anywhere on it. Placed last on purpose: found, not pushed.
 *
 * The one thing this screen must never do is put OUR number in front of a
 * grown-up who came in to check on their child. The only figures they meet
 * belong to the child.
 *
 * PAYMENT RAILS ARE PLACEHOLDERS. Nothing is wired to a processor, no card
 * details are collected, held or transmitted. Choosing a method records the
 * intent locally and says so, out loud, on screen.
 */

import type { CurrencyDef, PaymentMethodId, PledgePeriod, ValuePledge } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { t } from '@content/strings/index';
import { denominationLabel } from '@content/currencies';
import {
  childSpentMinor,
  coinBreakdown,
  daysLeftInPeriod,
  isSettlementDue,
  periodDays,
  pocketDueMinor,
  pocketEarnedMinor,
  setPledgeTerms,
  settleUp,
  totalSettledMinor,
} from '@core/economy/valueForValue';
import { h, clear, iconLabel, button, panel } from '@ui/overlays/dom';

export interface ValueForValueDeps {
  audio: AudioPromptService;
  currencies: readonly CurrencyDef[];
  /** The live pledge; the panels never own it. */
  getPledge(): ValuePledge;
  /** Persist a changed pledge (meta store) and adopt it as the live one. */
  setPledge(next: ValuePledge): void | Promise<void>;
  /** Keeps the farm's own display currency in step with the chosen one. */
  onCurrencyChange(code: string): void | Promise<void>;
  /** Whose pocket money is being described (falls back to a neutral word). */
  childName(): string | null;
  nowUtc(): number;
}

export interface ValueForValueApi {
  /** "Pocket money" — the household's arrangement with its own child. */
  pocketPane: HTMLElement;
  /** "Settling up" — the handover, and second, the invitation to us. */
  settlePane: HTMLElement;
  /** "Why this is free" — explanation only, no controls but one quiet way in. */
  freePane: HTMLElement;
  refresh(): void;
}

const PERIODS: readonly { value: PledgePeriod; key: string }[] = [
  { value: 'weekly', key: 'parent.pocket.period.weekly' },
  { value: 'monthly', key: 'parent.pocket.period.monthly' },
  { value: 'quarterly', key: 'parent.pocket.period.quarterly' },
];

const METHODS: readonly { value: PaymentMethodId; key: string }[] = [
  { value: 'card', key: 'parent.settle.method.card' },
  { value: 'paypal', key: 'parent.settle.method.paypal' },
  { value: 'bank', key: 'parent.settle.method.bank' },
  { value: 'lightning', key: 'parent.settle.method.lightning' },
];

/**
 * The assumption behind the worked example, stated out loud in the copy that
 * uses it: three farm days a week, average guests, nothing spent in the shop.
 */
const EXAMPLE_DAYS_SHARE = 3 / 7;

export function createValueForValue(deps: ValueForValueDeps): ValueForValueApi {
  const pocketPane = panel('la-stack');
  const settlePane = panel('la-stack');
  const freePane = panel('la-stack');

  /** The grown-up's real currency (not the farm wallet's GBP). */
  function currency(): CurrencyDef {
    const code = deps.getPledge().currencyCode;
    return deps.currencies.find((c) => c.code === code) ?? deps.currencies[0]!;
  }

  const money = (minor: number): string => currency().format(minor);
  /**
   * Farm-wallet pence, which are always GBP and are NOT the grown-up's
   * currency (decisions.md A-11 / E-2). Formatted through the GBP definition
   * so a household paying in euros still sees the value box in farm money.
   */
  const farmMoney = (minor: number): string =>
    (deps.currencies.find((c) => c.code === 'GBP') ?? deps.currencies[0]!).format(minor);
  const periodNoun = (): string => t(`parent.pocket.periodNoun.${deps.getPledge().period}`);
  const who = (): string => deps.childName() ?? t('parent.settle.childFallback');

  function write(next: ValuePledge): void {
    void deps.setPledge(next);
    refresh();
  }

  /** A money input in the grown-up's currency, reading back minor units. */
  function amountInput(labelKey: string, valueMinor: number): {
    row: HTMLElement;
    read(): number;
  } {
    const cur = currency();
    const row = h('div', 'la-setting-row');
    row.appendChild(iconLabel({ key: labelKey, audio: deps.audio }));
    const input = h('input', 'la-input');
    input.type = 'number';
    input.min = '0';
    input.step = cur.minorPerMajor === 1 ? '1' : '0.50';
    input.inputMode = cur.decimalDisplay ? 'decimal' : 'numeric';
    input.value = String(valueMinor / cur.minorPerMajor);
    input.setAttribute('aria-label', t(labelKey));
    row.appendChild(input);
    return {
      row,
      read: () => {
        const major = Number(input.value);
        return Number.isFinite(major) && major > 0 ? Math.round(major * cur.minorPerMajor) : 0;
      },
    };
  }

  /**
   * The handover, in coins. A child who has just counted a value box full of
   * them can count these too, and a grown-up with a jar can make it exact —
   * which is the whole reason the figure is broken down rather than stated.
   */
  function coinRow(amountMinor: number): HTMLElement | null {
    const cur = currency();
    const coins = coinBreakdown(amountMinor, cur.denominationsMinor);
    if (coins.length === 0) return null;
    const group = h('div', 'la-stack');
    group.appendChild(
      iconLabel({ key: 'parent.pocket.coinsHeading', tag: 'h3', audio: deps.audio }),
    );
    group.appendChild(
      iconLabel({
        key: 'parent.pocket.coins',
        slots: {
          coins: coins
            .map((c) =>
              t('parent.pocket.coinLine', {
                count: c.count,
                denomination: denominationLabel(cur, c.denominationMinor),
              }),
            )
            .join(', '),
        },
        tag: 'p',
        audio: deps.audio,
      }),
    );
    group.appendChild(
      iconLabel({
        key: 'parent.pocket.coinsHint',
        tag: 'p',
        className: 'la-quiet-line',
        audio: deps.audio,
      }),
    );
    return group;
  }

  // ——— Panel 1: pocket money ————————————————————————————————————————
  function renderPocket(): void {
    clear(pocketPane);
    const pledge = deps.getPledge();

    pocketPane.appendChild(
      iconLabel({ key: 'parent.section.pocket', tag: 'h3', audio: deps.audio }),
    );
    pocketPane.appendChild(iconLabel({ key: 'parent.pocket.intro', tag: 'p', audio: deps.audio }));
    pocketPane.appendChild(iconLabel({ key: 'parent.pocket.how', tag: 'p', audio: deps.audio }));
    pocketPane.appendChild(
      iconLabel({
        key: 'parent.pocket.neverUs',
        slots: { period: periodNoun() },
        tag: 'p',
        audio: deps.audio,
      }),
    );

    // — Amount —
    const amount = amountInput('parent.pocket.amountLabel', pledge.amountMinor);
    amount.row.appendChild(
      button({
        key: 'parent.pocket.action.saveAmount',
        kind: 'secondary',
        audio: deps.audio,
        onPress: () => write(setPledgeTerms(deps.getPledge(), { amountMinor: amount.read() })),
      }),
    );
    pocketPane.appendChild(amount.row);
    pocketPane.appendChild(
      iconLabel({
        key: 'parent.pocket.amountHint',
        tag: 'p',
        className: 'la-quiet-line',
        audio: deps.audio,
      }),
    );

    // — Currency (drives the farm's display currency too: one choice, one
    // meaning). Each labelled control gets its own block wrapper: an
    // IconLabel heading is inline-flex, so without one it would sit beside
    // the segment above it.
    const currencyGroup = h('div', 'la-stack');
    pocketPane.appendChild(currencyGroup);
    currencyGroup.appendChild(
      iconLabel({ key: 'parent.pocket.currencyLabel', tag: 'h3', audio: deps.audio }),
    );
    currencyGroup.appendChild(
      iconLabel({
        key: 'parent.pocket.currencyHint',
        tag: 'p',
        className: 'la-quiet-line',
        audio: deps.audio,
      }),
    );
    const currencySegment = h('div', 'la-segment');
    for (const def of deps.currencies) {
      const btn = h('button', 'la-btn la-btn--secondary', `${def.symbol} ${def.code}`);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(def.code === pledge.currencyCode));
      btn.addEventListener('click', () => {
        // The amount is a figure in the OLD currency; re-denominating it
        // would silently change what the household committed to. Keep the
        // number, change the unit, and let them re-type it if they meant to.
        void deps.onCurrencyChange(def.code);
        write(setPledgeTerms(deps.getPledge(), { currencyCode: def.code }));
      });
      currencySegment.appendChild(btn);
    }
    currencyGroup.appendChild(currencySegment);

    // — Period —
    const periodGroup = h('div', 'la-stack');
    pocketPane.appendChild(periodGroup);
    periodGroup.appendChild(
      iconLabel({ key: 'parent.pocket.periodLabel', tag: 'h3', audio: deps.audio }),
    );
    const periodSegment = h('div', 'la-segment');
    for (const period of PERIODS) {
      const btn = button({
        key: period.key,
        kind: 'secondary',
        audio: deps.audio,
        onPress: () => write(setPledgeTerms(deps.getPledge(), { period: period.value })),
      });
      btn.setAttribute('aria-pressed', String(pledge.period === period.value));
      periodSegment.appendChild(btn);
    }
    periodGroup.appendChild(periodSegment);

    // — The arithmetic, before they commit to a figure —
    const mathsGroup = h('div', 'la-stack');
    pocketPane.appendChild(mathsGroup);
    mathsGroup.appendChild(
      iconLabel({ key: 'parent.pocket.mathsHeading', tag: 'h3', audio: deps.audio }),
    );
    mathsGroup.appendChild(
      iconLabel({
        key: 'parent.pocket.maths',
        slots: { period: periodNoun(), amount: money(pledge.amountMinor) },
        tag: 'p',
        audio: deps.audio,
      }),
    );
    mathsGroup.appendChild(iconLabel({ key: 'parent.pocket.wobble', tag: 'p', audio: deps.audio }));
    if (pledge.amountMinor > 0) {
      const estimate = Math.round(pledge.amountMinor * EXAMPLE_DAYS_SHARE);
      mathsGroup.appendChild(
        iconLabel({
          key: 'parent.pocket.worked',
          slots: {
            amount: money(pledge.amountMinor),
            period: periodNoun(),
            estimate: money(estimate),
          },
          tag: 'p',
          audio: deps.audio,
        }),
      );
    }
    mathsGroup.appendChild(
      iconLabel({
        key: 'parent.pocket.notARequirement',
        tag: 'p',
        className: 'la-quiet-line',
        audio: deps.audio,
      }),
    );

    // — Where this period has got to —
    const stateGroup = h('div', 'la-stack');
    pocketPane.appendChild(stateGroup);
    stateGroup.appendChild(
      iconLabel({
        key: 'parent.pocket.stateHeading',
        slots: { period: periodNoun() },
        tag: 'h3',
        audio: deps.audio,
      }),
    );
    stateGroup.appendChild(
      iconLabel({
        key: 'parent.pocket.stateDays',
        slots: { days: pledge.daysPlayed, periodDays: periodDays(pledge.period) },
        tag: 'p',
        className: 'la-quiet-line',
        audio: deps.audio,
      }),
    );
    if (pledge.amountMinor <= 0) {
      stateGroup.appendChild(
        iconLabel({
          key: 'parent.pocket.stateNoAmount',
          tag: 'p',
          className: 'la-quiet-line',
          audio: deps.audio,
        }),
      );
    } else {
      stateGroup.appendChild(
        iconLabel({
          key: 'parent.pocket.stateEarned',
          slots: { earned: money(pocketEarnedMinor(pledge)), amount: money(pledge.amountMinor) },
          tag: 'p',
          audio: deps.audio,
        }),
      );
      const spent = childSpentMinor(pledge);
      if (spent > 0) {
        stateGroup.appendChild(
          iconLabel({
            key: 'parent.pocket.stateSpent',
            slots: { spent: money(spent) },
            tag: 'p',
            audio: deps.audio,
          }),
        );
      }
      stateGroup.appendChild(
        iconLabel({
          key: 'parent.pocket.stateTakings',
          slots: { period: periodNoun(), takings: farmMoney(pledge.childTakingsMinor) },
          tag: 'p',
          className: 'la-quiet-line',
          audio: deps.audio,
        }),
      );
      stateGroup.appendChild(
        iconLabel({
          key: 'parent.pocket.stateDue',
          slots: { due: money(pocketDueMinor(pledge)) },
          tag: 'p',
          audio: deps.audio,
        }),
      );
    }
    const due = isSettlementDue(pledge, deps.nowUtc());
    stateGroup.appendChild(
      due
        ? iconLabel({
            key: 'parent.pocket.statePeriodUp',
            slots: { period: periodNoun() },
            tag: 'p',
            audio: deps.audio,
          })
        : iconLabel({
            key: 'parent.pocket.stateRemaining',
            slots: { period: periodNoun(), days: daysLeftInPeriod(pledge, deps.nowUtc()) },
            tag: 'p',
            className: 'la-quiet-line',
            audio: deps.audio,
          }),
    );
  }

  // ——— Panel 2: settling up ————————————————————————————————————————
  /** Set once the period has been closed, so the screen can say what happened. */
  let closed: { handedMinor: number; method: PaymentMethodId; givenMinor: number } | null = null;
  /** Opened by hand before the period was up. */
  let settleRequested = false;
  /** The grown-up asked to give us something — the only route to an amount for us. */
  let giving = false;

  function renderSettle(): void {
    clear(settlePane);
    const pledge = deps.getPledge();
    const due = isSettlementDue(pledge, deps.nowUtc());

    // Every logical group gets a block wrapper: IconLabels and buttons are
    // inline-flex, so bare siblings would run together on one line.
    const headingGroup = h('div', 'la-stack');
    settlePane.appendChild(headingGroup);
    headingGroup.appendChild(
      iconLabel({ key: 'parent.section.settle', tag: 'h3', audio: deps.audio }),
    );

    if (closed) {
      const doneGroup = h('div', 'la-stack');
      settlePane.appendChild(doneGroup);
      doneGroup.appendChild(
        iconLabel({
          key: closed.givenMinor > 0 ? 'parent.settle.recorded' : 'parent.settle.recordedNothing',
          slots: { amount: money(closed.givenMinor) },
          tag: 'p',
          audio: deps.audio,
        }),
      );
      if (closed.method !== 'none') {
        doneGroup.appendChild(
          iconLabel({ key: 'parent.settle.placeholder', tag: 'p', audio: deps.audio }),
        );
      }
      doneGroup.appendChild(
        button({
          key: 'parent.settle.action.done',
          kind: 'secondary',
          audio: deps.audio,
          onPress: () => {
            closed = null;
            settleRequested = false;
            giving = false;
            refresh();
          },
        }),
      );
      appendHistory();
      return;
    }

    if (!due && !settleRequested) {
      // Not due: one quiet way in, because settling early is always allowed.
      const inviteGroup = h('div', 'la-stack');
      settlePane.appendChild(inviteGroup);
      inviteGroup.appendChild(
        button({
          key: 'parent.settle.action.settleNow',
          kind: 'quiet',
          audio: deps.audio,
          onPress: () => {
            settleRequested = true;
            refresh();
          },
        }),
      );
      appendHistory();
      return;
    }

    // — The child's handover, first and in full —
    const childGroup = h('div', 'la-stack');
    settlePane.appendChild(childGroup);
    const spent = childSpentMinor(pledge);
    const handed = pocketDueMinor(pledge);

    if (pledge.amountMinor <= 0) {
      childGroup.appendChild(
        iconLabel({
          key: 'parent.settle.noAmount',
          slots: { period: periodNoun() },
          tag: 'p',
          audio: deps.audio,
        }),
      );
    } else {
      childGroup.appendChild(
        iconLabel({
          key: spent > 0 ? 'parent.settle.summary' : 'parent.settle.summaryNoSpend',
          slots: {
            days: pledge.daysPlayed,
            name: who(),
            earned: money(pocketEarnedMinor(pledge)),
            spent: money(spent),
          },
          tag: 'p',
          audio: deps.audio,
        }),
      );
      childGroup.appendChild(
        iconLabel({
          key: 'parent.settle.due',
          slots: { due: money(handed) },
          tag: 'p',
          audio: deps.audio,
        }),
      );
      childGroup.appendChild(
        spent > 0
          ? iconLabel({
              key: 'parent.settle.lesson',
              slots: { spent: money(spent) },
              tag: 'p',
              audio: deps.audio,
            })
          : iconLabel({
              key: 'parent.settle.nothingSpent',
              slots: { period: periodNoun() },
              tag: 'p',
              className: 'la-quiet-line',
              audio: deps.audio,
            }),
      );
    }

    const settleCoins = pledge.amountMinor > 0 ? coinRow(handed) : null;
    if (settleCoins) childGroup.appendChild(settleCoins);

    // Closing the period is the child's button. Giving us something is a
    // separate decision below, and never a condition of this one.
    childGroup.appendChild(
      button({
        key:
          pledge.amountMinor > 0
            ? 'parent.settle.action.handedOver'
            : 'parent.settle.action.freshPeriod',
        slots: { period: periodNoun() },
        kind: 'primary',
        audio: deps.audio,
        onPress: () => close(handed, 0, 'none'),
      }),
    );

    // — And us: second, smaller, no figure until they ask for one —
    const usGroup = h('div', 'la-stack');
    settlePane.appendChild(usGroup);
    usGroup.appendChild(iconLabel({ key: 'parent.give.prompt', tag: 'p', audio: deps.audio }));

    if (!giving) {
      const row = h('div', 'la-row');
      row.appendChild(
        button({
          key: 'parent.give.action.open',
          kind: 'quiet',
          audio: deps.audio,
          onPress: () => {
            giving = true;
            refresh();
          },
        }),
      );
      row.appendChild(
        button({
          key: 'parent.settle.action.notThisTime',
          kind: 'quiet',
          audio: deps.audio,
          onPress: () => close(handed, 0, 'none'),
        }),
      );
      usGroup.appendChild(row);
      appendHistory();
      return;
    }

    usGroup.appendChild(iconLabel({ key: 'parent.give.choose', tag: 'p', audio: deps.audio }));
    // Opens empty, not pre-filled: there is no figure we think they owe us.
    const give = amountInput('parent.settle.amountLabel', 0);
    usGroup.appendChild(give.row);

    usGroup.appendChild(iconLabel({ key: 'parent.settle.methods', tag: 'p', audio: deps.audio }));
    const methodRow = h('div', 'la-row');
    for (const method of METHODS) {
      methodRow.appendChild(
        button({
          key: method.key,
          kind: 'secondary',
          audio: deps.audio,
          onPress: () => close(handed, give.read(), method.value),
        }),
      );
    }
    usGroup.appendChild(methodRow);
    // Stated up front, not discovered after tapping: the rails are not live.
    usGroup.appendChild(
      iconLabel({
        key: 'parent.settle.placeholder',
        tag: 'p',
        className: 'la-quiet-line',
        audio: deps.audio,
      }),
    );

    // Structurally equal to the payment options — never a smaller, greyer
    // afterthought. Giving nothing is a first-class answer.
    usGroup.appendChild(
      button({
        key: 'parent.settle.action.notThisTime',
        kind: 'equal',
        audio: deps.audio,
        onPress: () => close(handed, 0, 'none'),
      }),
    );

    appendHistory();
  }

  /** Files the period: what went to the child, and what (if anything) to us. */
  function close(handedMinor: number, givenMinor: number, method: PaymentMethodId): void {
    closed = { handedMinor, givenMinor, method };
    write(
      settleUp(deps.getPledge(), {
        handedToChildMinor: handedMinor,
        settledMinor: givenMinor,
        method,
        nowUtc: deps.nowUtc(),
      }),
    );
  }

  function appendHistory(): void {
    const pledge = deps.getPledge();
    const group = h('div', 'la-stack');
    settlePane.appendChild(group);
    group.appendChild(
      iconLabel({ key: 'parent.settle.historyHeading', tag: 'h3', audio: deps.audio }),
    );
    if (pledge.history.length === 0) {
      group.appendChild(
        iconLabel({
          key: 'parent.settle.historyEmpty',
          tag: 'p',
          className: 'la-quiet-line',
          audio: deps.audio,
        }),
      );
      return;
    }
    const list = h('ul');
    for (const record of [...pledge.history].reverse()) {
      const def = deps.currencies.find((c) => c.code === record.currencyCode) ?? deps.currencies[0]!;
      const date = new Date(record.endedUtc).toLocaleDateString('en-GB');
      list.appendChild(
        h(
          'li',
          undefined,
          t('parent.settle.historyLine', {
            date,
            handed: def.format(record.handedToChildMinor),
            amount: def.format(record.settledMinor),
            days: record.daysPlayed,
          }),
        ),
      );
    }
    group.appendChild(list);
    group.appendChild(
      iconLabel({
        key: 'parent.settle.historyTotal',
        slots: { amount: money(totalSettledMinor(pledge)) },
        tag: 'p',
        className: 'la-quiet-line',
        audio: deps.audio,
      }),
    );
  }

  // ——— Panel 3: why this is free ——————————————————————————————————
  // Explanation only. No amount field appears anywhere on this pane: the one
  // way to give from here is the same quiet route as the settle-up.
  function renderFree(): void {
    clear(freePane);
    freePane.appendChild(iconLabel({ key: 'parent.section.free', tag: 'h3', audio: deps.audio }));
    for (const key of ['parent.free.intro', 'parent.free.model', 'parent.free.ways']) {
      freePane.appendChild(iconLabel({ key, tag: 'p', audio: deps.audio }));
    }
    freePane.appendChild(
      button({
        key: 'parent.give.action.open',
        kind: 'quiet',
        audio: deps.audio,
        onPress: () => {
          settleRequested = true;
          giving = true;
          refresh();
          settlePane.scrollIntoView({ block: 'nearest' });
        },
      }),
    );
  }

  function refresh(): void {
    renderPocket();
    renderSettle();
    renderFree();
  }

  refresh();
  return { pocketPane, settlePane, freePane, refresh };
}
