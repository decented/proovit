/**
 * Deterministic constraint engine. A world supplies optional context variables,
 * plausible ranges by role and, for money, denominations in minor units.
 */
import type { CurrencyDef, Rng } from '@core/types'
import { parseFactOperands, type AuthoredTemplate } from './authoring'
import { evalBool, evalNumber, identifiers, parseExpression } from './expression'

export interface ConstraintContext {
  /** `$`-prefixed context variables, bound once per (template, context). */
  contextVars: Record<string, number>
  /** Intersected sampling range per template variable. */
  ranges: Record<string, { min: number; max: number; step: number }>
  currency?: CurrencyDef
}

export function quantityContext(
  template: AuthoredTemplate,
  contextVars: Record<string, number> = {},
  limits: Readonly<Record<string, readonly [number, number]>> = {},
  currency?: CurrencyDef,
): ConstraintContext {
  const ranges: ConstraintContext['ranges'] = {}
  for (const v of template.variables) {
    const [lower, upper] = limits[v.name] ?? [v.min, v.max]
    ranges[v.name] = { min: Math.max(v.min, lower), max: Math.min(v.max, upper), step: v.step ?? 1 }
  }
  return { contextVars, ranges, currency }
}

/**
 * Pin template variables to the operands encoded in a fact-atom id
 * (template.operandBinding). Mutates `ctx.ranges` to single-value ranges so
 * `sampleVariables`/`checkBinding` produce exactly the asked fact. All-or-
 * nothing: if any mapped operand falls outside its intersected range, no
 * range is narrowed and sampling stays free (the template still serves the
 * domain). Returns whether pinning was applied.
 *
 * The runtime validator deliberately rebuilds its context WITHOUT pinning:
 * pinned values always lie inside the wide authored ranges, so validation is
 * unchanged, and curated fallbacks (whose bindings predate any specific
 * intent) remain acceptable as a last resort.
 */
export function pinOperandRanges(
  template: AuthoredTemplate,
  atomId: string,
  ctx: ConstraintContext,
): boolean {
  const binding = template.operandBinding
  if (!binding) return false
  const ops = parseFactOperands(atomId)
  if (!ops) return false
  const roles = (['a', 'b', 'result'] as const).filter(role => binding[role])
  if (!roles.length) return false
  // Either part of a number bond can occupy the filled spaces. For example,
  // a tray which needs at least one piece can start empty for 0 + 5.
  const orders = [ops]
  if ((atomId.startsWith('bonds.') || template.operandsCommute) && ops.a !== ops.b) orders.push({...ops, a:ops.b, b:ops.a})
  const fits = orders.find(order => roles.every(role => {
    const range = ctx.ranges[binding[role]!]
    return range && inRange(order[role], range)
  }))
  if (!fits) return false
  for (const role of roles) {
    const name = binding[role]!
    ctx.ranges[name] = { min: fits[role], max: fits[role], step: ctx.ranges[name]!.step }
  }
  return true
}

interface Assignment {
  target: string
  rhs: string
}

/** Constraints of the form `x == expr` (x a template variable not in its own
 *  RHS) are treated as derivations; the rest are boolean checks. */
function splitConstraints(template: AuthoredTemplate): {
  assignments: Assignment[]
  checks: string[]
} {
  const varNames = new Set(template.variables.map((v) => v.name))
  const assignments: Assignment[] = []
  const checks: string[] = []
  for (const c of template.constraints) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*==\s*(.+)$/.exec(c)
    if (m && varNames.has(m[1]!) && !identifiers(m[2]!).includes(m[1]!)) {
      assignments.push({ target: m[1]!, rhs: m[2]! })
    } else {
      checks.push(c)
    }
  }
  return { assignments, checks }
}

function inRange(
  value: number,
  range: { min: number; max: number; step: number },
): boolean {
  if (!Number.isFinite(value)) return false
  if (value < range.min || value > range.max) return false
  const offset = (value - range.min) / range.step
  return Math.abs(offset - Math.round(offset)) < 1e-9
}

function sampleFromRange(
  range: { min: number; max: number; step: number },
  rng: Rng,
): number | null {
  const steps = Math.floor((range.max - range.min) / range.step)
  if (steps < 0) return null
  return range.min + rng.int(0, steps) * range.step
}

