/**
 * AI settings — the parent-gated screen for BYOK AI features.
 * Reached from the parent area only after a grown-up has proven presence
 * through the `AdultGate` interface (never the PIN pad directly — the caller
 * that constructs this screen is responsible for calling `adultGate.prove
 * ('ai-settings')` first; see `game.ts`'s `openAiSettings`). That
 * decoupling is what lets a future verified-adult credential replace the PIN pad
 * without touching this file.
 *
 * Everything here reads/writes through `providerStore` (@app/ai/providerStore)
 * — the provider/key/model/voice config and the four independent capability
 * toggles. Per docs/decisions.md B-1, capabilities are NOT gated on
 * `isConfigured()` here either: a grown-up can switch a capability on before
 * ever saving a key (the store allows it, and every consumer of a capability
 * checks `isConfigured()` itself before spending it) — this screen only
 * reflects and writes what is stored, same as the store's own contract.
 *
 * Quiet adult styling (style guide §6): same palette as parentArea.ts,
 * denser text allowed, no game chrome.
 */

import { t } from '@content/strings/index';
import { h, clear, iconLabel, button, toggleRow, overlay } from '@ui/overlays/dom';
import { injectUiStyles } from '@ui/overlays/styles';
import type { AudioPromptService } from '@core/ports';
import { maskKey, type AiCapabilities, type ProviderStore } from '@app/ai/providerStore';
import { testConnection, type TestConnectionError } from '@app/ai/transport';

/** The slice of `TtsCache` this screen needs — cleared alongside the key on "Forget this key". */
export interface AiSettingsCache {
  clear(): Promise<void>;
}

export interface AiSettingsDeps {
  providerStore: ProviderStore;
  cache: AiSettingsCache;
  audio: AudioPromptService;
  onBack: () => void;
}

export interface AiSettingsApi {
  el: HTMLElement;
  destroy(): void;
}

type ProviderId = 'openai' | 'groq';

/** Sensible per-provider defaults (brief). Not user-editable base URLs — only
 * openai/groq are offered, and both resolve to an allowlisted origin
 * (`@app/ai/transport#ALLOWED_ORIGINS`), so there is no free-text base-URL
 * field for a grown-up to mistype. */
const PROVIDER_DEFAULTS: Record<ProviderId, { baseUrl: string; model: string; ttsVoice: string }> = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', ttsVoice: 'nova' },
  groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.1-8b-instant', ttsVoice: 'hannah' },
};

const TEST_RESULT_KEY: Record<'success' | TestConnectionError, string> = {
  success: 'ai.settings.testResult.success',
  invalidKey: 'ai.settings.testResult.invalidKey',
  rateLimited: 'ai.settings.testResult.rateLimited',
  modelNotFound: 'ai.settings.testResult.modelNotFound',
  disallowedBaseUrl: 'ai.settings.testResult.disallowedBaseUrl',
  connectionFailed: 'ai.settings.testResult.connectionFailed',
};

/**
 * Only the capabilities with a real, reachable consumer are offered here.
 * `askPip` (`@app/ai/guideChat#createGuideChat`) and `talkBack`
 * (`@app/ai/pushToTalk#createPushToTalk`) are BUILT and TESTED but have no
 * caller anywhere in `src/` yet — no chat surface or push-to-talk button
 * exists for either to attach to. Showing their toggles here would let a
 * grown-up switch on consent copy ("your child's words/voice leave this
 * device") for a data flow that cannot actually happen, which is worse than
 * not offering the capability at all. Restore their two entries below the
 * moment a real UI calls either module — see docs/decisions.md B-9.
 */
const CAPABILITY_FIELDS: readonly {
  field: keyof AiCapabilities;
  labelKey: string;
  consentKey: string;
}[] = [
  {
    field: 'betterVoice',
    labelKey: 'ai.settings.capability.betterVoice.label',
    consentKey: 'ai.settings.capability.betterVoice.consent',
  },
  {
    field: 'spokenHints',
    labelKey: 'ai.settings.capability.spokenHints.label',
    consentKey: 'ai.settings.capability.spokenHints.consent',
  },
];

