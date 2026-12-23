import type { CallExpression, Expression, Node } from 'oxc-parser'
import { getStringLiteralValue, unwrapTsExpr } from '../../utils/ast.js'
import type { ScriptRaiseFn } from '../macro-decl/early-checks.js'

export interface CompiledHydrateVisibleOptions {
  rootMargin?: string
  threshold?: number | number[]
}

export type CompiledHydrateStrategy =
  | { kind: 'visible'; options?: CompiledHydrateVisibleOptions }
  | { kind: 'idle'; maxTimeout?: number }
  | { kind: 'interaction'; events: string[] }
  | { kind: 'mediaQuery'; query: string }

export const HYDRATE_STRATEGY_NAMES: ReadonlySet<string> = new Set([
  'hydrateOnVisible',
  'hydrateOnIdle',
  'hydrateOnInteraction',
  'hydrateOnMediaQuery',
])

export function fail(raise: ScriptRaiseFn | undefined, message: string, node: Node): null {
  raise?.('INVALID_ASYNC_COMPONENT', message, node)
  return null
}

function readStaticNumber(node: Node | null | undefined): number | null {
  const unwrapped = unwrapTsExpr(node as Expression | null | undefined)
  if (!unwrapped) return null
  if (unwrapped.type === 'Literal' && typeof unwrapped.value === 'number') {
    return Number.isFinite(unwrapped.value) ? unwrapped.value : null
  }
  if (
    unwrapped.type === 'UnaryExpression' &&
    (unwrapped.operator === '-' || unwrapped.operator === '+') &&
    unwrapped.argument.type === 'Literal' &&
    typeof unwrapped.argument.value === 'number'
  ) {
    const val = unwrapped.operator === '-' ? -unwrapped.argument.value : unwrapped.argument.value
    return Number.isFinite(val) ? val : null
  }
  return null
}

function isUndefinedExpr(node: Node | null | undefined): boolean {
  const unwrapped = unwrapTsExpr(node as Expression | null | undefined)
  return Boolean(unwrapped?.type === 'Identifier' && unwrapped.name === 'undefined')
}

function parseVisibleThreshold(value: Node, raise?: ScriptRaiseFn): number | number[] | null {
  const single = readStaticNumber(value)
  if (single !== null && single >= 0 && single <= 1) return single
  const arr = unwrapTsExpr(value as Expression)
  if (arr?.type === 'ArrayExpression' && arr.elements.length > 0) {
    const nums: number[] = []
    for (const el of arr.elements) {
      const n = el && el.type !== 'SpreadElement' ? readStaticNumber(el) : null
      if (n === null || n < 0 || n > 1) {
        return fail(
          raise,
          '`hydrateOnVisible({ threshold })` must be a static number (0..1) or array of numbers (0..1).',
          value,
        )
      }
      nums.push(n)
    }
    return nums
  }
  return fail(
    raise,
    '`hydrateOnVisible({ threshold })` must be a static number (0..1) or array of numbers (0..1).',
    value,
  )
}

function parseVisibleOptions(
  arg: Node | undefined,
  raise?: ScriptRaiseFn,
): CompiledHydrateVisibleOptions | undefined | null {
  if (!arg || isUndefinedExpr(arg)) return undefined
  const obj = unwrapTsExpr(arg as Expression)
  if (!obj || obj.type !== 'ObjectExpression') {
    return fail(
      raise,
      "`hydrateOnVisible()` accepts an optional static options object (e.g. `{ rootMargin: '200px', threshold: 0.1 }`).",
      arg,
    )
  }
  const opts: CompiledHydrateVisibleOptions = {}
  for (const prop of obj.properties) {
    if (prop.type !== 'Property' || prop.computed || prop.kind !== 'init') {
      return fail(
        raise,
        '`hydrateOnVisible()` options must use static literal properties (`rootMargin`, `threshold`).',
        prop,
      )
    }
    const key = prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
    if (key === 'rootMargin') {
      const val = getStringLiteralValue(prop.value)
      if (val === null) {
        return fail(
          raise,
          "`hydrateOnVisible({ rootMargin })` requires a static string literal (e.g. `'200px'`).",
          prop.value,
        )
      }
      opts.rootMargin = val
    } else if (key === 'threshold') {
      const threshold = parseVisibleThreshold(prop.value, raise)
      if (threshold === null) return null
      opts.threshold = threshold
    } else {
      return fail(
        raise,
        `Unsupported option \`${key ?? 'unknown'}\` in \`hydrateOnVisible()\`. Only static \`rootMargin\` and \`threshold\` are supported at compile time.`,
        prop,
      )
    }
  }
  return Object.keys(opts).length > 0 ? opts : undefined
}

