import { parse as parseSfcRaw } from '@vue/compiler-sfc'
import type { Program } from 'oxc-parser'
import { VueStaticCompileError } from '../types.js'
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
  loc: AstLoc
}

export type TemplateChildNode =
  TemplateElementNode | TemplateTextNode | TemplateCommentNode | TemplateInterpolationNode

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
  styles: ParsedStyleBlock[]
}

export function getModifierName(mod: string | TemplateSimpleExpressionNode): string {
  return typeof mod === 'string' ? mod : mod.content
}

export function parseSfc(source: string, filePath: string): ParsedSfc {
  const { descriptor, errors } = parseSfcRaw(source, {
    filename: filePath,
    pad: false,
  })

  if (errors.length > 0) {
    const first = errors[0]
    const loc =
      typeof first === 'object' && first !== null && 'loc' in first && first.loc
        ? first.loc.start
        : undefined
    throw new VueStaticCompileError(
      {
        code: 'SFC_PARSE_ERROR',
        message: `Failed to parse SFC: ${first instanceof Error ? first.message : String(first)}`,
        file: filePath,
        line: loc?.line,
        column: loc?.column,
      },
      source,
    )
  }

  if (descriptor.script && descriptor.scriptSetup) {
    throw new VueStaticCompileError(
      {
        code: 'DUPLICATE_SCRIPT_BLOCK',
        message:
          'Cannot combine `<script>` and `<script setup>` in the same SFC. Merge them into a single `<script setup lang="ts">` block.',
        file: filePath,
        line: descriptor.scriptSetup.loc.start.line,
        column: descriptor.scriptSetup.loc.start.column,
      },
      source,
    )
  }

  if (descriptor.script) {
    const lang = descriptor.script.lang?.toLowerCase()
    if (lang === 'jsx' || lang === 'tsx') {
      throw new VueStaticCompileError(
        {
          code: 'NO_JSX',
          message: `Unsupported \`lang="${descriptor.script.lang}"\` (JSX/TSX). Write markup in \`<template>\` and logic in \`<script setup lang="ts">\`.`,
          file: filePath,
          line: descriptor.script.loc.start.line,
          column: descriptor.script.loc.start.column,
        },
        source,
      )
    }
    const rawTag = descriptor.script.lang ? `<script lang="${descriptor.script.lang}">` : '<script>'
    throw new VueStaticCompileError(
      {
        code: 'REQUIRE_SCRIPT_SETUP_TS',
        message: `Unsupported \`${rawTag}\` block. Use \`<script setup lang="ts">\` (the only supported script block syntax).`,
        file: filePath,
        line: descriptor.script.loc.start.line,
        column: descriptor.script.loc.start.column,
      },
      source,
    )
  }

  const styles: ParsedStyleBlock[] = []
  for (const style of descriptor.styles) {
    if (style.lang) {
      throw new VueStaticCompileError(
        {
          code: 'NO_STYLE_PREPROCESSOR',
          message: `Unsupported \`<style lang="${style.lang}">\` preprocessor. Use native CSS (\`<style>\` or \`<style scoped>\`, which supports CSS nesting and custom properties).`,
          file: filePath,
          line: style.loc.start.line,
          column: style.loc.start.column,
        },
        source,
      )
    }
    if (style.module) {
      throw new VueStaticCompileError(
        {
          code: 'NO_STYLE_MODULE',
          message:
            'Unsupported `<style module>`. Use `<style scoped>` for component-scoped styles instead.',
          file: filePath,
          line: style.loc.start.line,
          column: style.loc.start.column,
        },
        source,
      )
    }
    const strippedComments = style.content.replace(/\/\*[\s\S]*?\*\//g, (m) =>
      m.replace(/[^\n]/g, ' '),
    )
    const vBindMatch = /\bv-bind\s*\(/.exec(strippedComments)
    if (vBindMatch) {
      const pos = offsetToLineCol(style.content, vBindMatch.index)
      throw new VueStaticCompileError(
        {
          code: 'NO_CSS_V_BIND',
          message:
            'CSS `v-bind(...)` is not supported because styles are compiled statically. Bind a CSS custom property via `:style="{ \'--color\': color }"` and read `var(--color)` in `<style>`.',
          file: filePath,
          line: style.loc.start.line - 1 + pos.line,
          column: pos.column,
        },
        source,
      )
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

  if (scriptBlock) {
    const lang = scriptBlock.lang?.toLowerCase()
    if (lang === 'jsx' || lang === 'tsx') {
      throw new VueStaticCompileError(
        {
          code: 'NO_JSX',
          message: `Unsupported \`lang="${scriptBlock.lang}"\` (JSX/TSX). Write markup in \`<template>\` and logic in \`<script setup lang="ts">\`.`,
          file: filePath,
          line: scriptBlock.loc.start.line,
          column: scriptBlock.loc.start.column,
        },
        source,
      )
    }
    if (lang !== 'ts') {
      const rawTag = scriptBlock.lang
        ? `<script setup lang="${scriptBlock.lang}">`
        : '<script setup>'
      throw new VueStaticCompileError(
        {
          code: 'REQUIRE_SCRIPT_SETUP_TS',
          message: `Unsupported \`${rawTag}\` block. Use \`<script setup lang="ts">\` (the only supported script block syntax).`,
          file: filePath,
          line: scriptBlock.loc.start.line,
          column: scriptBlock.loc.start.column,
        },
        source,
      )
    }

    scriptContent = scriptBlock.content
    scriptLineOffset = scriptBlock.loc.start.line - 1

    // Parse with strict `ts` first so valid TS (including `<T>(x: T) => x`) succeeds in one pass.
    // Only probe `tsx` on error so embedded JSX is still cleanly reported as `NO_JSX`.
    const tsParsed = parseScriptAst(scriptContent, false)
    if (tsParsed.error) {
      const tsxParsed = parseScriptAst(scriptContent, true)
      if (!tsxParsed.error) {
        scriptAst = tsxParsed.program
      } else {
        const pos = offsetToLineCol(scriptContent, tsParsed.error.offset)
        throw new VueStaticCompileError(
          {
            code: 'SCRIPT_PARSE_ERROR',
            message: `Failed to parse script block: ${tsParsed.error.message}`,
            file: filePath,
            line: scriptLineOffset + pos.line,
            column: pos.column,
          },
          source,
        )
      }
    } else {
      scriptAst = tsParsed.program
    }
  }

  const templateAst = descriptor.template?.ast
    ? (descriptor.template.ast as unknown as TemplateRootNode)
    : null
  const templateLineOffset = descriptor.template ? descriptor.template.loc.start.line - 1 : 0

  return {
    filePath,
    source,
    templateAst,
    templateLineOffset,
    scriptContent,
    scriptAst,
    scriptLineOffset,
    styles,
  }
}
