import type { ValidatedTaskInstance } from '@core/types'
import type { CommitClassification } from './model-types'

/** Fixed marks belong to Pip. Children adjust the other marks on the chart.
 * A coin or strip is one reversible move, regardless of its face value. */
export interface StampRow {
  columns: number
  fixed: number
  added: number
}

interface SavedSteps {
  v: 1
  game: 'derivation'
  instanceId: string
  moves: number[]
  undoCount: number
  assisted: boolean
}

const sum = (moves: readonly number[]) => moves.reduce((a, b) => a + b, 0)

export class DerivationModel {
  readonly kind: string
  readonly actions: readonly number[]
  private readonly moves: number[] = []
  private readonly v: Record<string, number>
  private undos = 0
  private assisted = false

  constructor(private readonly task: ValidatedTaskInstance, denominations: readonly number[], saved?: unknown) {
    this.kind = task.templateId.replace(/^derive-/, '')
    this.v = task.variables
    this.actions = this.kind === 'count-up' ? [1, 5, 10].filter(d => denominations.includes(d))
      : this.kind === 'near-double' ? [-1, 1] : [1]
    const prior = saved as Partial<SavedSteps> | undefined
    if (prior?.v === 1 && prior.game === 'derivation' && prior.instanceId === task.instanceId
      && Array.isArray(prior.moves) && prior.moves.length <= 100) {
      for (const move of prior.moves) {
        if (!this.move(move)) { this.moves.length = 0; break }
      }
      if (Number.isSafeInteger(prior.undoCount) && (prior.undoCount ?? 0) > 0) this.undos = prior.undoCount!
      this.assisted = prior.assisted === true
    }
  }

  get progress(): number { return sum(this.moves) }
  get usedStrategy(): boolean { return !this.assisted && this.moves.length > 0 }

  /** Never restrict moves to the correct answer. Physical limits come from
   * the ten columns, the full chart or the face value of a payment. */
  canMove(delta: number): boolean {
    if (!this.actions.includes(delta)) return false
    const n = this.progress + delta
    const { a = 0, denomPaid = 0, strips = 0 } = this.v
    switch (this.kind) {
      case 'count-on': case 'bridge-ten': return n <= 10 - a
      case 'near-double': return this.moves.length === 0
      case 'skip-count': return n <= 9
      case 'distribute': return n <= 5
      case 'tens': return n <= 10 - strips
      case 'count-up': return n <= denomPaid
      case 'double': return n <= 10
      default: return false
    }
  }

  move(delta: number): boolean {
    if (!this.canMove(delta)) return false
    this.moves.push(delta)
    return true
  }

  undo(): boolean {
    if (!this.moves.length) return false
    this.moves.pop()
    this.undos++
    return true
  }

  get amount(): number {
    const n = this.progress
    const { a = 0, b = 0, perGroup = 0 } = this.v
    switch (this.kind) {
      case 'count-on': case 'double': return a + n
      case 'near-double': return a + a + n
      case 'bridge-ten': return b - n
      case 'skip-count': return (1 + n) * perGroup
      case 'distribute': return (5 + n) * perGroup
      case 'tens': return n * 10
      default: return n
    }
  }

  rows(): StampRow[] {
    const n = this.progress
    const { a = 0, b = 0, strips = 0, perGroup = 0 } = this.v
    const row = (fixed: number, added = 0, columns = 10): StampRow => ({ fixed, added, columns })
    switch (this.kind) {
      case 'count-on': return [row(a, n)]
      case 'double': return [row(a), row(0, n)]
      case 'near-double': return [row(a), row(Math.min(a, a + n), Math.max(0, n))]
      case 'bridge-ten': return [row(a, n), row(0, b - n)]
      case 'count-up': return []
      default: {
        const start = this.kind === 'distribute' ? 5 : this.kind === 'tens' ? strips : 1
        const width = this.kind === 'tens' ? 10 : perGroup
        return Array.from({ length: 10 }, (_, i) => row(i < start ? width : 0, i >= start && i < start + n ? width : 0, width))
      }
    }
  }

  classifyCommit(): CommitClassification {
    const correct = this.amount === this.task.canonicalAnswer
    return {
      commitable: true, correct, producedValue: this.amount,
      errorCodes: correct ? [] : ['TOTAL_MISMATCH'],
      snapshot: { strategy: this.kind, moves: [...this.moves], assisted: this.assisted, amount: this.amount },
    }
  }

  /** Worked examples and the typed-answer play-out use the actual legal
   * actions. For change, finish the next ten before counting in tens. */
  step(): boolean {
    if (this.amount === this.task.canonicalAnswer) return false
    this.assisted = true
    if (this.kind === 'near-double') {
      if (this.moves.length) { this.moves.pop(); return true }
      return this.move(this.v.b! - this.v.a!)
    }
    const remaining = this.kind === 'bridge-ten' ? this.amount - this.task.canonicalAnswer : this.task.canonicalAnswer - this.amount
    if (remaining < 0) return this.moves.pop() !== undefined
    if (this.kind === 'count-up') {
      const toTen = (this.v.price! + this.progress) % 10
      return this.move(toTen === 0 ? 10 : toTen <= 5 && this.actions.includes(5) ? 5 : 1)
    }
    return this.move(1)
  }

  demonstrate(): void {
    this.moves.length = 0
    this.assisted = true
    while (this.step()) {
      if (this.amount === this.task.canonicalAnswer) { this.moves.pop(); break }
    }
  }

  serialize(): SavedSteps {
    return {
      v: 1, game: 'derivation', instanceId: this.task.instanceId,
      moves: [...this.moves], undoCount: this.undos, assisted: this.assisted,
    }
  }
}
