import type { AnalyzedScript } from '../../../sfc/analyze-script.js'
import { NODE_TYPES, type ParsedSfc, type TemplateChildNode } from '../../../sfc/parse.js'
import type { TemplateRefDefInfo } from '../../../sfc/script-props.js'
import { formatAttrSelectorLiteral } from '../../dom-helpers.js'

const CONDITIONAL_DIRECTIVES = new Set(['if', 'else-if', 'else', 'for'])

export function collectConditionalTemplateRefKeys(
  templateAst: ParsedSfc['templateAst'],
): Set<string> {
  const dynamicKeys = new Set<string>()
  if (!templateAst) return dynamicKeys

  const visit = (nodes: readonly TemplateChildNode[], insideConditional: boolean): void => {
    for (const node of nodes) {
      if (node.type !== NODE_TYPES.ELEMENT) continue
      const isConditional =
        insideConditional ||
        node.props.some(
          (prop) => prop.type === NODE_TYPES.DIRECTIVE && CONDITIONAL_DIRECTIVES.has(prop.name),
        )
      if (isConditional) {
        for (const prop of node.props) {
          if (prop.type === NODE_TYPES.ATTRIBUTE && prop.name === 'ref' && prop.value?.content) {
            dynamicKeys.add(prop.value.content)
          }
        }
      }
      if (node.children.length > 0) {
        visit(node.children, isConditional)
      }
    }
  }

  visit(templateAst.children, false)
  return dynamicKeys
}

export function getStaticTemplateRefNames(analyzed: AnalyzedScript): Set<string> {
  const out = new Set<string>()
  for (const tplRef of analyzed.templateRefs.values()) {
    if (!tplRef.dynamic) out.add(tplRef.name)
  }
  return out
}

export function formatTemplateRefInitializer(params: {
  tplRef: TemplateRefDefInfo
  queryRoot: string
  rootElementSelectors: ReadonlySet<string>
  existingElVar?: string
  useSignalRuntime: boolean
}): string {
  const { tplRef, queryRoot, rootElementSelectors, existingElVar, useSignalRuntime } = params
  const selectorLit = formatAttrSelectorLiteral('data-ref', tplRef.refKey)
  const isRootSelf =
    queryRoot !== 'document' && rootElementSelectors.has(`data-ref=${tplRef.refKey}`)
  if (tplRef.dynamic) {
    return isRootSelf
      ? `{ get value() { return ${queryRoot} } }`
      : `{ get value() { return ${queryRoot}.querySelector(${selectorLit}) } }`
  }
  const elExpr =
    existingElVar ?? (isRootSelf ? queryRoot : `${queryRoot}.querySelector(${selectorLit})`)
  return useSignalRuntime ? `{ value: ${elExpr} }` : elExpr
}
