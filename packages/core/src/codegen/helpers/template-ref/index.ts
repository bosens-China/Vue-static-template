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
      if (node.type !== NODE_TYPES.ELEMENT || node.isVPre) continue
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
  shallowRefFn?: string
}): string {
  const { tplRef, queryRoot, rootElementSelectors, existingElVar, useSignalRuntime } = params
  const selectorLit = formatAttrSelectorLiteral('data-ref', tplRef.refKey)
  const isRootSelf =
    queryRoot !== 'document' && rootElementSelectors.has(`data-ref=${tplRef.refKey}`)
  if (tplRef.dynamic) {
    const elExpr = isRootSelf ? queryRoot : `${queryRoot}.querySelector(${selectorLit})`
    return useSignalRuntime
      ? `${params.shallowRefFn ?? 'shallowRef'}(${elExpr})`
      : `{ get value() { return ${elExpr} } }`
  }
  const elExpr =
    existingElVar ?? (isRootSelf ? queryRoot : `${queryRoot}.querySelector(${selectorLit})`)
  return useSignalRuntime ? `{ value: ${elExpr} }` : elExpr
}

export function getDynamicTemplateRefsForKey(
  analyzed: AnalyzedScript,
  refKey: string,
): TemplateRefDefInfo[] {
  const out: TemplateRefDefInfo[] = []
  for (const tplRef of analyzed.templateRefs.values()) {
    if (tplRef.dynamic && tplRef.refKey === refKey) out.push(tplRef)
  }
  return out
}

export function collectMatchingDynamicTemplateRefs(
  nodes: readonly TemplateChildNode[],
  analyzed: AnalyzedScript,
): TemplateRefDefInfo[] {
  if (!analyzed.useSignalRuntime || analyzed.templateRefs.size === 0) return []
  const byKey = new Map<string, TemplateRefDefInfo[]>()
  for (const tplRef of analyzed.templateRefs.values()) {
    if (!tplRef.dynamic) continue
    let list = byKey.get(tplRef.refKey)
    if (!list) {
      list = []
      byKey.set(tplRef.refKey, list)
    }
    list.push(tplRef)
  }
  if (byKey.size === 0) return []

  const seen = new Set<string>()
  const out: TemplateRefDefInfo[] = []
  const visit = (list: readonly TemplateChildNode[]): void => {
    for (const node of list) {
      if (node.type !== NODE_TYPES.ELEMENT || node.isVPre) continue
      for (const prop of node.props) {
        if (prop.type === NODE_TYPES.ATTRIBUTE && prop.name === 'ref' && prop.value?.content) {
          for (const tplRef of byKey.get(prop.value.content) ?? []) {
            if (!seen.has(tplRef.name)) {
              seen.add(tplRef.name)
              out.push(tplRef)
            }
          }
        }
      }
      if (node.children.length > 0) visit(node.children)
    }
  }
  visit(nodes)
  return out
}

export function buildDynamicTemplateRefQuerySyncLines(
  refs: readonly TemplateRefDefInfo[],
  queryRoot: string,
  indent: string,
): string[] {
  return refs.map((tplRef) => {
    const selectorLit = formatAttrSelectorLiteral('data-ref', tplRef.refKey)
    return `${indent}${tplRef.name}.value = ${queryRoot}.querySelector(${selectorLit})`
  })
}

export function buildDynamicTemplateRefNullStmts(refs: readonly TemplateRefDefInfo[]): string[] {
  return refs.map((tplRef) => `${tplRef.name}.value = null`)
}
