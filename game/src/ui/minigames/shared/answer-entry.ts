import { readCurrencyAmount } from '@content/currencies';
import type { CurrencyDef, StringKey } from '@core/types';

export interface AnswerChoice {
  label: StringKey;
  value: number;
}

/** Both routes stay available. A wrong guess never alters the working tray. */
export function createAnswerEntry(opts: {
  t(key: StringKey): string;
  question: StringKey;
  currency?: CurrencyDef;
  choices?: AnswerChoice[];
  onSubmit(value: number, via: 'keyboard' | 'tapToPlace'): void;
  onEdit?(): void;
}) {
  const form = document.createElement('form');
  form.className = 'mg-answer';
  const label = document.createElement('label');
  const question = document.createElement('span');
  question.textContent = opts.currency
    ? opts.t(opts.currency.code === 'GBP' ? 'coins.answer.pounds' : 'coins.answer.amount') + ' (' + opts.currency.symbol + ')'
    : opts.t(opts.question);
  label.append(question);
  const input = document.createElement('input');
  input.type = 'text';
  input.inputMode = opts.currency?.decimalDisplay ? 'decimal' : 'numeric';
  input.autocomplete = 'off';
  input.enterKeyHint = 'done';
  if (opts.currency?.decimalDisplay) input.placeholder = '0.00';
  else input.pattern = '[0-9]+';
  input.required = true;
  const check = document.createElement('button');
  check.type = 'submit';
  check.className = 'mg-btn mg-btn--primary';
  check.textContent = opts.t('minigame.direct.check');
  let via: 'keyboard' | 'tapToPlace' = 'keyboard';
  form.onpointerdown = () => { via = 'tapToPlace'; };
  form.append(label);
  if (opts.choices) {
    for (const choice of opts.choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mg-btn';
      button.textContent = opts.t(choice.label);
      button.onclick = () => opts.onSubmit(choice.value, via);
      form.append(button);
    }
  } else {
    label.append(input);
    form.append(check);
  }
  const hint = document.createElement('span');
  hint.className = 'mg-answer-hint';
  hint.textContent = opts.t('minigame.direct.orWork');
  const status = document.createElement('strong');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  form.append(hint, status);
  input.oninput = () => { input.setCustomValidity(''); opts.onEdit?.(); };
  form.onkeydown = e => { via = 'keyboard'; e.stopPropagation(); };
  form.onsubmit = e => {
    e.preventDefault();
    if (opts.currency) {
      const amount = readCurrencyAmount(input.value, opts.currency);
      if (amount !== null) opts.onSubmit(amount, via);
      else {
        input.setCustomValidity(opts.t('coins.answer.format'));
        input.reportValidity();
      }
    } else if (/^\d+$/.test(input.value.trim()) && Number.isSafeInteger(Number(input.value))) {
      opts.onSubmit(Number(input.value), via);
    }
  };
  return {
    el: form,
    input,
    feedback(key: StringKey, correct: boolean) {
      status.textContent = opts.t(key);
      form.dataset.result = correct ? 'correct' : 'retry';
      hint.hidden = true;
      if (correct) {
        for (const el of form.querySelectorAll('button,input')) (el as HTMLInputElement).disabled = true;
      } else if (input.isConnected && form.contains(document.activeElement)) {
        input.focus();
        input.select();
      }
    },
  };
}
