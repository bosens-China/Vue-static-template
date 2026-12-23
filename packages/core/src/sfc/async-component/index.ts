import type { CallExpression, Expression, Node, ObjectExpression, Statement } from 'oxc-parser'
import { getStringLiteralValue, unwrapTsExpr } from '../../utils/ast.js'
import type { ScriptRaiseFn } from '../macro-decl/early-checks.js'

export interface CompiledHydrateVisibleOptions {
  rootMargin?: string
  threshold?: number | number[]
}

export type CompiledHydrateStrategy =
  | { kind: 'visible'; options?: CompiledHydrateVisibleOptions }
  | { kind: 'idle'; maxTimeout?: number }
  | { kind: 'mediaQuery'; query: string }

export interface ParsedAsyncComponentDecl {
  localName: string
  specifier: string
  hydrateStrategy: CompiledHydrateStrategy
  callNode: CallExpression
  hydrateCallNode: CallExpression
}

export interface AsyncCallTracker {
  asyncCalls: Set<Node>
  hydrateCalls: Set<Node>
}

export const HYDRATE_STRATEGY_NAMES: ReadonlySet<string> = new Set([
  'hydrateOnVisible',
  'hydrateOnIdle',
  'hydrateOnMediaQuery',
])

const SPA_ONLY_ASYNC_OPTIONS = new Set([
  'loadingComponent',
  'errorComponent',
  'delay',
  'timeout',
  'suspensible',
  'onError',
])

