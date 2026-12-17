import type { StringCatalogue } from '../index';

/**
 * Strings for the optional bring-your-own-key AI layer. Two registers in one file:
 *
 *  - `ai.pip.*` — Pip's own canned lines for when she can't or won't answer
 *    a free-form question (`@app/ai/guideChat`). Child-facing:
 *    written so a child never learns whether the network failed, the lint
 *    fired, or she simply declined, and must pass the same voice lint as
 *    every other line she speaks (style guide §3).
 *
 *  - `ai.settings.*` — the grown-up AI settings screen
 *    (`@app/shell/aiSettings`): provider/key/model fields, the connection
 *    test, and the consent copy for each of the four capabilities. Adult
 *    register (style guide §6) — registered as an adult area in the string
 *    lint (`defaultLintConfig.adultAreaPrefixes`) so school-register words
 *    like "test" and "answer" are allowed here, the same way `parent.*` is.
 *    Banned lexemes (wrong, hurry, streak, etc.) still apply everywhere.
 */
export const ai: StringCatalogue = {
  // ——— Pip's canned lines (child-facing) ———
  'ai.pip.cannotAnswer': {
    text: "I'm not sure about that one. Ask me something about the farm.",
  },
  'ai.pip.notTheAnswer': {
    text: 'I could tell you, but working it out is the good bit. How many in each group?',
  },
  'ai.pip.enoughForToday': {
    text: "That's plenty of asking for one day. Come and find me tomorrow.",
  },

  // ——— AI settings screen (adult-facing) ———
  'ai.settings.title': { text: 'AI features (optional)' },
  'ai.settings.intro': {
    text:
      'Everything here is switched off until you add your own key with an AI provider. ' +
      'The farm plays fully without it — nothing below is needed.',
  },
  'ai.settings.neverSeesKey': {
    text:
      'Proovit never sees your key, never sits in the middle of the request, and never ' +
      'charges you for any of this.',
  },

  // Provider / key / model / voice fields.
  'ai.settings.providerLabel': { text: 'Provider' },
  'ai.settings.providerOption.openai': { text: 'OpenAI' },
  'ai.settings.providerOption.groq': { text: 'Groq' },
  'ai.settings.apiKeyLabel': { text: 'API key' },
  'ai.settings.apiKeyHint': {
    text: 'Stored only on this device. We never see it and never send it anywhere but the provider you choose.',
  },
  'ai.settings.apiKeyMasked': { text: 'Saved key: {masked}' },
  'ai.settings.modelLabel': { text: 'Model' },
  'ai.settings.voiceLabel': { text: 'Voice' },

  // Test-connection / save actions and the test's plain-language outcomes.
  'ai.settings.action.testConnection': { text: 'Test connection', iconId: 'sparkle' },
  'ai.settings.action.save': { text: 'Save', iconId: 'check' },
  'ai.settings.testResult.success': { text: 'Connected — that key and model work.' },
  'ai.settings.testResult.invalidKey': {
    text: "That key wasn't accepted by the provider. Double-check it and save it again.",
  },
  'ai.settings.testResult.rateLimited': {
    text: 'The provider is asking us to slow down. Wait a moment, then test again.',
  },
  'ai.settings.testResult.modelNotFound': {
    text: "That model name isn't recognised by this provider. Check the spelling or pick another.",
  },
  'ai.settings.testResult.disallowedBaseUrl': {
    text: "That address isn't on our supported list of providers.",
  },
  'ai.settings.testResult.connectionFailed': {
    text: "Couldn't reach the provider. Check the connection and test again.",
  },

  // Capability toggles and their consent copy.
  'ai.settings.capability.betterVoice.label': { text: 'Better voice' },
  'ai.settings.capability.betterVoice.consent': {
    text:
      "When this is on, the game's own lines, as they would be read aloud, are sent to your " +
      'provider to be turned into a natural voice. A line can include a name you or your child ' +
      "chose, such as an animal's. Nothing your child says is ever sent, and nothing is sent " +
      'while this is switched off.',
  },
  'ai.settings.capability.askPip.label': { text: 'Ask Pip' },
  'ai.settings.capability.askPip.consent': {
    text:
      "When this is on, your child's typed question leaves this device and goes to the " +
      'provider you chose, so Pip can answer. Nothing else is sent, and nothing is kept by us.',
  },
  'ai.settings.capability.spokenHints.label': { text: 'Spoken hints' },
  'ai.settings.capability.spokenHints.consent': {
    text:
      'When this is on, hint text drawn from what your child is working on, and your ' +
      "child's mastery tier (how well they are doing on that skill), leave this device and " +
      'go to the provider you chose, to be reworded before it is read aloud. They are sent ' +
      'only while this is switched on.',
  },
  'ai.settings.capability.talkBack.label': { text: 'Talk back' },
  'ai.settings.capability.talkBack.consent': {
    text:
      "When this is on, your child's voice recording leaves this device and goes to the " +
      'provider you chose, to be turned into text. It is sent once and then discarded — never saved.',
  },

  // Forget-key action.
  'ai.settings.action.forgetKey': { text: 'Forget this key', iconId: 'cross-soft' },
};
