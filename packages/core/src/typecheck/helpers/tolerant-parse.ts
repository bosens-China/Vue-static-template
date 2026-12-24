import { parse as parseSfcRaw } from '@vue/compiler-sfc'
import type { Program } from 'oxc-parser'
import {
  NODE_TYPES,
  extractScriptGeneric,
  parseSfc,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateRootNode,
} from '../../sfc/parse.js'
import { parseScriptAst } from '../../utils/ast.js'
export { emitRawScriptBodyFallback, emitRawScriptImportsFallback } from './raw-script.js'
export {
  analyzeTolerantExpr,
  extractTolerantExprGlobals,
  tryParseTemplateExpr,
  type ParsedTemplateExpr,
  type TolerantExprAnalysis,
} from './tolerant-expr.js'

function hasVPreAttr(source: string): boolean {
  let i = 1
  const len = source.length
  while (i < len && !/[\s/>]/.test(source[i]!)) i++
  while (i < len) {
    while (i < len && /\s/.test(source[i]!)) i++
    const ch = source[i]
    if (ch === '>' || (ch === '/' && source[i + 1] === '>')) return false
    const start = i
    while (i < len && !/[\s=/>]/.test(source[i]!)) i++
    if (i === start) {
      i++
      continue
    }
    if (source.slice(start, i) === 'v-pre') return true
    while (i < len && /\s/.test(source[i]!)) i++
    if (source[i] === '=') {
      i++
      while (i < len && /\s/.test(source[i]!)) i++
      const quote = source[i]
      if (quote === '"' || quote === "'") {
        i++
        while (i < len && source[i] !== quote) i++
        if (i < len) i++
      } else {
        while (i < len && !/[\s/>]/.test(source[i]!)) i++
      }
    }
  }
  return false
}

function markVPreNodes(nodes: TemplateChildNode[]): void {
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT) continue
    if (hasVPreAttr(node.loc.source)) {
      node.isVPre = true
      continue
    }
    markVPreNodes(node.children)
  }
}

/**
 * Parse an SFC for virtual TS emission. In strict mode (`tolerant = false`),
 * delegates directly to `parseSfc()`. In editor tolerance mode (`tolerant = true`),
 * recovers `<script setup>` and any parsed template AST without throwing on
 * incomplete expressions or malformed template markup.
 */
export function parseSfcForTypecheck(
  source: string,
  filePath: string,
  tolerant: boolean,
): ParsedSfc {
  if (!tolerant) return parseSfc(source, filePath)

  let descriptor: ReturnType<typeof parseSfcRaw>['descriptor']
  try {
    descriptor = parseSfcRaw(source, { filename: filePath, pad: false }).descriptor
  } catch {
    return {
      filePath,
      source,
      templateAst: null,
      templateLineOffset: 0,
      scriptContent: null,
      scriptAst: null,
      scriptLineOffset: 0,
      styles: [],
    }
  }

  const scriptBlock = descriptor.scriptSetup
  let scriptContent: string | null = null
  let scriptAst: Program | null = null
  let scriptLineOffset = 0
  let scriptStartOffset: number | undefined
  let scriptGeneric: string | undefined

  if (scriptBlock) {
    scriptContent = scriptBlock.content
    scriptLineOffset = scriptBlock.loc.start.line - 1
    scriptStartOffset = scriptBlock.loc.start.offset
    scriptGeneric = extractScriptGeneric(scriptBlock.attrs)

    const tsParsed = parseScriptAst(scriptContent, false)
    if (!tsParsed.error) {
      scriptAst = tsParsed.program
    } else {
      const tsxParsed = parseScriptAst(scriptContent, true)
      if (!tsxParsed.error) scriptAst = tsxParsed.program
    }
  }

  const templateAst = descriptor.template?.ast
    ? (descriptor.template.ast as unknown as TemplateRootNode)
    : null
  if (templateAst) markVPreNodes(templateAst.children)
  const templateLineOffset = descriptor.template ? descriptor.template.loc.start.line - 1 : 0

  return {
    filePath,
    source,
    templateAst,
    templateLineOffset,
    scriptContent,
    scriptAst,
    scriptLineOffset,
    ...(scriptStartOffset !== undefined ? { scriptStartOffset } : {}),
    ...(scriptGeneric ? { scriptGeneric } : {}),
    styles: [],
  }
}
