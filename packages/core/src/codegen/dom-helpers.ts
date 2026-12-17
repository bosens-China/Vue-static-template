import { extractFreeIdentifiers, parseJsExpression } from '../utils/ast.js'
import { rewriteExpressionForRuntime } from '../utils/expr.js'

export function buildEventListenerStatement(
  elVar: string,
  eventName: string,
  handlerExpr: string,
  modifiers: string[],
  computedNames: ReadonlySet<string>,
  templateRefNames: ReadonlySet<string>,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string> = new Set(),
): string {
  const hasPrevent = modifiers.includes('prevent')
  const hasStop = modifiers.includes('stop')
  const hasOnce = modifiers.includes('once')
  const opts = hasOnce ? ', { once: true }' : ''

  let isBareIdentifier = false
  try {
    const { expr: parsed } = parseJsExpression(handlerExpr)
    isBareIdentifier = parsed.type === 'Identifier' || parsed.type === 'MemberExpression'
  } catch {
    isBareIdentifier = false
  }

  if (isBareIdentifier && !hasPrevent && !hasStop) {
    return `${elVar}.addEventListener(${JSON.stringify(eventName)}, ${handlerExpr}${opts})`
  }

  const bodyLines: string[] = []
  if (hasPrevent) bodyLines.push('event.preventDefault()')
  if (hasStop) bodyLines.push('event.stopPropagation()')

  if (isBareIdentifier) {
    bodyLines.push(`${handlerExpr}(event)`)
  } else {
    const ids = extractFreeIdentifiers(handlerExpr)
    const rewritten = rewriteExpressionForRuntime(
      handlerExpr,
      computedNames,
      templateRefNames,
      staticSubs,
      new Set([...localVars, '$event']),
    )
    const finalCall = ids.has('$event')
      ? rewritten.replace(/(?<![\w$])\$event\b/g, 'event')
      : rewritten
    bodyLines.push(finalCall)
  }

  return `${elVar}.addEventListener(${JSON.stringify(eventName)}, (event) => { ${bodyLines.join('; ')} }${opts})`
}

export const CLASS_HELPER_CODE = `function __toClass(val) {
  if (!val) return ''
  if (typeof val === 'string') return val
  if (Array.isArray(val)) return val.map(__toClass).filter(Boolean).join(' ')
  if (typeof val === 'object') {
    return Object.entries(val).filter(([, v]) => Boolean(v)).map(([k]) => k).join(' ')
  }
  return ''
}`

export const STYLE_HELPER_CODE = `function __toStyle(val) {
  if (!val) return ''
  if (typeof val === 'string') return val
  if (Array.isArray(val)) return val.map(__toStyle).filter(Boolean).join('; ')
  if (typeof val === 'object') {
    return Object.entries(val)
      .filter(([, v]) => v != null && v !== '' && v !== false)
      .map(([k, v]) => \`\${k.startsWith('--') ? k : k.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}: \${v}\`)
      .join('; ')
  }
  return ''
}`
