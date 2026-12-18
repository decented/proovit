/**
 * String lint — unit-testable scan of the merged string catalogue
 * (motivation brief D9; style guide §3). Fails the build on banned lexemes,
 * school-register words in child-facing areas, and action strings without
 * an icon. Reused by the verification pass and, at runtime, by the
 * EthicsGuard's vetoDialogue.
 *
 * Headless core module: the catalogue is passed IN (structural type below)
 * — no import from src/content (architecture import rules).
 */

export interface LintEntry {
  text: string;
  iconId?: string;
  audioText?: string;
}

export type LintableCatalogue = Record<string, LintEntry>;

export interface LintIssue {
  key: string;
  kind: 'banned-lexeme' | 'school-register' | 'missing-icon';
  /** The lexeme or rule that matched. */
  match: string;
}

export interface LintConfig {
  /** Keys exempted entirely (explicit whitelist for false positives). */
  whitelistKeys: readonly string[];
  /** Key prefixes whose audience is an adult — school register allowed. */
  adultAreaPrefixes: readonly string[];
  /** Keys matching this pattern label actions/objects and require iconId. */
  actionKeyPattern: RegExp;
}

/**
 * Banned everywhere player-facing (COMMON list + brief D9): guilt, urgency,
 * shame, identity praise, retention pressure. Each entry is matched as a
 * whole word/phrase, case-insensitive; `quick` also catches `quickly`.
 */
export const BANNED_LEXEMES: readonly string[] = [
  'wrong',
  'incorrect',
  'oops',
  'try again',
  'hurry',
  'quick',
  'streak',
  'missed you',
  'miss you',
  'waiting for you',
  "don't go",
  'lonely',
  'sad because',
  'last chance',
  'expires',
  'clever',
  'genius',
];

/**
 * School-test and imposed-work register — banned in child-facing areas
 * (style guide §3.8, §1: nothing on the surface says maths). The farm has
 * "jobs", never "chores"; the pedagogy is never named to the child.
 */
export const SCHOOL_REGISTER: readonly string[] = [
  'question',
  'answer',
  'correct',
  'test',
  'score',
  'level',
  'chore',
  'maths',
  'number work',
  'homework',
];

export const defaultLintConfig: LintConfig = {
  // `minigame.direct.say` is the state-the-answer shortcut, in the child's
  // OWN voice ("That's my answer") — their word for their own thought, not
  // the system testing them. The one licensed use of the register.
  whitelistKeys: ['minigame.direct.say'],
  // `ai.settings.*` is the grown-up AI settings screen; `ai.pip.*`
  // is Pip's own child-facing speech and deliberately NOT listed here, so
  // it stays held to the same lint as everything else she says.
  adultAreaPrefixes: ['parent.', 'ai.settings.', 'desk.', 'everyday.'],
  actionKeyPattern: /\.action\./,
};

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function lexemeRegex(lexeme: string): RegExp {
  // Whole word/phrase; allow a simple plural/adverb tail on the last word
  // so "answers", "scores", "quickly" are caught too.
  return new RegExp(`\\b${escapeRegex(lexeme)}(s|ly)?\\b`, 'i');
}

const bannedPatterns = BANNED_LEXEMES.map((l) => ({ lexeme: l, re: lexemeRegex(l) }));
const schoolPatterns = SCHOOL_REGISTER.map((l) => ({ lexeme: l, re: lexemeRegex(l) }));

export function lintEntry(
  key: string,
  entry: LintEntry,
  config: LintConfig = defaultLintConfig,
): LintIssue[] {
  if (config.whitelistKeys.includes(key)) return [];
  const issues: LintIssue[] = [];
  const texts = [entry.text, entry.audioText ?? ''];
  const isAdultArea = config.adultAreaPrefixes.some((p) => key.startsWith(p));

  for (const text of texts) {
    if (!text) continue;
    for (const { lexeme, re } of bannedPatterns) {
      if (re.test(text)) issues.push({ key, kind: 'banned-lexeme', match: lexeme });
    }
    if (!isAdultArea) {
      for (const { lexeme, re } of schoolPatterns) {
        if (re.test(text)) issues.push({ key, kind: 'school-register', match: lexeme });
      }
    }
  }

  if (config.actionKeyPattern.test(key) && !entry.iconId) {
    issues.push({ key, kind: 'missing-icon', match: 'action strings require iconId' });
  }
  return issues;
}

/** Lints the whole (merged) catalogue. Empty result = pass. */
export function lintCatalogue(
  catalogue: LintableCatalogue,
  config: LintConfig = defaultLintConfig,
): LintIssue[] {
  const issues: LintIssue[] = [];
  for (const [key, entry] of Object.entries(catalogue)) {
    issues.push(...lintEntry(key, entry, config));
  }
  return issues;
}
