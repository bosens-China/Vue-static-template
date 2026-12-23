import type { CallExpression, Expression, Node, ObjectExpression, Statement } from 'oxc-parser'
import { getStringLiteralValue, unwrapTsExpr } from '../../utils/ast.js'
import type { ScriptRaiseFn } from '../macro-decl/early-checks.js'
import { fail, parseHydrateStrategyCall, type CompiledHydrateStrategy } from './strategy.js'

export { HYDRATE_STRATEGY_NAMES, type CompiledHydrateStrategy } from './strategy.js'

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

const SPA_ONLY_ASYNC_OPTIONS = new Set([
  'loadingComponent',
  'errorComponent',
  'delay',
  'timeout',
  'suspensible',
  'onError',
])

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
      '`defineAsyncComponent()` requires a `hydrate` strategy (`hydrateOnVisible()`, `hydrateOnIdle()`, `hydrateOnInteraction(...)`, or `hydrateOnMediaQuery(...)`). For immediate hydration, use a normal static `import`.',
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

export function isDefineAsyncComponentCall(node: Expression | null | undefined): boolean {
  const call = unwrapTsExpr(node)
  return Boolean(
    call &&
    call.type === 'CallExpression' &&
    call.callee.type === 'Identifier' &&
    call.callee.name === 'defineAsyncComponent',
  )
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
