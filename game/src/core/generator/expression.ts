/**
 * Tiny deterministic expression language for the task generator.
 *
 * Used for three jobs, one grammar:
 *   - declarative template constraints ("total == animalCount * amountEach")
 *   - solution models per unknown slot ("total / animalCount")
 *   - the independent reference solver (re-evaluating canonical expressions)
 *
 * No eval, no Function constructor, no Date, no Math.random — a hand-rolled
 * recursive-descent parser over numbers, identifiers (including `$context`
 * variables bound by the constraint engine), + - * / %, comparisons,
 * && || and parentheses. Headless and side-effect free.
 */

export type ExprNode =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'neg'; e: ExprNode }
  | { t: 'bin'; op: BinOp; l: ExprNode; r: ExprNode }

export type BinOp =
  | '+'
  | '-'
  | '*'
  | '/'
  | '%'
  | '=='
  | '!='
  | '<='
  | '>='
  | '<'
  | '>'
  | '&&'
  | '||'

interface Token {
  kind: 'num' | 'ident' | 'op' | 'lparen' | 'rparen'
  text: string
}

const OPS = ['&&', '||', '==', '!=', '<=', '>=', '<', '>', '+', '-', '*', '/', '%'] as const

function tokenize(src: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < src.length) {
    const ch = src[i]!
    if (ch === ' ' || ch === '\t' || ch === '\n') {
      i++
      continue
    }
    if (ch === '(') {
      tokens.push({ kind: 'lparen', text: '(' })
      i++
      continue
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen', text: ')' })
      i++
      continue
    }
    const two = src.slice(i, i + 2)
    const op = OPS.find((o) => (o.length === 2 ? o === two : o === ch))
    if (op) {
      tokens.push({ kind: 'op', text: op })
      i += op.length
      continue
    }
    if (/[0-9]/.test(ch)) {
      let j = i
      while (j < src.length && /[0-9.]/.test(src[j]!)) j++
      tokens.push({ kind: 'num', text: src.slice(i, j) })
      i = j
      continue
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i
      while (j < src.length && /[A-Za-z0-9_$]/.test(src[j]!)) j++
      tokens.push({ kind: 'ident', text: src.slice(i, j) })
      i = j
      continue
    }
    throw new Error(`expression: unexpected character "${ch}" in "${src}"`)
  }
  return tokens
}

class Parser {
  private pos = 0
  constructor(private readonly tokens: Token[], private readonly src: string) {}

  parse(): ExprNode {
    const node = this.parseOr()
    if (this.pos < this.tokens.length) {
      throw new Error(`expression: trailing input in "${this.src}"`)
    }
    return node
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos]
  }

  private takeOp(...ops: string[]): string | null {
    const t = this.peek()
    if (t && t.kind === 'op' && ops.includes(t.text)) {
      this.pos++
      return t.text
    }
    return null
  }

  private parseOr(): ExprNode {
    let l = this.parseAnd()
    for (;;) {
      const op = this.takeOp('||')
      if (!op) return l
      l = { t: 'bin', op: '||', l, r: this.parseAnd() }
    }
  }

  private parseAnd(): ExprNode {
    let l = this.parseCmp()
    for (;;) {
      const op = this.takeOp('&&')
      if (!op) return l
      l = { t: 'bin', op: '&&', l, r: this.parseCmp() }
    }
  }

  private parseCmp(): ExprNode {
    const l = this.parseAdd()
    const op = this.takeOp('==', '!=', '<=', '>=', '<', '>')
    if (!op) return l
    return { t: 'bin', op: op as BinOp, l, r: this.parseAdd() }
  }

  private parseAdd(): ExprNode {
    let l = this.parseMul()
    for (;;) {
      const op = this.takeOp('+', '-')
      if (!op) return l
      l = { t: 'bin', op: op as BinOp, l, r: this.parseMul() }
    }
  }

  private parseMul(): ExprNode {
    let l = this.parseUnary()
    for (;;) {
      const op = this.takeOp('*', '/', '%')
      if (!op) return l
      l = { t: 'bin', op: op as BinOp, l, r: this.parseUnary() }
    }
  }

  private parseUnary(): ExprNode {
    if (this.takeOp('-')) return { t: 'neg', e: this.parseUnary() }
    return this.parsePrimary()
  }

  private parsePrimary(): ExprNode {
    const t = this.peek()
    if (!t) throw new Error(`expression: unexpected end of "${this.src}"`)
    if (t.kind === 'num') {
      this.pos++
      return { t: 'num', v: Number(t.text) }
    }
    if (t.kind === 'ident') {
      this.pos++
      return { t: 'var', name: t.text }
    }
    if (t.kind === 'lparen') {
      this.pos++
      const inner = this.parseOr()
      const close = this.peek()
      if (!close || close.kind !== 'rparen') {
        throw new Error(`expression: missing ")" in "${this.src}"`)
      }
      this.pos++
      return inner
    }
    throw new Error(`expression: unexpected token "${t.text}" in "${this.src}"`)
  }
}

