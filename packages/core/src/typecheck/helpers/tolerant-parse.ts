import { parse as parseSfcRaw } from '@vue/compiler-sfc'
import type { Program } from 'oxc-parser'
import {
  extractScriptGeneric,
  markVPreElements,
  parseSfc,
  type ParsedSfc,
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
  if (templateAst) markVPreElements(templateAst.children)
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
