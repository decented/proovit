/**
 * Independent reference solver (brief decision 5) + named error models
 * (brief decision 8).
 *
 * The solver re-evaluates the canonical expression string with no knowledge
 * of how the generator built it — the two-implementation agreement check is
 * generator-vs-solver, enforced by the validator. It also enumerates the
 * accepted-equivalents set so multi-valid or ambiguous keys are caught.
 *
 * Distractors are only ever produced by the named error transformations
 * below (shared id registry with the misconceptions/feedback subsystem).
 * Never random near-miss numbers. An error-model MATCH downstream is a
 * hypothesis, never a diagnosis (brief decision 9).
 */

import type { CurrencyDef } from '@core/types'
import { evalNumber, parseExpression, type ExprNode } from './expression'

/** Canonical answer recomputed from the canonical expression alone. */
export function solve(canonicalExpression: string): number {
  return evalNumber(canonicalExpression, {})
}

/**
 * Enumerate accepted answer forms for a canonical expression: the numeric
 * answer string, a 2-dp major-unit form for decimal currencies (minor units
 * per decisions.md A-11), and integer-equivalent decorations ("4.0").
 */
export function enumerateAccepted(
  canonicalExpression: string,
  currency?: CurrencyDef,
): string[] {
  const answer = solve(canonicalExpression)
  const out = new Set<string>([String(answer)])
  if (Number.isInteger(answer)) out.add(`${answer}.0`)
  if (currency && currency.decimalDisplay && Number.isInteger(answer)) {
    out.add((answer / currency.minorPerMajor).toFixed(2))
  }
  return [...out]
}

/** Numeric normalisation for the semantic-equivalence checks (4 vs "4.0"). */
export function normaliseValue(v: number | string): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const cleaned = v.replace(/[^0-9.-]/g, '')
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

export function semanticallyEqual(a: number | string, b: number | string): boolean {
  const na = normaliseValue(a)
  const nb = normaliseValue(b)
  if (na === null || nb === null) return false
  return Math.abs(na - nb) < 1e-9
}

// ---------------------------------------------------------------------------
// Named error models (shared taxonomy with src/content/misconceptions.ts —
// the feedback subsystem consumes the same ids)
// ---------------------------------------------------------------------------

export type ErrorModelId =
  | 'off_by_one'
  | 'operation_confusion'
  | 'count_by_wrong_group'
  | 'no_regrouping'
  | 'ones_slip'
  | 'partial_result_concatenation'

interface Flattened {
  op: '+' | '-' | '*' | '/' | null
  left: number | null
  right: number | null
  /** products under a top-level sum, for grouped-money shapes n*a + m*b */
  products: { l: number; r: number }[]
}

function numOf(node: ExprNode): number | null {
  if (node.t === 'num') return node.v
  if (node.t === 'neg') {
    const inner = numOf(node.e)
    return inner === null ? null : -inner
  }
  return null
}

function flatten(expression: string): Flattened {
  const node = parseExpression(expression)
  const out: Flattened = { op: null, left: null, right: null, products: [] }
  if (node.t !== 'bin') return out
  if (node.op === '+' || node.op === '-' || node.op === '*' || node.op === '/') {
    out.op = node.op
    out.left = numOf(node.l)
    out.right = numOf(node.r)
  }
  const collectProducts = (n: ExprNode): void => {
    if (n.t === 'bin' && n.op === '+') {
      collectProducts(n.l)
      collectProducts(n.r)
    } else if (n.t === 'bin' && n.op === '*') {
      const l = numOf(n.l)
      const r = numOf(n.r)
      if (l !== null && r !== null) out.products.push({ l, r })
    }
  }
  collectProducts(node)
  return out
}

const SWAPPED: Record<string, '+' | '-' | '*' | '/'> = {
  '*': '+',
  '/': '-',
  '+': '*',
  '-': '+',
}

function apply(op: '+' | '-' | '*' | '/', a: number, b: number): number {
  switch (op) {
    case '+':
      return a + b
    case '-':
      return a - b
    case '*':
      return a * b
    case '/':
      return b === 0 ? Number.NaN : a / b
  }
}

/**
 * Candidate distractor values for one named error model, in preference
 * order. Each value is the reproducible product of the stated buggy
 * procedure applied to the canonical expression — the reproducibility check
 * the validator runs is "recompute candidates, assert membership".
 */
export function errorModelCandidates(
  model: string,
  canonicalExpression: string,
  answer: number,
): number[] {
  const f = flatten(canonicalExpression)
  const candidates: number[] = []
  switch (model as ErrorModelId) {
    case 'off_by_one':
      candidates.push(answer + 1, answer - 1)
      break
    case 'ones_slip':
      // Slip of one in the ones column, preferring the downward slip so the
      // pair (off_by_one, ones_slip) yields distinct options.
      candidates.push(answer - 1, answer + 1)
      break
    case 'operation_confusion': {
      if (f.op && f.left !== null && f.right !== null) {
        candidates.push(apply(SWAPPED[f.op]!, f.left, f.right))
      }
      if (f.products.length >= 2) {
        // Grouped shapes: added everything instead of multiplying groups.
        candidates.push(f.products.reduce((s, p) => s + p.l + p.r, 0))
      }
      break
    }
    case 'count_by_wrong_group': {
      if (f.op === '*' && f.left !== null && f.right !== null) {
        candidates.push(
          f.left * (f.right + 1),
          f.left * (f.right - 1),
          (f.left + 1) * f.right,
          (f.left - 1) * f.right,
        )
      }
      if (f.op === '/' && f.left !== null && f.right !== null) {
        candidates.push(f.left / (f.right + 1), f.left / (f.right - 1))
      }
      if (f.products.length >= 2) {
        const groupCounts = f.products.reduce((s, p) => s + p.l, 0)
        for (const p of f.products) candidates.push(groupCounts * p.r)
      }
      break
    }
    case 'no_regrouping': {
      if (f.op === '+' && f.left !== null && f.right !== null) {
        const ones = ((f.left % 10) + (f.right % 10)) % 10
        const tens = Math.floor(f.left / 10) + Math.floor(f.right / 10)
        candidates.push(tens * 10 + ones)
      }
      break
    }
    case 'partial_result_concatenation': {
      if (f.op === '+' && f.left !== null && f.right !== null) {
        const ones = (f.left % 10) + (f.right % 10)
        const tens = Math.floor(f.left / 10) + Math.floor(f.right / 10)
        candidates.push(Number(`${tens}${ones}`))
      }
      break
    }
    default:
      break
  }
  return candidates.filter(
    (c) => Number.isFinite(c) && Number.isInteger(c) && c > 0 && c !== answer,
  )
}
