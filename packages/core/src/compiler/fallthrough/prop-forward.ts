import { isJsonSerializableValue } from '../../codegen/helpers/local-imports.js'
import { extractFreeIdentifiers } from '../../utils/ast.js'

export interface ForwardParentPropParams {
  expr: string
  propNames: ReadonlySet<string>
  propDerivedConsts: ReadonlyMap<string, string>
  localStaticVars: ReadonlySet<string>
  scope: Record<string, unknown>
  /** When set, expressions touching these names will not forward non-primitive static data objects. */
  localeNames?: ReadonlySet<string>
}

/**
 * Determine whether a non-root component passing a static `:prop="expr"` to a child
 * should forward the runtime expression (e.g. `rootPrefix` or a prop-derived const
 * `searchItems`) instead of baking `JSON.stringify(val)` into the component JS.
 *
 * Keeping prop-dependent expressions symbolic allows shared layouts and reusable
 * components to emit a single deduplicated JS module across all directory depths
 * (`./`, `../`, `../../`) while safely falling back to serialized values whenever
 * a Node-only helper function or non-serializable value is involved.
 */
export function canForwardParentPropExpr(params: ForwardParentPropParams): boolean {
  const { expr, propNames, propDerivedConsts, localStaticVars, scope, localeNames } = params
  if (propNames.size === 0 && propDerivedConsts.size === 0 && !localeNames?.size) return false

  const rootIds = extractFreeIdentifiers(expr)
  let touchesProp = false
  let touchesLocale = false
  for (const id of rootIds) {
    if (localStaticVars.has(id)) return false
    if (propNames.has(id) || propDerivedConsts.has(id)) {
      touchesProp = true
    } else if (localeNames?.has(id)) {
      touchesLocale = true
    }
  }
  if (!touchesProp && !touchesLocale) return false

  const allIds = new Set<string>(rootIds)
  const expanded = new Set<string>()
  let changed = true
  while (changed) {
    changed = false
    for (const id of [...allIds]) {
      if (expanded.has(id)) continue
      const derivedExpr = propDerivedConsts.get(id)
      if (derivedExpr === undefined) continue
      expanded.add(id)
      for (const dep of extractFreeIdentifiers(derivedExpr)) {
        if (!allIds.has(dep)) {
          allIds.add(dep)
          changed = true
        }
      }
    }
  }

  for (const id of allIds) {
    if (localStaticVars.has(id)) return false
    if (propNames.has(id) || propDerivedConsts.has(id) || localeNames?.has(id)) continue
    if (id in scope) {
      const val = scope[id]
      if (typeof val === 'function' || !isJsonSerializableValue(val)) {
        return false
      }
      if (touchesLocale && typeof val === 'object' && val !== null) {
        return false
      }
    }
  }

  return true
}
