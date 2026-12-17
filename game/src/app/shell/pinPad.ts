/**
 * The 4-digit PIN pad flow — set-on-first-use (with confirm), or enter and
 * match against an existing hash. Extracted out of parentArea.ts so it has
 * exactly one implementation, shared by the parent area's own gate
 * (parentArea.ts) and PinAdultGate's transient overlay (pinAdultGate.ts).
 */

import type { AudioPromptService } from '@core/ports';
import { hash32 } from '@core/rng';
import { t } from '@content/strings/index';
import { h, clear, iconLabel, button, panel } from '@ui/overlays/dom';
import type { ShellMetaStore } from './ports';

const PIN_LENGTH = 4;
const PIN_SALT = 'little-acres:parent-pin:v1';

async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`${PIN_SALT}:${pin}`);
  if (crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Insecure-context fallback (file:// on some setups): weaker but local-only.
  return `fnv:${hash32(`${PIN_SALT}:${pin}`).toString(16)}`;
}

export interface PinGateDeps {
  meta: Pick<ShellMetaStore, 'getParentPinHash' | 'setParentPinHash'>;
  audio: AudioPromptService;
  /** Called once the entered/confirmed PIN matches (or is freshly set). */
  onSuccess: () => void;
  /** Called when the grown-up backs out without completing the gate. */
  onCancel: () => void;
  /**
   * Whether the pad renders its own "Grown-ups' area" heading. Defaults to
   * true (parentArea.ts renders the gate inline with no other heading in
   * `el`). Callers that already host the pad inside a titled container —
   * e.g. PinAdultGate's `overlay()`, whose header already carries this same
   * title — pass `false` so the dialog gets exactly one h2, not two.
   */
  showHeading?: boolean;
}

/**
 * Renders the PIN pad into `el`, replacing its contents. `storedHash` null
 * means first-use: the pad asks for a new PIN twice (set, then confirm) and
 * stores its hash. A non-null hash asks for the existing PIN and calls
 * `onSuccess` on match, or re-prompts on mismatch.
 */
export function renderPinGate(
  el: HTMLElement,
  storedHash: string | null,
  deps: PinGateDeps,
  promptKeyOverride?: string,
): void {
  clear(el);
  const pane = panel('la-stack');
  if (deps.showHeading !== false) {
    pane.appendChild(iconLabel({ key: 'parent.gate.title', tag: 'h2', audio: deps.audio }));
  }

  const firstUse = storedHash === null;
  let stage: 'enter' | 'confirm' = 'enter';
  let firstEntry = '';
  let digits = '';

  const prompt = h('p');
  const setPrompt = (key: string) => {
    prompt.textContent = t(key);
    deps.audio.attachHoldToHear(prompt, key);
  };
  setPrompt(promptKeyOverride ?? (firstUse ? 'parent.gate.setPin' : 'parent.gate.enterPin'));
  pane.appendChild(prompt);

  const dots = h('div', 'la-pindots');
  dots.setAttribute('aria-live', 'polite');
  const renderDots = () => {
    dots.textContent = '•'.repeat(digits.length);
  };
  renderDots();
  pane.appendChild(dots);

  const pad = h('div', 'la-pinpad');
  const digitOrder = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
  for (const digit of digitOrder) {
    const btn = h('button', 'la-btn la-btn--secondary', digit);
    btn.type = 'button';
    btn.setAttribute('aria-label', t('parent.gate.digit', { digit }));
    btn.addEventListener('click', () => void onDigit(digit));
    pad.appendChild(btn);
  }
  const clearBtn = button({
    key: 'parent.gate.clear',
    kind: 'quiet',
    audio: deps.audio,
    onPress: () => {
      digits = '';
      renderDots();
    },
  });
  pad.appendChild(clearBtn);
  pane.appendChild(pad);

  pane.appendChild(
    button({ key: 'common.action.back', kind: 'quiet', audio: deps.audio, onPress: deps.onCancel }),
  );
  el.appendChild(pane);

  async function onDigit(digit: string): Promise<void> {
    if (digits.length >= PIN_LENGTH) return;
    digits += digit;
    renderDots();
    if (digits.length < PIN_LENGTH) return;

    if (firstUse) {
      if (stage === 'enter') {
        firstEntry = digits;
        digits = '';
        stage = 'confirm';
        renderDots();
        setPrompt('parent.gate.confirmPin');
        return;
      }
      if (digits === firstEntry) {
        const hashed = await hashPin(digits);
        await deps.meta.setParentPinHash(hashed);
        deps.onSuccess();
      } else {
        renderPinGate(el, null, deps, 'parent.gate.mismatch');
      }
      return;
    }

    const hashed = await hashPin(digits);
    if (hashed === storedHash) {
      deps.onSuccess();
    } else {
      digits = '';
      renderDots();
      setPrompt('parent.gate.noMatch');
    }
  }
}
