import { parse as parseSfcRaw } from '@vue/compiler-sfc'
import type { Program } from 'oxc-parser'
import { VueStaticCompileError, type CompileDiagnostic } from '../types.js'
import { offsetToLineCol, parseScriptAst } from '../utils/ast.js'

export const NODE_TYPES = {
  ROOT: 0,
  ELEMENT: 1,
  TEXT: 2,
  COMMENT: 3,
  SIMPLE_EXPRESSION: 4,
  INTERPOLATION: 5,
  ATTRIBUTE: 6,
  DIRECTIVE: 7,
} as const

export interface AstPosition {
  offset: number
  line: number
  column: number
}

export interface AstLoc {
  start: AstPosition
  end: AstPosition
  source: string
}

export interface TemplateSimpleExpressionNode {
  type: 4
  content: string
  isStatic: boolean
  loc: AstLoc
}

export interface TemplateAttributeNode {
  type: 6
  name: string
  value?: {
    type: 2
    content: string
    loc: AstLoc
  }
  loc: AstLoc
}

export interface TemplateDirectiveNode {
  type: 7
  name: string
  rawName?: string
  exp?: TemplateSimpleExpressionNode
  arg?: TemplateSimpleExpressionNode
  modifiers: Array<string | TemplateSimpleExpressionNode>
  loc: AstLoc
}

export type TemplatePropNode = TemplateAttributeNode | TemplateDirectiveNode

export interface TemplateTextNode {
  type: 2
  content: string
  loc: AstLoc
}

export interface TemplateCommentNode {
  type: 3
  content: string
  loc: AstLoc
}

export interface TemplateInterpolationNode {
  type: 5
  content: TemplateSimpleExpressionNode
  loc: AstLoc
}

export interface TemplateElementNode {
  type: 1
  tag: string
  tagType: number
  props: TemplatePropNode[]
  children: TemplateChildNode[]
  isSelfClosing: boolean
  isVPre?: boolean
  loc: AstLoc
}

export type TemplateChildNode =
  | TemplateElementNode
  | TemplateTextNode
  | TemplateCommentNode
  | TemplateInterpolationNode

export interface TemplateRootNode {
  type: 0
  children: TemplateChildNode[]
  loc: AstLoc
}

export interface ParsedStyleBlock {
  content: string
  scoped: boolean
  lineOffset: number
}

export interface ParsedSfc {
  filePath: string
  source: string
  templateAst: TemplateRootNode | null
  templateLineOffset: number
  scriptContent: string | null
  scriptAst: Program | null
  scriptLineOffset: number
  scriptStartOffset?: number
  scriptGeneric?: string
  styles: ParsedStyleBlock[]
}

function hasVPreAttribute(source: string): boolean {
  let i = 1
  const len = source.length
  // Skip tag name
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
    const name = source.slice(start, i)
    if (name === 'v-pre') return true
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

export function markVPreElements(nodes: TemplateChildNode[]): void {
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT) continue
    if (hasVPreAttribute(node.loc.source)) {
      node.isVPre = true
      continue
    }
    markVPreElements(node.children)
  }
}

