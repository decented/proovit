/**
 * PIN-based AdultGate — proves a grown-up is present via the same 4-digit
 * pad used inside the parent area (./pinPad), mounted as a transient modal
 * overlay that resolves a promise rather than opening the full parent area.
 * The AI settings screen (and anything else gated by AdultGate) depend only
 * on the AdultGate interface, never on the PIN pad directly, so a future
 * verified-adult implementation drops in without touching any AI code (spec §6.1).
 */

import type { AudioPromptService } from '@core/ports';
import { overlay } from '@ui/overlays/dom';
import { injectUiStyles } from '@ui/overlays/styles';
import { renderPinGate } from './pinPad';
import type { AdultGate, AdultIdentity, ShellMetaStore } from './ports';

export interface PinAdultGateDeps {
  meta: Pick<ShellMetaStore, 'getParentPinHash' | 'setParentPinHash'>;
  audio: AudioPromptService;
  /** Where the transient overlay mounts. The caller owns the app root. */
  mount: (el: HTMLElement) => void;
}

/**
 * Wraps the shared PIN pad as an `AdultGate`. `reason` is accepted for the
 * interface's sake but the PIN pad does not vary its prompt by reason — it
 * proves presence only, never what the presence is for.
 */
export function createPinAdultGate(deps: PinAdultGateDeps): AdultGate {
  let lastIdentity: AdultIdentity | null = null;

  async function prove(_reason: 'ai-settings' | 'data' | 'value'): Promise<boolean> {
    // A cancelled or failed check must not inherit the preceding result.
    lastIdentity = null;
    injectUiStyles();
    const storedHash = await deps.meta.getParentPinHash();
    const parts = overlay({ titleKey: 'parent.gate.title', audio: deps.audio });
    parts.root.classList.add('la-overlay--grownup');

    return new Promise<boolean>((resolve) => {
      const finish = (ok: boolean): void => {
        lastIdentity = ok ? { kind: 'pin', id: null } : null;
        parts.root.remove();
        resolve(ok);
      };
      renderPinGate(parts.body, storedHash, {
        meta: deps.meta,
        audio: deps.audio,
        onSuccess: () => finish(true),
        onCancel: () => finish(false),
        // overlay()'s own header already carries this title (parts.body is
        // the panel body beneath it) — without this the dialog would show
        // the same "Grown-ups' area" h2 twice.
        showHeading: false,
      });
      deps.mount(parts.root);
    });
  }

  function identity(): AdultIdentity | null {
    return lastIdentity;
  }

  return { prove, identity };
}
