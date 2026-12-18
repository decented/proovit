import type { ActivityResult, Clock, CurrencyDef, HintEvent, StringKey, ValidatedTaskInstance } from '@core/types';
import type { PurchaseQuestion } from '@core/economy/purchaseTask';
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
    onDirect?(mode: 'tapToPlace' | 'keyboard', amount: number): void;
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
      options.onDirect?.(via, amount);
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

/** Each coin prompt gets its own first attempt, support and response time. */
export function createPaymentAnswer(
  question: PurchaseQuestion, currency: CurrencyDef, tray: CoinTrayApi, audio: AudioPromptService, clock: Clock,
) {
  const target = question.kind === 'change' ? question.paidMinor - question.priceMinor : question.priceMinor;
  const renderReadyAt = clock.monotonicMs();
  const directModes = new Set<'keyboard' | 'tapToPlace'>();
  let directAt: number | null = null;
  let filledAt: number | null = null;
  let firstResponse: number | null = null;
  let missed = false;
  let workedSolutionShown = false;
  const hints: HintEvent[] = [];
  const answer = createCoinAnswer(target, currency, tray, audio, {
    displayUnits: true,
    onWrong(amount, attempts) {
      firstResponse ??= amount;
      missed = true;
      filledAt = null; // They may have edited the coins after a correct typed answer.
      if (attempts >= 2) hints.push({ stage: 5, atMs: clock.monotonicMs(), requested: false, kind: 'coin-decomposition' });
    },
    onDirect(mode, amount) {
      directModes.add(mode);
      firstResponse ??= amount;
      const now = clock.monotonicMs();
      directAt ??= now;
      if (amount === target) {
        filledAt = now;
        // Change needs subtraction. Typing a displayed price asks the game
        // to demonstrate which coins to choose.
        workedSolutionShown = question.kind !== 'change';
      }
    },
  });

  function result(task: ValidatedTaskInstance | null): ActivityResult {
    const state = tray.state();
    const submittedAt = filledAt ?? clock.monotonicMs();
    const firstActionAt = Math.min(directAt ?? submittedAt, state.firstActionAtMs ?? submittedAt);
    const correct = state.totalMinor === target;
    const selfCorrected = missed && correct;
    return {
      taskInstanceId: task?.instanceId ?? `purchase:${question.kind}`,
      minigameId: 'purchase',
      firstResponse: firstResponse ?? state.totalMinor,
      finalResponse: state.totalMinor,
      mathematicallyCorrect: correct,
      selfCorrected,
      independentlyCorrect: correct && !selfCorrected && !workedSolutionShown,
      assistLevel: hints.length ? 5 : 0,
      hints: [...hints],
      errorCodes: missed || !correct ? ['TOTAL_MISMATCH'] : [],
      misconceptionCode: null,
      repaired: selfCorrected && !workedSolutionShown,
      workedSolutionShown,
      randomSearch: false,
      representationRevealCount: 0,
      latency: {
        decisionMs: Math.max(0, firstActionAt - renderReadyAt),
        executionMs: Math.max(0, submittedAt - firstActionAt),
        excludedMs: 0,
        interactionDemand: task?.interactionDemand ?? 'tap',
        renderReadyAt, firstActionAt, submittedAt,
        interrupted: false,
        backgroundMs: 0,
      },
      misdropCount: 0,
      undoCount: state.undoCount,
      instructionReplays: 0,
      dragCancellations: state.dragCancellations,
      nearMissCount: 0,
      inputModesUsed: [...new Set([...state.inputModesUsed, ...directModes])],
      strategyObservations: directModes.size ? ['direct-answer'] : [],
      usedManipulative: state.inputModesUsed.length > 0,
      stateSnapshots: [{ ...question, coins: state.placedMinor }],
      completionState: 'completed',
    };
  }
  return { ...answer, result };
}
