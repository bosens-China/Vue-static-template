import { isBindingIdentifierPosition } from '../../codegen/helpers/pruning/ast.js'
import {
  analyzeAstScope,
  collectBindingNames,
  getStringLiteralValue,
  isNonReferenceKeyPosition,
  normalizeEventHandlerExpr,
  parseJsExpression,
  unwrapTsExpr,
  walkScopedRuntimeAst,
} from '../../utils/ast.js'
import { toCamelCase, toEmitCallbackName } from '../../utils/html.js'
import type { ParsedSfc } from '../parse.js'
import { resolveMacroTypes } from '../type-resolve/index.js'
import { extractDefineModelDefs } from './define-model.js'
import { formatUndeclaredEmitMessage } from './early-checks.js'

/**
 * Callback names (`onClose`) a component receives from its parent: one per
 * `defineEmits` event plus callback-shaped props that remain bound under their
 * canonical `onX` identifier. `emit('x')` / `$emit('x')` compiles to `onX?.()`,
 * so an event outside this set (or a prop renamed via `const { onA: cb } = defineProps<...>()`)
 * would reference an undeclared binding at runtime.
 *
 * `null` means the declarations could not be resolved without a
 * `StaticDataResolver` (e.g. imported emit types); callers must then skip
 * the check and leave it to `vue-tsc`.
 */
const declaredCallbackCache = new WeakMap<ParsedSfc, ReadonlySet<string> | null>()

function collectRenamedDestructuredPropKeys(sfc: ParsedSfc): Set<string> {
  const renamed = new Set<string>()
  if (!sfc.scriptAst) return renamed
  for (const stmt of sfc.scriptAst.body) {
    if (stmt.type !== 'VariableDeclaration' || stmt.declarations.length !== 1) continue
    const decl = stmt.declarations[0]!
    const init = unwrapTsExpr(decl.init)
    if (
      init?.type !== 'CallExpression' ||
      init.callee.type !== 'Identifier' ||
      init.callee.name !== 'defineProps' ||
      decl.id.type !== 'ObjectPattern'
    ) {
      continue
    }
    for (const prop of decl.id.properties) {
      if (prop.type === 'RestElement' || prop.computed) continue
      const keyName =
        prop.key.type === 'Identifier'
          ? prop.key.name
          : prop.key.type === 'Literal' &&
              (typeof prop.key.value === 'string' || typeof prop.key.value === 'number')
            ? String(prop.key.value)
            : null
      if (!keyName) continue
      const camelKey = toCamelCase(keyName)
      const target = prop.value.type === 'AssignmentPattern' ? prop.value.left : prop.value
      if (target.type !== 'Identifier' || target.name !== camelKey) {
        renamed.add(camelKey)
      }
    }
  }
  return renamed
}

function resolveDeclaredEmitCallbacks(sfc: ParsedSfc): ReadonlySet<string> | null {
  const cached = declaredCallbackCache.get(sfc)
  if (cached !== undefined) return cached
  let declared: Set<string> | null = null
  try {
    const types = resolveMacroTypes(sfc, null)
    const renamedProps = collectRenamedDestructuredPropKeys(sfc)
    declared = new Set<string>()
    for (const evt of types.emitEvents) declared.add(toEmitCallbackName(evt))
    if (sfc.scriptAst && sfc.scriptContent !== null) {
      for (const m of extractDefineModelDefs(sfc.scriptAst, sfc.scriptContent)) {
        declared.add(toEmitCallbackName(m.emitEvent))
      }
    }
    for (const prop of types.propNames) {
      const camel = toCamelCase(prop)
      if (!renamedProps.has(camel)) declared.add(camel)
    }
  } catch {
    declared = null
  }
  declaredCallbackCache.set(sfc, declared)
  return declared
}

/** Whether `emit(eventName)` maps to a callback the component actually declares. */
export function isEmitEventDeclared(sfc: ParsedSfc, eventName: string): boolean {
  const declared = resolveDeclaredEmitCallbacks(sfc)
  return declared === null || declared.has(toEmitCallbackName(eventName))
}

