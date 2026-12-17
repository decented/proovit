import type { CurrencyDef, StringKey } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { t } from '@content/strings';
import { createAnswerEntry } from '../minigames/shared/answer-entry';
import { ensureMinigameStyles } from '../minigames/shared/styles';
import { decomposeMinor, type CoinTrayApi } from './coinTray';

/** A correct amount lays out the coins. Payment still needs the keeper's consent. */
export function createCoinAnswer(
  target: number, currency: CurrencyDef, tray: CoinTrayApi, audio: AudioPromptService,
  options: {
    displayUnits?: boolean;
    onWrong?(amount: number, attempts: number): void;
    onDirect?(mode: 'tapToPlace' | 'keyboard'): void;
  } = {},
) {
  ensureMinigameStyles();
  let attempts = 0;
  const help = document.createElement('span');
  const first = decomposeMinor(target, currency.denominationsMinor)[0] ?? 0;
  const entry = createAnswerEntry({
    t: key => t(key, { unit: currency.name }),
    currency: options.displayUnits ? currency : undefined,
    question: currency.code === 'GBP' ? 'minigame.direct.money' : currency.decimalDisplay ? 'coins.answer.cents' : 'coins.answer.units',
    onSubmit: (amount, via) => {
      options.onDirect?.(via);
      if (check(amount)) tray.completeAmount(target);
    },
  });
  entry.el.append(help);
  function check(amount: number): boolean {
    const right = amount === target;
    const key: StringKey = right ? 'minigame.direct.correct' : 'minigame.direct.retry';
    entry.feedback(key, right);
    void audio.speak(key);
    if (!right) {
      attempts++;
      options.onWrong?.(amount, attempts);
      if (attempts >= 2) {
        const slots = { coin: currency.format(first), rest: currency.format(target - first) };
        help.textContent = t('coins.answer.help', slots);
        void audio.speak('coins.answer.help', slots);
      }
    } else help.textContent = '';
    return right;
  }
  return { el: entry.el, check };
}