const parseCache = new Map<string, ExprNode>()

export function parseExpression(src: string): ExprNode {
  const cached = parseCache.get(src)
  if (cached) return cached
  const node = new Parser(tokenize(src), src).parse()
  parseCache.set(src, node)
  return node
}

export type ExprValue = number | boolean

export function evaluateNode(node: ExprNode, vars: Record<string, number>): ExprValue {
  switch (node.t) {
    case 'num':
      return node.v
    case 'var': {
      const v = vars[node.name]
      if (v === undefined) throw new Error(`expression: unbound variable "${node.name}"`)
      return v
    }
    case 'neg': {
      const inner = evaluateNode(node.e, vars)
      if (typeof inner !== 'number') throw new Error('expression: negating a boolean')
      return -inner
    }
    case 'bin': {
      if (node.op === '&&' || node.op === '||') {
        const l = evaluateNode(node.l, vars)
        if (typeof l !== 'boolean') throw new Error('expression: && / || needs booleans')
        if (node.op === '&&' && !l) return false
        if (node.op === '||' && l) return true
        const r = evaluateNode(node.r, vars)
        if (typeof r !== 'boolean') throw new Error('expression: && / || needs booleans')
        return r
      }
      const l = evaluateNode(node.l, vars)
      const r = evaluateNode(node.r, vars)
      if (typeof l !== 'number' || typeof r !== 'number') {
        throw new Error(`expression: operator ${node.op} needs numbers`)
      }
      switch (node.op) {
        case '+':
          return l + r
        case '-':
          return l - r
        case '*':
          return l * r
        case '/':
          return l / r
        case '%':
          return l % r
        case '==':
          return l === r
        case '!=':
          return l !== r
        case '<=':
          return l <= r
        case '>=':
          return l >= r
        case '<':
          return l < r
        case '>':
          return l > r
      }
    }
  }
}

export function evalNumber(src: string, vars: Record<string, number> = {}): number {
  const v = evaluateNode(parseExpression(src), vars)
  if (typeof v !== 'number') throw new Error(`expression: "${src}" is not numeric`)
  return v
}

export function evalBool(src: string, vars: Record<string, number> = {}): boolean {
  const v = evaluateNode(parseExpression(src), vars)
  if (typeof v !== 'boolean') throw new Error(`expression: "${src}" is not a condition`)
  return v
}

/** Every identifier referenced by an expression (template vars and `$context` vars). */
export function identifiers(src: string): string[] {
  const out: string[] = []
  const walk = (n: ExprNode): void => {
    if (n.t === 'var') out.push(n.name)
    else if (n.t === 'neg') walk(n.e)
    else if (n.t === 'bin') {
      walk(n.l)
      walk(n.r)
    }
  }
  walk(parseExpression(src))
  return out
}

/**
 * Substitute bound variable values into an expression source, producing a
 * numerals-only canonical expression string (e.g. "total / animalCount" with
 * {total: 12, animalCount: 3} → "12 / 3"). Token-aware — never a partial
 * string replace.
 */
export function substitute(src: string, vars: Record<string, number>): string {
  const parts: string[] = []
  for (const tok of tokenize(src)) {
    if (tok.kind === 'ident') {
      const v = vars[tok.text]
      if (v === undefined) throw new Error(`expression: no value for "${tok.text}" in "${src}"`)
      parts.push(String(v))
    } else {
      parts.push(tok.text)
    }
  }
  return parts.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')')
}
