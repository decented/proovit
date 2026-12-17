/**
 * Coin tray — the shared money manipulative used by the shop payment flow,
 * the settlement counting tier, and anywhere coins are handled.
 *
 * Input parity (accessibility brief D12): every action works by
 *   - drag (pointer drag a coin from the bank to the tray),
 *   - tap (tap a bank coin to place it; tap a tray coin to put it back),
 *   - keyboard (all coins are real buttons: Tab + Enter/Space).
 * Interaction counts (undo, drag cancellations, input modes) are surfaced so
 * callers can assemble ActivityResult evidence. Raw pointer coordinates are
 * never stored (brief D18).
 */

import type { CurrencyDef, Minor } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { t } from '@content/strings/index';
import { currencies, gbp, isNote } from '@content/currencies';
import { h, clear, svgIcon, iconLabel } from './dom';

export type CoinInputMode = 'drag' | 'tapToPlace' | 'keyboard';

export interface CoinTrayState {
  /** Coins currently in the tray (build mode) — minor units each. */
  placedMinor: readonly Minor[];
  totalMinor: Minor;
  /** Count-mode progress. */
  countedCount: number;
  undoCount: number;
  dragCancellations: number;
  inputModesUsed: readonly CoinInputMode[];
  firstActionAtMs: number | null;
}

export interface CoinTrayDeps {
  mode: 'build' | 'count';
  /** Denominations offered in the bank (build mode), ascending minor units. */
  denominationsMinor: readonly Minor[];
  /** Coins laid out to count (count mode). */
  coinsToCount?: readonly Minor[];
  format: (minor: Minor) => string;
  audio: AudioPromptService;
  /** Explicit tap-to-place preference — tap always works; this only affects hints. */
  tapToPlace: boolean;
  onChange?: (state: CoinTrayState) => void;
  /** Monotonic ms supplier for firstActionAt (injected — never Date.now here). */
  nowMs: () => number;
}

export interface CoinTrayApi {
  el: HTMLElement;
  state(): CoinTrayState;
  completeAmount(amount: Minor): void;
  reset(): void;
  destroy(): void;
}

const DRAG_START_PX = 8; // movement before a press becomes a drag

/**
 * Visual band for a denomination — sized and toned the way the money reads:
 * coppers, silvers, gold coins, then notes. Bands derive from the value in
 * MAJOR units (valueMinor / minorPerMajor) so USD/EUR band sensibly too;
 * integer-display currencies (sats) have no coin/note families and fall back
 * to the gold coin. The classes only restyle the disc — sizing keeps the
 * ≥48px hit target (see .la-coin::after) and aria-labels are untouched.
 */
type CoinBand = 'copper' | 'silver' | 'gold' | 'note';

function bandFor(valueMinor: Minor, currency: CurrencyDef): CoinBand {
  if (!currency.decimalDisplay) return 'gold';
  const major = valueMinor / currency.minorPerMajor;
  if (major >= 5) return 'note';
  if (major >= 1) return 'gold';
  if (major >= 0.05) return 'silver';
  return 'copper';
}

function coinClassName(valueMinor: Minor, currency: CurrencyDef): string {
  const band = bandFor(valueMinor, currency);
  const major = valueMinor / currency.minorPerMajor;
  let cls = `la-coin la-coin--${band}`;
  // The two-major gold coin (£2/€2) carries a silver inner ring.
  if (band === 'gold' && currency.decimalDisplay && major >= 2) cls += ' la-coin--ring';
  // Higher notes (£10+) go warm; the first note (£5) stays teal.
  if (band === 'note' && major >= 10) cls += ' la-coin--note-warm';
  return cls;
}

/**
 * The tray is handed denominations + a formatter, never a CurrencyDef —
 * infer the currency from the denomination set (registry match) so banding
 * has minorPerMajor without changing any caller. GBP banding is the fallback.
 */
function currencyForDenominations(denoms: readonly Minor[]): CurrencyDef {
  return (
    currencies.find(
      (c) =>
        c.denominationsMinor.length === denoms.length &&
        c.denominationsMinor.every((v, i) => v === denoms[i]),
    ) ?? gbp
  );
}