function sampleDenomination(
  range: { min: number; max: number },
  currency: CurrencyDef,
  rng: Rng,
): number | null {
  const eligible = currency.denominationsMinor.filter(
    (d) => d >= range.min && d <= range.max,
  )
  if (eligible.length === 0) return null
  return rng.pick(eligible)
}

export interface CheckOutcome {
  ok: boolean
  failures: readonly string[]
}

/**
 * Full deterministic verification of a variable binding against the template
 * and registries — used for sampled bindings, curated fallbacks and by the
 * runtime validator. Never mutates.
 */
export function checkBinding(
  template: AuthoredTemplate,
  vars: Record<string, number>,
  ctx: ConstraintContext,
): CheckOutcome {
  const failures: string[] = []
  const scope: Record<string, number> = { ...ctx.contextVars, ...vars }
  for (const v of template.variables) {
    const value = vars[v.name]
    const range = ctx.ranges[v.name]!
    if (value === undefined) {
      failures.push(`unbound variable ${v.name}`)
      continue
    }
    if (!Number.isInteger(value)) failures.push(`${v.name} is not an integer`)
    if (v.kind === 'minor' && value < 0) failures.push(`${v.name} money amount below zero`)
    if (v.kind === 'minor' && v.name.startsWith('denom')) {
      if (!ctx.currency?.denominationsMinor.includes(value)) {
        failures.push(`${v.name}=${value} is not a ${ctx.currency?.code ?? 'known'} denomination`)
      }
    } else if (!inRange(value, range)) {
      failures.push(`${v.name}=${value} outside plausible range [${range.min}, ${range.max}]`)
    }
  }
  for (const c of template.constraints) {
    try {
      // Assignments double as equality checks here.
      const node = parseExpression(c)
      if (node.t === 'bin' && ['==', '!=', '<=', '>=', '<', '>', '&&', '||'].includes(node.op)) {
        if (!evalBool(c, scope)) failures.push(`constraint failed: ${c}`)
      } else {
        failures.push(`constraint is not a condition: ${c}`)
      }
    } catch (err) {
      failures.push(`constraint error in "${c}": ${(err as Error).message}`)
    }
  }
  return { ok: failures.length === 0, failures }
}

/**
 * Sample a complete, constraint-satisfying variable binding: independent
 * variables from intersected ranges (denominations from the currency
 * registry), derived variables via the assignment chain, then a full
 * `checkBinding`. Bounded rejection loop; null when unsatisfiable.
 */
export function sampleVariables(
  template: AuthoredTemplate,
  ctx: ConstraintContext,
  rng: Rng,
  maxTries = 40,
): Record<string, number> | null {
  const { assignments } = splitConstraints(template)
  const derived = new Set(assignments.map((a) => a.target))

  for (let attempt = 0; attempt < maxTries; attempt++) {
    const vars: Record<string, number> = {}
    let feasible = true
    for (const v of template.variables) {
      if (derived.has(v.name)) continue
      const range = ctx.ranges[v.name]!
      const value = v.kind === 'minor' && v.name.startsWith('denom')
        ? ctx.currency ? sampleDenomination(range, ctx.currency, rng) : null
        : sampleFromRange(range, rng)
      if (value === null) {
        feasible = false
        break
      }
      vars[v.name] = value
    }
    if (!feasible) return null // empty intersected range — retrying cannot help

    // Resolve the assignment chain (repeat until stable for chained derivations).
    const pending = [...assignments]
    let progressed = true
    while (pending.length > 0 && progressed) {
      progressed = false
      for (let i = pending.length - 1; i >= 0; i--) {
        const a = pending[i]!
        const scope: Record<string, number> = { ...ctx.contextVars, ...vars }
        if (identifiers(a.rhs).every((id) => scope[id] !== undefined)) {
          vars[a.target] = evalNumber(a.rhs, scope)
          pending.splice(i, 1)
          progressed = true
        }
      }
    }
    if (pending.length > 0) return null // underdetermined template — a defect

    if (checkBinding(template, vars, ctx).ok) return vars
  }
  return null
}