export function createAiSettings(deps: AiSettingsDeps): AiSettingsApi {
  injectUiStyles();
  const parts = overlay({ titleKey: 'ai.settings.title', audio: deps.audio, onExit: deps.onBack, wide: true });
  parts.root.classList.add('la-overlay--grownup');
  const body = parts.body;

  const saved = deps.providerStore.get();
  let providerId: ProviderId = saved?.provider === 'groq' ? 'groq' : 'openai';
  let model = saved && saved.provider === providerId ? saved.model : PROVIDER_DEFAULTS[providerId].model;
  let ttsVoice =
    saved && saved.provider === providerId ? saved.ttsVoice : PROVIDER_DEFAULTS[providerId].ttsVoice;

  body.appendChild(iconLabel({ key: 'ai.settings.intro', tag: 'p', audio: deps.audio }));

  // ——— Provider picker ———
  const providerRow = h('div', 'la-stack');
  providerRow.appendChild(iconLabel({ key: 'ai.settings.providerLabel', tag: 'h3', audio: deps.audio }));
  const providerSegment = h('div', 'la-segment');
  providerRow.appendChild(providerSegment);

  // ——— API key ———
  const keyRow = h('div', 'la-stack');
  keyRow.appendChild(iconLabel({ key: 'ai.settings.apiKeyLabel', tag: 'h3', audio: deps.audio }));
  const keyInput = h('input', 'la-input');
  keyInput.type = 'password';
  keyInput.autocomplete = 'off';
  keyInput.setAttribute('aria-label', t('ai.settings.apiKeyLabel'));
  keyRow.appendChild(keyInput);
  const maskedLine = h('p', 'la-quiet-line');
  keyRow.appendChild(maskedLine);
  keyRow.appendChild(
    iconLabel({ key: 'ai.settings.apiKeyHint', tag: 'p', className: 'la-quiet-line', audio: deps.audio }),
  );

  // ——— Model ———
  const modelRow = h('div', 'la-setting-row');
  modelRow.appendChild(iconLabel({ key: 'ai.settings.modelLabel', audio: deps.audio }));
  const modelInput = h('input', 'la-input');
  modelInput.type = 'text';
  modelInput.value = model;
  modelInput.setAttribute('aria-label', t('ai.settings.modelLabel'));
  modelInput.addEventListener('input', () => {
    model = modelInput.value;
  });
  modelRow.appendChild(modelInput);

  // ——— Voice ———
  const voiceRow = h('div', 'la-setting-row');
  voiceRow.appendChild(iconLabel({ key: 'ai.settings.voiceLabel', audio: deps.audio }));
  const voiceInput = h('input', 'la-input');
  voiceInput.type = 'text';
  voiceInput.value = ttsVoice;
  voiceInput.setAttribute('aria-label', t('ai.settings.voiceLabel'));
  voiceInput.addEventListener('input', () => {
    ttsVoice = voiceInput.value;
  });
  voiceRow.appendChild(voiceInput);

  // ——— Provider buttons (built after the fields they update exist) ———
  const providerButtons = new Map<ProviderId, HTMLButtonElement>();
  const renderProviderButtons = (): void => {
    for (const [id, btn] of providerButtons) btn.setAttribute('aria-pressed', String(id === providerId));
  };
  for (const id of ['openai', 'groq'] as const) {
    const btn = button({
      key: id === 'openai' ? 'ai.settings.providerOption.openai' : 'ai.settings.providerOption.groq',
      kind: 'secondary',
      audio: deps.audio,
      onPress: () => {
        if (providerId === id) return;
        providerId = id;
        // A deliberate provider switch resets the provider-specific fields
        // to that provider's own defaults — a stale OpenAI model name left
        // in the box after switching to Groq would just fail the test.
        model = PROVIDER_DEFAULTS[id].model;
        ttsVoice = PROVIDER_DEFAULTS[id].ttsVoice;
        modelInput.value = model;
        voiceInput.value = ttsVoice;
        renderProviderButtons();
      },
    });
    providerButtons.set(id, btn);
    providerSegment.appendChild(btn);
  }
  renderProviderButtons();

  // ——— Test connection / Save ———
  const actionRow = h('div', 'la-row');
  const resultLine = h('p', 'la-setting-row');

  function currentKey(): string {
    const entered = keyInput.value.trim();
    if (entered) return entered;
    return deps.providerStore.get()?.apiKey ?? '';
  }

  function updateActionButtons(): void {
    const has = currentKey().length > 0;
    testBtn.disabled = !has;
    saveBtn.disabled = !has;
  }
  keyInput.addEventListener('input', updateActionButtons);

  function showTestResult(kind: 'success' | TestConnectionError | null): void {
    clear(resultLine);
    if (!kind) return;
    resultLine.appendChild(
      iconLabel({
        key: TEST_RESULT_KEY[kind],
        iconId: kind === 'success' ? 'tick-circle' : 'cross-soft',
        audio: deps.audio,
        className: kind === 'success' ? 'la-card__done' : undefined,
      }),
    );
  }

  const testBtn = button({
    key: 'ai.settings.action.testConnection',
    kind: 'secondary',
    audio: deps.audio,
    onPress: () => {
      void (async () => {
        const apiKey = currentKey();
        if (!apiKey) return;
        testBtn.disabled = true;
        try {
          const result = await testConnection({
            baseUrl: PROVIDER_DEFAULTS[providerId].baseUrl,
            apiKey,
            model: model.trim() || PROVIDER_DEFAULTS[providerId].model,
          });
          showTestResult(result.ok ? 'success' : (result.error ?? 'connectionFailed'));
        } finally {
          updateActionButtons();
        }
      })();
    },
  });

  const saveBtn = button({
    key: 'ai.settings.action.save',
    kind: 'primary',
    audio: deps.audio,
    onPress: () => {
      void (async () => {
        const apiKey = currentKey();
        if (!apiKey) return;
        try {
          await deps.providerStore.set({
            provider: providerId,
            apiKey,
            model: model.trim() || PROVIDER_DEFAULTS[providerId].model,
            baseUrl: PROVIDER_DEFAULTS[providerId].baseUrl,
            ttsVoice: ttsVoice.trim() || PROVIDER_DEFAULTS[providerId].ttsVoice,
          });
          keyInput.value = '';
          renderMaskedLine();
          showTestResult(null);
        } catch {
          // `set()` only throws on an invalid base URL, which cannot happen
          // here — both provider defaults are allowlisted. Defensive no-op,
          // matching the house rule that a provider/storage failure is never
          // a broken screen.
        }
      })();
    },
  });
  actionRow.append(testBtn, saveBtn);
  updateActionButtons();

  function renderMaskedLine(): void {
    const cfg = deps.providerStore.get();
    maskedLine.textContent = cfg ? t('ai.settings.apiKeyMasked', { masked: maskKey(cfg.apiKey) }) : '';
  }
  renderMaskedLine();

  // ——— Capability toggles + consent copy ———
  const capsSection = h('div', 'la-stack');
  function renderCaps(): void {
    clear(capsSection);
    const current = deps.providerStore.capabilities();
    for (const cap of CAPABILITY_FIELDS) {
      const row = h('div', 'la-stack');
      row.appendChild(
        toggleRow({
          key: cap.labelKey,
          value: current[cap.field],
          audio: deps.audio,
          onChange: (v) => {
            void deps.providerStore.setCapabilities({ ...deps.providerStore.capabilities(), [cap.field]: v });
          },
        }),
      );
      row.appendChild(
        iconLabel({ key: cap.consentKey, tag: 'p', className: 'la-quiet-line', audio: deps.audio }),
      );
      capsSection.appendChild(row);
    }
  }
  renderCaps();

  // ——— Forget this key ———
  const forgetBtn = button({
    key: 'ai.settings.action.forgetKey',
    kind: 'quiet',
    audio: deps.audio,
    onPress: () => {
      void (async () => {
        await deps.providerStore.clear();
        await deps.cache.clear();
        keyInput.value = '';
        providerId = 'openai';
        model = PROVIDER_DEFAULTS[providerId].model;
        ttsVoice = PROVIDER_DEFAULTS[providerId].ttsVoice;
        modelInput.value = model;
        voiceInput.value = ttsVoice;
        renderProviderButtons();
        renderMaskedLine();
        showTestResult(null);
        renderCaps();
        updateActionButtons();
      })();
    },
  });

  // ——— Assemble (visual order; independent of construction order above) ———
  body.append(
    providerRow,
    keyRow,
    modelRow,
    voiceRow,
    actionRow,
    resultLine,
    capsSection,
    forgetBtn,
    iconLabel({ key: 'ai.settings.neverSeesKey', tag: 'p', className: 'la-quiet-line', audio: deps.audio }),
  );

  return {
    el: parts.root,
    destroy() {
      parts.root.remove();
    },
  };
}