function parseEventNames(node: Node): string[] | null {
  const list = unwrapTsExpr(node as Expression)
  const items = list?.type === 'ArrayExpression' ? list.elements : [node]
  const names = new Set<string>()
  for (const item of items) {
    const name = getStringLiteralValue(item)?.trim()
    if (!name) return null
    names.add(name)
  }
  return names.size > 0 ? [...names] : null
}

export function parseHydrateStrategyCall(
  node: Node | null | undefined,
  raise?: ScriptRaiseFn,
): { strategy: CompiledHydrateStrategy; callNode: CallExpression } | null {
  const call = unwrapTsExpr(node as Expression | null | undefined)
  if (!call || call.type !== 'CallExpression' || call.callee.type !== 'Identifier') {
    if (node) {
      fail(
        raise,
        '`defineAsyncComponent()` requires `hydrate` to be one of `hydrateOnVisible()`, `hydrateOnIdle()`, `hydrateOnInteraction(...)`, or `hydrateOnMediaQuery(...)`.',
        node,
      )
    }
    return null
  }
  const name = call.callee.name
  if (name === 'hydrateOnVisible') {
    if (call.arguments.length > 1) {
      return fail(raise, '`hydrateOnVisible()` accepts at most 1 options object argument.', call)
    }
    const opts = parseVisibleOptions(call.arguments[0], raise)
    if (opts === null) return null
    return {
      strategy: opts ? { kind: 'visible', options: opts } : { kind: 'visible' },
      callNode: call,
    }
  }
  if (name === 'hydrateOnIdle') {
    if (call.arguments.length > 1) {
      return fail(raise, '`hydrateOnIdle()` accepts at most 1 numeric `maxTimeout` argument.', call)
    }
    const arg = call.arguments[0]
    if (!arg || isUndefinedExpr(arg)) return { strategy: { kind: 'idle' }, callNode: call }
    const maxTimeout = readStaticNumber(arg)
    if (maxTimeout === null || maxTimeout < 0) {
      return fail(
        raise,
        '`hydrateOnIdle(maxTimeout)` requires a non-negative static number literal (e.g. `hydrateOnIdle(2000)`).',
        arg,
      )
    }
    return { strategy: { kind: 'idle', maxTimeout }, callNode: call }
  }
  if (name === 'hydrateOnInteraction') {
    const events = call.arguments.length === 1 ? parseEventNames(call.arguments[0]!) : null
    if (!events) {
      return fail(
        raise,
        "`hydrateOnInteraction(events)` requires a static event name or a non-empty array of them (e.g. `hydrateOnInteraction('click')` or `hydrateOnInteraction(['pointerenter', 'focusin'])`).",
        call,
      )
    }
    return { strategy: { kind: 'interaction', events }, callNode: call }
  }
  if (name === 'hydrateOnMediaQuery') {
    if (call.arguments.length !== 1) {
      return fail(
        raise,
        "`hydrateOnMediaQuery(query)` requires a single static media query string (e.g. `hydrateOnMediaQuery('(max-width: 768px)')`).",
        call,
      )
    }
    const query = getStringLiteralValue(call.arguments[0])
    if (!query || !query.trim()) {
      return fail(
        raise,
        "`hydrateOnMediaQuery(query)` requires a non-empty static string literal (e.g. `hydrateOnMediaQuery('(max-width: 768px)')`).",
        call.arguments[0]!,
      )
    }
    return { strategy: { kind: 'mediaQuery', query }, callNode: call }
  }
  return fail(
    raise,
    `Unsupported \`hydrate\` strategy \`${name}()\`. Use \`hydrateOnVisible()\`, \`hydrateOnIdle()\`, \`hydrateOnInteraction()\`, or \`hydrateOnMediaQuery()\`.`,
    call,
  )
}
