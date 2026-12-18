/**
 * Authoring-side template extensions and generator registries.
 *
 * The frozen contract `TaskTemplate` (src/core/types.ts) has no field for the
 * solution model, template family, base difficulty band or species pool — all
 * of which generation requires. Rather than widen the contract, the template
 * registry authors `AuthoredTemplate` (a strict superset — every
 * AuthoredTemplate is a valid TaskTemplate) and the generator consumes the
 * extension locally. The fields here are candidates to graduate into
 * `TaskTemplate`.
 *
 * Headless: types + pure helpers only.
 */

import type {
  AnimalDef,
  CurrencyDef,
  StringKey,
  TaskTemplate,
  WholesalerItemDef,
} from '@core/types'

export interface AuthoredTemplate extends TaskTemplate {
  /**
   * Solution model per unknown slot: an expression over the template's
   * variables whose value is the canonical answer for that unknown
   * (e.g. { amountEach: 'total / animalCount' }). The generator substitutes
   * bound values to build `canonicalExpression`; the independent solver
   * re-evaluates it (generator-vs-solver agreement).
   */
  solution: Record<string, string>
  /** A bespoke physical interaction can share an existing scoring route. */
  mechanicId?: string
  /** Template family for exposure/share caps (brief D11); kebab-case. */
  familyId: string
  /** Base declared difficulty band 0..4 (instance band adds feature terms). */
  baseDifficultyBand: number
  /** Species this template may bind to; omitted for non-animal scenarios. */
  speciesPool?: readonly string[]
  /**
   * The only places this template is used (progression slice 2). A place
   * with templates of its own uses only those: the brooder poses its own
   * jobs about its own chicks, and nothing about the chicks is posed
   * anywhere else, the whole-farm fallback included.
   */
  onlyAt?: readonly string[]
  /** Item kind shown/manipulated when it is not the species' feed item. */
  itemKind?: string
  /**
   * The vessel the prompt's fiction names (bowl, trough, barrow, basket…) —
   * views draw the container the words say (decision N-10; G-15 container
   * art). Omitted where no vessel is named; views fall back to what the
   * item kind implies.
   */
  containerKind?: string
  /**
   * Species id per curatedFallbacks index (curatedFallbacks is a frozen
   * Record<string, number> and cannot carry the species itself).
   */
  fallbackSpecies?: readonly (string | null)[]
  /**
   * Prompt slots that are money amounts in minor units — formatted with the
   * active currency for display (decisions.md A-11).
   */
  moneySlots?: readonly string[]
  /**
   * N-82: the money slots that name a coin, shown by its face as a child
   * names the coin in their hand ("50p coins", "one £1 coin"). Every other
   * money slot is an amount and keeps the decimal form ("You paid £2.00").
   */
  faceSlots?: readonly string[]
  /**
   * True for intentionally-concrete counting templates where the counted
   * objects ARE on screen — exempt from the answer-leakage check (brief
   * decision 14: tagged concrete, treated as supported by downstream models).
   */
  countVisible?: boolean
  /**
   * Optional mapping of fact-operand roles onto template variables. When the
   * requested atom id encodes a specific fact (`add.fact.5plus8`,
   * `sub.fact.13minus5`, …) the generator pins the mapped variables to that
   * fact's operands, so the child is asked the fact the scheduler asked for —
   * not an arbitrary member of the family. When the operands do not fit the
   * template's ranges (or the atom is a concept/strategy atom), sampling
   * stays free — the template still serves the domain.
   */
  operandBinding?: Readonly<Partial<Record<'a' | 'b' | 'result', string>>>
  /**
   * The fact may be pinned either way round (a ↔ b). Only for templates whose
   * operands are interchangeable in the story, such as packs (N-70): 4 × 6 is
   * six packs of four when only the four-pack exists. Opt-in, so no other
   * template's pinning changes.
   */
  operandsCommute?: boolean
}

/** Operands parsed from a fact-atom id (decisions.md A-8 id conventions). */
export interface FactOperands {
  a: number
  b: number
  result: number
}

/**
 * Parse the operands encoded in a fact atom id. Returns null for concept,
 * strategy and synthetic ids — callers must treat null as "sample freely".
 */
export function parseFactOperands(atomId: string): FactOperands | null {
  let m = /^add\.fact\.(\d+)plus(\d+)$/.exec(atomId)
  if (m) {
    const a = Number(m[1])
    const b = Number(m[2])
    return { a, b, result: a + b }
  }
  m = /^sub\.fact\.(\d+)minus(\d+)$/.exec(atomId)
  if (m) {
    const a = Number(m[1])
    const b = Number(m[2])
    if (b > a) return null
    return { a, b, result: a - b }
  }
  m = /^bonds\.to(\d+)\.(\d+)plus(\d+)$/.exec(atomId)
  if (m) {
    return { a: Number(m[2]), b: Number(m[3]), result: Number(m[1]) }
  }
  m = /^mult\.fact\.(\d+)x(\d+)$/.exec(atomId)
  if (m) {
    const a = Number(m[1])
    const b = Number(m[2])
    return { a, b, result: a * b }
  }
  m = /^div\.fact\.(\d+)by(\d+)$/.exec(atomId)
  if (m) {
    const a = Number(m[1])
    const b = Number(m[2])
    if (b === 0 || a % b !== 0) return null
    return { a, b, result: a / b }
  }
  return null
}

/** Runtime defect-log entry (brief decision 4) — returned to the caller;
 *  the persistence subsystem stores them in the `meta` defect ring. */
export interface DefectEntry {
  seq: number
  templateId: string
  templateVersion: string
  seed: number | null
  kind: 'validation-reject' | 'sampling-failed' | 'no-template-for-atom' | 'fallback-used'
  failedChecks: readonly string[]
}

/**
 * Everything the generator reads from content — injected, never imported,
 * so the core stays testable with fixture data (docs/architecture.md import
 * rules). The app shell wires the real registries from src/content.
 */
export interface GeneratorRegistries {
  templates: readonly AuthoredTemplate[]
  animals: readonly AnimalDef[]
  currencies: Record<string, CurrencyDef>
  wholesaler?: readonly WholesalerItemDef[]
  /**
   * Resolves a string-catalogue key to display text for prompt slots (species
   * and item names). Injected because the headless core must not import the
   * DOM-adjacent catalogue; the app wires `t` from @content/strings.
   */
  resolveString?: (key: StringKey) => string
}

/**
 * Atom-selector matching (decisions.md A-8 id conventions): a selector is a
 * dotted prefix pattern ending in `*` ("mult.fact.*"), or an exact atom id.
 */
export function matchesAtomSelector(selector: string, atomId: string): boolean {
  if (selector.endsWith('*')) {
    return atomId.startsWith(selector.slice(0, -1))
  }
  return selector === atomId
}

export function templateServesAtom(template: TaskTemplate, atomId: string): boolean {
  return template.atomSelectors.some((s) => matchesAtomSelector(s, atomId))
}

/** Last-segment humanisation fallback when no string resolver is injected. */
export function fallbackResolveString(key: StringKey): string {
  const parts = key.split('.')
  return (parts[parts.length - 1] ?? key).replace(/-/g, ' ')
}

/** How a money slot is shown (N-82): a coin by its face, an amount in full. */
export function moneySlotText(template: AuthoredTemplate, slot: string, valueMinor: number, currency: CurrencyDef): string {
  return template.faceSlots?.includes(slot) && currency.faceLabel
    ? currency.faceLabel(valueMinor)
    : currency.format(valueMinor)
}