export function extractScriptGeneric(
  attrs: Record<string, string | true> | undefined,
): string | undefined {
  const raw = attrs?.generic
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function getModifierName(mod: string | TemplateSimpleExpressionNode): string {
  return typeof mod === 'string' ? mod : mod.content
}

export function parseSfc(
  source: string,
  filePath: string,
  onDiagnostic?: (diag: CompileDiagnostic) => void,
): ParsedSfc {
  const raise = (code: string, message: string, line?: number, column?: number): void => {
    const err = new VueStaticCompileError({ code, message, file: filePath, line, column }, source)
    if (onDiagnostic) {
      onDiagnostic({ ...err.diagnostic, severity: 'error' })
      return
    }
    throw err
  }
  const { descriptor, errors } = parseSfcRaw(source, {
    filename: filePath,
    pad: false,
  })

  const fatalErrors = onDiagnostic
    ? errors.filter(
        (err) =>
          !(
            typeof err === 'object' &&
            err !== null &&
            'code' in err &&
            (err as { code?: unknown }).code === 2 &&
            err instanceof Error &&
            err.message === 'Duplicate attribute.'
          ),
      )
    : errors

  if (fatalErrors.length > 0) {
    const first = fatalErrors[0]
    const loc =
      typeof first === 'object' && first !== null && 'loc' in first && first.loc
        ? first.loc.start
        : undefined
    raise(
      'SFC_PARSE_ERROR',
      `Failed to parse SFC: ${first instanceof Error ? first.message : String(first)}`,
      loc?.line,
      loc?.column,
    )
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

  if (descriptor.script && descriptor.scriptSetup) {
    raise(
      'DUPLICATE_SCRIPT_BLOCK',
      'Cannot combine `<script>` and `<script setup>` in the same SFC. Merge them into a single `<script setup lang="ts">` block.',
      descriptor.scriptSetup.loc.start.line,
      descriptor.scriptSetup.loc.start.column,
    )
  }

  if (descriptor.script) {
    const lang = descriptor.script.lang?.toLowerCase()
    if (lang === 'jsx' || lang === 'tsx') {
      raise(
        'NO_JSX',
        `Unsupported \`lang="${descriptor.script.lang}"\` (JSX/TSX). Write markup in \`<template>\` and logic in \`<script setup lang="ts">\`.`,
        descriptor.script.loc.start.line,
        descriptor.script.loc.start.column,
      )
    } else {
      const rawTag = descriptor.script.lang
        ? `<script lang="${descriptor.script.lang}">`
        : '<script>'
      raise(
        'REQUIRE_SCRIPT_SETUP_TS',
        `Unsupported \`${rawTag}\` block. Use \`<script setup lang="ts">\` (the only supported script block syntax).`,
        descriptor.script.loc.start.line,
        descriptor.script.loc.start.column,
      )
    }
  }

  const styles: ParsedStyleBlock[] = []
  for (const style of descriptor.styles) {
    if (style.lang) {
      raise(
        'NO_STYLE_PREPROCESSOR',
        `Unsupported \`<style lang="${style.lang}">\` preprocessor. Use native CSS (\`<style>\` or \`<style scoped>\`, which supports CSS nesting and custom properties).`,
        style.loc.start.line,
        style.loc.start.column,
      )
      continue
    }
    if (style.module) {
      raise(
        'NO_STYLE_MODULE',
        'Unsupported `<style module>`. Use `<style scoped>` for component-scoped styles instead.',
        style.loc.start.line,
        style.loc.start.column,
      )
      continue
    }
    const strippedComments = style.content.replace(/\/\*[\s\S]*?\*\//g, (m) =>
      m.replace(/[^\n]/g, ' '),
    )
    const vBindMatch = /\bv-bind\s*\(([^)]*)\)/.exec(strippedComments)
    if (vBindMatch) {
      const pos = offsetToLineCol(style.content, vBindMatch.index)
      const expr = vBindMatch[1]?.trim() || '...'
      raise(
        'NO_CSS_V_BIND',
        `CSS \`v-bind(${expr})\` is not supported because styles are compiled statically.`,
        style.loc.start.line - 1 + pos.line,
        pos.column,
      )
      continue
    }
    styles.push({
      content: style.content,
      scoped: Boolean(style.scoped),
      lineOffset: style.loc.start.line - 1,
    })
  }

  const scriptBlock = descriptor.scriptSetup
  let scriptContent: string | null = null
  let scriptAst: Program | null = null
  let scriptLineOffset = 0
  let scriptStartOffset: number | undefined
  let scriptGeneric: string | undefined

  if (scriptBlock) {
    const lang = scriptBlock.lang?.toLowerCase()
    if (lang === 'jsx' || lang === 'tsx') {
      raise(
        'NO_JSX',
        `Unsupported \`lang="${scriptBlock.lang}"\` (JSX/TSX). Write markup in \`<template>\` and logic in \`<script setup lang="ts">\`.`,
        scriptBlock.loc.start.line,
        scriptBlock.loc.start.column,
      )
    } else if (lang !== 'ts') {
      const rawTag = scriptBlock.lang
        ? `<script setup lang="${scriptBlock.lang}">`
        : '<script setup>'
      raise(
        'REQUIRE_SCRIPT_SETUP_TS',
        `Unsupported \`${rawTag}\` block. Use \`<script setup lang="ts">\` (the only supported script block syntax).`,
        scriptBlock.loc.start.line,
        scriptBlock.loc.start.column,
      )
    } else {
      scriptContent = scriptBlock.content
      scriptLineOffset = scriptBlock.loc.start.line - 1
      scriptStartOffset = scriptBlock.loc.start.offset
      scriptGeneric = extractScriptGeneric(scriptBlock.attrs)

      // Parse with strict `ts` first so valid TS (including `<T>(x: T) => x`) succeeds in one pass.
      // Only probe `tsx` on error so embedded JSX is still cleanly reported as `NO_JSX`.
      const tsParsed = parseScriptAst(scriptContent, false)
      if (tsParsed.error) {
        const tsxParsed = parseScriptAst(scriptContent, true)
        if (!tsxParsed.error) {
          scriptAst = tsxParsed.program
        } else {
          const pos = offsetToLineCol(scriptContent, tsParsed.error.offset)
          raise(
            'SCRIPT_PARSE_ERROR',
            `Failed to parse script block: ${tsParsed.error.message}`,
            scriptLineOffset + pos.line,
            pos.column,
          )
        }
      } else {
        scriptAst = tsParsed.program
      }
    }
  }

  const templateAst = descriptor.template?.ast
    ? (descriptor.template.ast as unknown as TemplateRootNode)
    : null
  if (templateAst) {
    markVPreElements(templateAst.children)
  }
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
    styles,
  }
}