export function createCoinTray(deps: CoinTrayDeps): CoinTrayApi {
  const el = h('div', 'la-cointray');
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', t('coins.tray.label'));

  const placed: Minor[] = [];
  let counted: boolean[] = (deps.coinsToCount ?? []).map(() => false);
  let undoCount = 0;
  let dragCancellations = 0;
  let firstActionAtMs: number | null = null;
  const inputModesUsed = new Set<CoinInputMode>();

  const trayCurrency = currencyForDenominations(deps.denominationsMinor);

  const bank = h('div', 'la-cointray__bank');
  const tray = h('div', 'la-cointray__tray');
  const totalLine = h('p', 'la-cointray__total la-numeral');
  totalLine.setAttribute('aria-live', 'polite');

  function markAction(mode: CoinInputMode): void {
    if (firstActionAtMs === null) firstActionAtMs = deps.nowMs();
    inputModesUsed.add(mode);
  }

  function currentState(): CoinTrayState {
    return {
      placedMinor: [...placed],
      totalMinor: placed.reduce((a, b) => a + b, 0),
      countedCount: counted.filter(Boolean).length,
      undoCount,
      dragCancellations,
      inputModesUsed: [...inputModesUsed],
      firstActionAtMs,
    };
  }

  function emit(): void {
    deps.onChange?.(currentState());
  }

  function coinButton(valueMinor: Minor): HTMLButtonElement {
    const btn = h('button', coinClassName(valueMinor, trayCurrency));
    btn.type = 'button';
    btn.appendChild(h('span', undefined, deps.format(valueMinor)));
    // £5 and £10 are notes, never "a £5.00 coin" (N-82).
    const key = isNote(trayCurrency, valueMinor) ? 'coins.tray.note' : 'coins.tray.coin';
    btn.setAttribute('aria-label', t(key, { value: deps.format(valueMinor) }));
    deps.audio.attachHoldToHear(btn, key, { value: deps.format(valueMinor) });
    return btn;
  }

  // ——— Build mode ———
  function renderBuild(): void {
    clear(bank);
    clear(tray);
    for (const denom of deps.denominationsMinor) {
      const btn = coinButton(denom);
      // Tap / keyboard: click places one coin (click = keyboard Enter/Space too).
      btn.addEventListener('click', (ev) => {
        // A completed drag suppresses the click via the handled flag below.
        if ((btn as unknown as { laDragHandled?: boolean }).laDragHandled) {
          (btn as unknown as { laDragHandled?: boolean }).laDragHandled = false;
          return;
        }
        markAction(ev.detail === 0 ? 'keyboard' : 'tapToPlace');
        placeCoin(denom);
      });
      attachDrag(btn, denom);
      bank.appendChild(btn);
    }
    renderTray();
  }

  function placeCoin(denom: Minor): void {
    placed.push(denom);
    renderTray();
    emit();
  }

  function renderTray(): void {
    clear(tray);
    placed.forEach((value, i) => {
      const btn = coinButton(value);
      btn.setAttribute('aria-label', t('coins.tray.putBack'));
      btn.addEventListener('click', (ev) => {
        markAction(ev.detail === 0 ? 'keyboard' : 'tapToPlace');
        placed.splice(i, 1);
        undoCount += 1;
        renderTray();
        emit();
      });
      tray.appendChild(btn);
    });
    totalLine.textContent = deps.format(placed.reduce((a, b) => a + b, 0));
  }

  function attachDrag(source: HTMLButtonElement, denom: Minor): void {
    source.addEventListener('pointerdown', (down) => {
      if (!down.isPrimary) return;
      const startX = down.clientX;
      const startY = down.clientY;
      let ghost: HTMLElement | null = null;

      const onMove = (move: PointerEvent) => {
        const dx = move.clientX - startX;
        const dy = move.clientY - startY;
        if (!ghost && Math.hypot(dx, dy) > DRAG_START_PX) {
          ghost = h('div', `${coinClassName(denom, trayCurrency)} la-coin--ghost`, deps.format(denom));
          document.body.appendChild(ghost);
        }
        if (ghost) {
          ghost.style.left = `${move.clientX - 32}px`;
          ghost.style.top = `${move.clientY - 32}px`;
        }
      };
      const onUp = (up: PointerEvent) => {
        cleanup();
        if (!ghost) return; // plain tap — the click handler takes it
        ghost.remove();
        (source as unknown as { laDragHandled?: boolean }).laDragHandled = true;
        const rect = tray.getBoundingClientRect();
        const over =
          up.clientX >= rect.left && up.clientX <= rect.right &&
          up.clientY >= rect.top && up.clientY <= rect.bottom;
        if (over) {
          markAction('drag');
          placeCoin(denom);
        } else {
          // Motor slips are never penalised — the coin just returns (D11).
          dragCancellations += 1;
          emit();
        }
      };
      const onCancel = () => {
        cleanup();
        if (ghost) {
          ghost.remove();
          dragCancellations += 1;
          emit();
        }
      };
      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });
  }

  // ——— Count mode: coins laid out; tap each to count along ———
  function renderCount(): void {
    clear(tray);
    const coins = deps.coinsToCount ?? [];
    coins.forEach((value, i) => {
      const btn = coinButton(value);
      const render = () => {
        btn.classList.toggle('la-coin--counted', counted[i] === true);
        if (counted[i]) {
          // Counted state carries a shape, not just colour (brief D9).
          btn.appendChild(svgIcon('check', 16));
        }
      };
      btn.addEventListener('click', (ev) => {
        if (counted[i]) return; // count forward only; uncount via the undo button
        markAction(ev.detail === 0 ? 'keyboard' : 'tapToPlace');
        counted[i] = true;
        render();
        updateCountLine();
        emit();
      });
      render();
      tray.appendChild(btn);
    });
    updateCountLine();
  }

  function updateCountLine(): void {
    const coins = deps.coinsToCount ?? [];
    const total = coins.reduce((sum, coin, i) => sum + (counted[i] ? coin : 0), 0);
    totalLine.textContent = t('coins.count.counted', { amount: deps.format(total) });
  }

  const undoBtn = h('button', 'la-btn la-btn--quiet');
  undoBtn.type = 'button';
  undoBtn.appendChild(svgIcon('undo'));
  undoBtn.appendChild(h('span', 'la-btn__label', t('coins.count.uncount')));
  undoBtn.addEventListener('click', () => {
    const last = counted.lastIndexOf(true);
    if (last >= 0) {
      counted[last] = false;
      undoCount += 1;
      renderCount();
      emit();
    }
  });
  deps.audio.attachHoldToHear(undoBtn, 'coins.count.uncount');

  // ——— Assemble ———
  if (deps.mode === 'build') {
    el.appendChild(iconLabel({ key: 'coins.tray.label', audio: deps.audio }));
    el.appendChild(bank);
    el.appendChild(tray);
    el.appendChild(totalLine);
    renderBuild();
  } else {
    el.appendChild(tray);
    el.appendChild(totalLine);
    el.appendChild(undoBtn);
    renderCount();
  }

  return {
    el,
    state: currentState,
    completeAmount(amount) {
      if (deps.mode === 'count') {
        counted.fill(true);
        renderCount();
      } else {
        placed.splice(0, placed.length, ...decomposeMinor(amount, deps.denominationsMinor));
        renderTray();
      }
      emit();
    },
    reset() {
      placed.length = 0;
      counted = (deps.coinsToCount ?? []).map(() => false);
      if (deps.mode === 'build') renderBuild();
      else renderCount();
      emit();
    },
    destroy() {
      clear(el);
      el.remove();
    },
  };
}

/**
 * Greedy decomposition of an amount into denominations (largest first) —
 * used to lay out the value-box coins for the counting tier.
 */
export function decomposeMinor(
  amountMinor: Minor,
  denominationsMinor: readonly Minor[],
): Minor[] {
  const coins: Minor[] = [];
  let remaining = Math.max(0, Math.round(amountMinor));
  const descending = [...denominationsMinor].sort((a, b) => b - a);
  for (const denom of descending) {
    while (denom > 0 && remaining >= denom) {
      coins.push(denom);
      remaining -= denom;
    }
  }
  return coins;
}