function fail(raise: ScriptRaiseFn | undefined, message: string, node: Node): null {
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

function extractLoaderSpecifier(node: Node | null | undefined): string | null {
  const fn = unwrapTsExpr(node as Expression | null | undefined)
  if (!fn || (fn.type !== 'ArrowFunctionExpression' && fn.type !== 'FunctionExpression')) {
    return null
  }
  if (fn.params.length > 0 || fn.async || fn.generator || !fn.body) return null

  let returnedExpr: Node | null = null
  if (fn.body.type === 'BlockStatement') {
    if (fn.body.body.length !== 1) return null
    const only = fn.body.body[0]!
    if (only.type !== 'ReturnStatement' || !only.argument) return null
    returnedExpr = only.argument
  } else {
    returnedExpr = fn.body
  }

  const imp = unwrapTsExpr(returnedExpr as Expression)
  if (!imp || imp.type !== 'ImportExpression') return null
  const spec = getStringLiteralValue(imp.source)
  return spec && spec.trim().length > 0 ? spec : null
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

function parseHydrateStrategyCall(
  node: Node | null | undefined,
  raise?: ScriptRaiseFn,
): { strategy: CompiledHydrateStrategy; callNode: CallExpression } | null {
  const call = unwrapTsExpr(node as Expression | null | undefined)
  if (!call || call.type !== 'CallExpression' || call.callee.type !== 'Identifier') {
    if (node) {
      fail(
        raise,
        '`defineAsyncComponent()` requires `hydrate` to be one of `hydrateOnVisible()`, `hydrateOnIdle()`, or `hydrateOnMediaQuery(...)`.',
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
    `Unsupported \`hydrate\` strategy \`${name}()\`. Use \`hydrateOnVisible()\`, \`hydrateOnIdle()\`, or \`hydrateOnMediaQuery()\`.`,
    call,
  )
}

function parseAsyncOptionsObject(
  optsObj: ObjectExpression,
  call: CallExpression,
  raise?: ScriptRaiseFn,
  tracker?: AsyncCallTracker,
): {
  specifier: string
  strategy: CompiledHydrateStrategy
  hydrateCallNode: CallExpression
} | null {
  let loaderNode: Node | null = null
  let hydrateNode: Node | null = null
  let hasError = false

  for (const prop of optsObj.properties) {
    if (prop.type !== 'Property' || prop.computed || prop.kind !== 'init') {
      fail(
        raise,
        '`defineAsyncComponent()` options must be a static object literal with `loader` and `hydrate` properties.',
        prop,
      )
      hasError = true
      continue
    }
    const key = prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
    if (key && SPA_ONLY_ASYNC_OPTIONS.has(key)) {
      fail(
        raise,
        `Option \`${key}\` in \`defineAsyncComponent()\` is an SPA-only option and is not supported in static HTML compilation. Remove \`${key}\` and rely on compile-time static HTML with \`hydrate\`.`,
        prop,
      )
      hasError = true
    } else if (key === 'loader') {
      loaderNode = prop.value
    } else if (key === 'hydrate') {
      hydrateNode = prop.value
      const unwrapped = unwrapTsExpr(prop.value as Expression)
      if (unwrapped?.type === 'CallExpression') tracker?.hydrateCalls.add(unwrapped)
    } else {
      fail(
        raise,
        `Unsupported option \`${key ?? 'unknown'}\` in \`defineAsyncComponent()\`. Only \`loader\` and \`hydrate\` are supported.`,
        prop,
      )
      hasError = true
    }
  }

  let specifier: string | null = null
  if (!loaderNode) {
    fail(
      raise,
      "`defineAsyncComponent()` requires a `loader` property, e.g. `loader: () => import('./Comments.vue')`.",
      call,
    )
    hasError = true
  } else {
    specifier = extractLoaderSpecifier(loaderNode)
    if (!specifier) {
      fail(
        raise,
        "`defineAsyncComponent()` `loader` must be a zero-arg function returning a static string-literal `import('./Component.vue')` (dynamic loader paths are not supported).",
        loaderNode,
      )
      hasError = true
    }
  }

  let hydrateParsed: { strategy: CompiledHydrateStrategy; callNode: CallExpression } | null = null
  if (!hydrateNode) {
    fail(
      raise,
      '`defineAsyncComponent()` requires a `hydrate` strategy (`hydrateOnVisible()`, `hydrateOnIdle()`, or `hydrateOnMediaQuery(...)`). For immediate hydration, use a normal static `import`.',
      call,
    )
    hasError = true
  } else {
    hydrateParsed = parseHydrateStrategyCall(hydrateNode, raise)
    if (!hydrateParsed) hasError = true
  }

  if (hasError || !specifier || !hydrateParsed) return null
  return { specifier, strategy: hydrateParsed.strategy, hydrateCallNode: hydrateParsed.callNode }
}

/** Parse and optionally validate a top-level `const Comp = defineAsyncComponent({ loader, hydrate })` statement. */
export function parseAsyncComponentStatement(
  stmt: Statement,
  raise?: ScriptRaiseFn,
  tracker?: AsyncCallTracker,
): ParsedAsyncComponentDecl | null {
  if (stmt.type !== 'VariableDeclaration' || stmt.declarations.length !== 1) return null
  const decl = stmt.declarations[0]!
  const call = unwrapTsExpr(decl.init)
  if (
    !call ||
    call.type !== 'CallExpression' ||
    call.callee.type !== 'Identifier' ||
    call.callee.name !== 'defineAsyncComponent'
  ) {
    return null
  }
  tracker?.asyncCalls.add(call)
  if (stmt.kind !== 'const' || decl.id.type !== 'Identifier') {
    return fail(
      raise,
      '`defineAsyncComponent()` must be assigned to a top-level `const` identifier (e.g. `const Comments = defineAsyncComponent({ ... })`).',
      decl,
    )
  }
  if (call.arguments.length !== 1) {
    return fail(
      raise,
      "`defineAsyncComponent()` requires a single options object `{ loader: () => import('./Comp.vue'), hydrate: hydrateOnVisible() }`.",
      call,
    )
  }
  const arg = unwrapTsExpr(call.arguments[0] as Expression)
  if (!arg || arg.type !== 'ObjectExpression') {
    return fail(
      raise,
      "`defineAsyncComponent()` requires an options object `{ loader: () => import('./Comp.vue'), hydrate: hydrateOnVisible() }` (shorthand loader functions without `hydrate` are not supported).",
      call.arguments[0]!,
    )
  }
  const parsed = parseAsyncOptionsObject(arg, call, raise, tracker)
  if (!parsed) return null
  return {
    localName: decl.id.name,
    specifier: parsed.specifier,
    hydrateStrategy: parsed.strategy,
    callNode: call,
    hydrateCallNode: parsed.hydrateCallNode,
  }
}

export function tryRecordAsyncComponentDecl(
  stmt: Statement,
  componentImports: Map<
    string,
    { localName: string; specifier: string; hydrateStrategy?: CompiledHydrateStrategy }
  >,
): boolean {
  const asyncComp = parseAsyncComponentStatement(stmt)
  if (!asyncComp) return false
  componentImports.set(asyncComp.localName, {
    localName: asyncComp.localName,
    specifier: asyncComp.specifier,
    hydrateStrategy: asyncComp.hydrateStrategy,
  })
  return true
}
