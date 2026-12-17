/**
 * Answer-leak filter shared by every AI path that hands free-text model
 * output to a child mid-task (Ask Pip; hint voice): true if `n`
 * appears in `text` as a standalone number, with no digit immediately
 * before or after it.
 *
 * Deliberately NOT a `\b` word-boundary match: `\b` treats a trailing
 * letter as a boundary too, so "12kg" or "the 12th egg" would slip past
 * `\b12\b` untouched — a unit or ordinal suffix is exactly the kind of
 * thing an eager model would reach for to hand over the answer while
 * looking like it didn't. Excluding only digit neighbours (not letters) on
 * both sides catches those, while still leaving the digits of an unrelated
 * bigger number alone: `4` inside "14" and `12` inside "112" are both
 * preceded/followed by a digit, so neither matches. A decimal like "12.5"
 * IS caught (not preceded or followed by a digit) — the safe direction,
 * since a false-positive fallback costs nothing but a retry. See
 * docs/decisions.md B-3 for the review finding that fixed the original
 * `\b12\b` version of this filter.
 */
export function containsStandaloneNumber(text: string, n: number): boolean {
  const digits = String(Math.trunc(Math.abs(n)));
  return new RegExp(`(?<!\\d)${digits}(?!\\d)`).test(text);
}
