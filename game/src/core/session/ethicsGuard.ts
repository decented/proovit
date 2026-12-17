/**
 * EthicsGuard — the rule-based, immutable prohibitions (motivation brief
 * D8). No optimiser, tuning entry or content entry can override these: the
 * rules object is frozen, and the guard's vetoes are consulted by the
 * SessionDirector and the dialogue path.
 */

import type { GameDayState, StringKey } from '@core/types';
import type { EthicsGuard, EthicsRules } from '@core/ports';
import { learning } from '@tuning/index';
import {
  defaultLintConfig,
  lintEntry,
  type LintableCatalogue,
  type LintConfig,
} from './stringLint';

/** All prohibitions, structurally false, frozen. Not tunable, by design. */
export const ETHICS_RULES: Readonly<EthicsRules> = Object.freeze({
  animalHarmFromAbsence: false,
  careDebtWhileClosed: false,
  affectionContingentOnScore: false,
  lossBasedStreaks: false,
  randomRewardSchedules: false,
  publicRankingsOrLeaderboards: false,
  rewardForDecliningStop: false,
  postStopRetentionPrompt: false,
  guiltOrUrgencyDialogue: false,
  notificationsOrReEngagement: false,
  timeLimitedEvents: false,
  visibleTimers: false,
  remoteTelemetry: false,
  currencyLossForWrongAnswer: false,
  remoteInferenceOptIn: false,
} as const);

/**
 * Runtime guard. The string lint backs vetoDialogue: any key whose text
 * would fail the lint (banned lexeme / school register) is vetoed before it
 * can reach the child. Unknown keys are vetoed too — nothing unreviewed
 * ships. vetoText applies the same lint to free text that never came from
 * the catalogue at all — model output, which is unreviewed by definition.
 *
 * remoteInferenceOptIn is the guard's EFFECTIVE, live value: the orchestrator
 * constructs the guard with the current capability flags (grown-up has
 * opted in via the AdultGate) rather than the frozen ETHICS_RULES default,
 * which stays false forever by policy.
 */
export function createEthicsGuard(
  catalogue: LintableCatalogue,
  lintConfig: LintConfig = defaultLintConfig,
  remoteInferenceOptIn: boolean = ETHICS_RULES.remoteInferenceOptIn,
): EthicsGuard {
  return {
    rules: ETHICS_RULES,
    remoteInferenceOptIn,
    vetoDialogue(key: StringKey): boolean {
      const entry = catalogue[key];
      if (!entry) return true; // unknown key: never speak unreviewed text
      return lintEntry(key, entry, lintConfig).some(
        (i) => i.kind === 'banned-lexeme' || i.kind === 'school-register',
      );
    },
    vetoText(text: string): boolean {
      const trimmed = text.trim();
      if (!trimmed) return true; // nothing to say is not something to show
      return lintEntry('generated', { text: trimmed }, lintConfig).some(
        (i) => i.kind === 'banned-lexeme' || i.kind === 'school-register',
      );
    },
    vetoClosureOffer(day: GameDayState): boolean {
      return day.closureOffersMade >= learning.session.closureOffersPerDayMax;
    },
  };
}