/** Extract bound local variable names from an arrow-param-like pattern (e.g. `#slot` or `v-for`). */
export function extractArrowPatternBindings(pattern: string): Set<string> {
  const names = new Set<string>()
  const trimmed = pattern.trim()
  if (!trimmed) return names
  try {
    const { expr } = parseJsExpression(`(${trimmed}) => {}`)
    if (expr.type === 'ArrowFunctionExpression') {
      for (const param of expr.params) collectBindingNames(param, names)
      if (names.size > 0) return names
    }
  } catch {
    // Fall back when the template pattern has a syntax error
  }
  if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) names.add(trimmed)
  return names
}

/** Split a `v-for` expression into its outer `sourceExpr` and inner loop variable bindings. */
export function parseTemplateForScope(raw: string): {
  sourceExpr: string
  bindings: Set<string>
} | null {
  const match = /^\s*([\s\S]+?)\s+(?:in|of)\s+([\s\S]+)$/.exec(raw)
  if (!match) return null
  const lhs = match[1]!.trim()
  const inner = lhs.startsWith('(') && lhs.endsWith(')') ? lhs.slice(1, -1) : lhs
  return { sourceExpr: match[2]!.trim(), bindings: extractArrowPatternBindings(inner) }
}

/**
 * Validate `$emit` and `defineEmits` variable references inside a template expression:
 * - Unshadowed value references (`@close="emit"`, `:fn="emit"`, `{{ emit }}`) are rejected;
 * - Calls outside `@event` handlers (`{{ $emit('a') }}`, `:x="emit('a')"`) are rejected;
 * - Direct calls inside `@event` must pass a static string literal for a declared event.
 */
export function validateTemplateEmitExpression(params: {
  rawExpr: string
  sfc: ParsedSfc
  emitVarName: string | null
  localVars: ReadonlySet<string>
  allowEmitCalls: boolean
  eventName?: string
  raise: (code: string, message: string) => void
}): void {
  const { rawExpr, sfc, emitVarName, localVars, allowEmitCalls, eventName, raise } = params
  if (!rawExpr.includes('$emit') && (!emitVarName || !rawExpr.includes(emitVarName))) return

  const normalized = allowEmitCalls ? normalizeEventHandlerExpr(rawExpr) : rawExpr.trim()
  if (!normalized) return

  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(normalized)
  } catch {
    return
  }

  const analysis = analyzeAstScope(parsed.expr)
  const evtAttr = eventName ?? 'click'

  walkScopedRuntimeAst(
    parsed.expr,
    (node, parent, key, scope) => {
      if (node.type !== 'Identifier') return undefined
      const name = node.name
      if (name !== '$emit' && (!emitVarName || name !== emitVarName)) return undefined
      if (isNonReferenceKeyPosition(parent, key) || isBindingIdentifierPosition(parent, key)) {
        return false
      }
      if (localVars.has(name) || scope.find_owner(name) !== null) return false

      if (parent?.type === 'CallExpression' && key === 'callee') {
        if (!allowEmitCalls) {
          raise(
            'INVALID_DEFINE_EMITS',
            `Cannot call \`${name}()\` inside template bindings or interpolations; invoke it from an event listener instead (e.g. \`@${evtAttr}="${name}('close')"\`).`,
          )
          return undefined
        }
        const emitted = getStringLiteralValue(parent.arguments[0])
        if (emitted === null) {
          raise(
            'INVALID_DEFINE_EMITS',
            `\`${name}()\` requires a static string-literal event name (e.g. \`@${evtAttr}="${name}('close')"\`).`,
          )
        } else if (!isEmitEventDeclared(sfc, emitted)) {
          raise('INVALID_DEFINE_EMITS', formatUndeclaredEmitMessage(name, emitted))
        }
        return undefined
      }

      raise(
        'INVALID_DEFINE_EMITS',
        `Cannot pass or reference \`${name}\` as a value in templates; call it directly in an event handler with a static event name (e.g. \`@${evtAttr}="${name}('close')"\`).`,
      )
      return false
    },
    analysis,
  )
}
