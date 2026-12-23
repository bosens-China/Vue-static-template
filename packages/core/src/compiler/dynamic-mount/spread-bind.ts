import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import { NODE_TYPES, type TemplateDirectiveNode, type TemplatePropNode } from '../../sfc/parse.js'
import { toCamelCase, toKebabCase } from '../../utils/html.js'
import { makeSimpleExpr } from '../inline/expr-rewrite.js'

function boundPropKey(prop: TemplatePropNode): string | null {
  if (prop.type === NODE_TYPES.ATTRIBUTE) return toCamelCase(prop.name)
  if (prop.name === 'model') return prop.arg ? toCamelCase(prop.arg.content) : 'modelValue'
  return prop.name === 'bind' && prop.arg?.isStatic ? toCamelCase(prop.arg.content) : null
}

/**
 * Split a runtime `v-bind="obj"` on a component into one binding per declared prop plus an
 * object spread of the remaining keys, so declared props never leak onto the root as attributes.
 * Source order decides precedence, matching Vue's `mergeProps`.
 */
export function expandSpreadBinds(
  props: readonly TemplatePropNode[],
  childAnalyzed: AnalyzedScript,
  isDynamic: (expr: string) => boolean,
): readonly TemplatePropNode[] {
  const isSpread = (p: TemplatePropNode): p is TemplateDirectiveNode =>
    p.type === NODE_TYPES.DIRECTIVE && p.name === 'bind' && !p.arg
  const isDynamicSpread = (p: TemplatePropNode): boolean =>
    isSpread(p) && isDynamic(p.exp?.content.trim() || '{}')
  const declared = new Set<string>()
  for (const { propName } of [...childAnalyzed.props, ...childAnalyzed.models.values()]) {
    declared.add(toCamelCase(propName))
  }
  if (declared.size === 0 || !props.some(isDynamicSpread)) return props

  const names = JSON.stringify([...new Set([...declared].flatMap((n) => [n, toKebabCase(n)]))])
  const out: TemplatePropNode[] = []
  for (const prop of props) {
    if (!isSpread(prop)) {
      const key = boundPropKey(prop)
      const prev = key && declared.has(key) ? out.findIndex((p) => boundPropKey(p) === key) : -1
      if (prev >= 0) out.splice(prev, 1)
      out.push(prop)
      continue
    }
    const raw = prop.exp?.content.trim() || '{}'
    const loc = prop.exp?.loc ?? prop.loc
    for (const camel of declared) {
      const key = JSON.stringify(camel)
      const prev = out.findIndex((p) => boundPropKey(p) === camel)
      const earlier = prev >= 0 ? out[prev]! : null
      // `v-model` owns its prop: replacing it would drop the write-back handler.
      if (earlier?.type === NODE_TYPES.DIRECTIVE && earlier.name === 'model') continue
      let expr = `(${raw})?.[${key}]`
      const kebab = toKebabCase(camel)
      if (kebab !== camel) expr = `(${expr} ?? (${raw})?.[${JSON.stringify(kebab)}])`
      if (earlier) {
        const value =
          earlier.type === NODE_TYPES.ATTRIBUTE
            ? JSON.stringify(earlier.value?.content ?? true)
            : earlier.exp?.content.trim() || camel
        expr = `(${expr} ?? ({ ${key}: ${value}, ...(${raw}) })[${key}])`
        out.splice(prev, 1)
      }
      out.push({ ...prop, arg: makeSimpleExpr(camel, loc, true), exp: makeSimpleExpr(expr, loc) })
    }
    const rest = `Object.fromEntries(Object.entries((${raw}) ?? {}).filter(([__k]) => !${names}.includes(__k)))`
    out.push({ ...prop, exp: makeSimpleExpr(rest, loc) })
  }
  return out
}
