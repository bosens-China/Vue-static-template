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
    throw new VueStaticCompileError({
      code: 'SFC_PARSE_ERROR',
      message: `SFC 语法解析失败：${first instanceof Error ? first.message : String(first)}`,
      file: filePath,
      line: loc?.line,
      column: loc?.column,
    })
  }

  if (descriptor.script && descriptor.scriptSetup) {
    throw new VueStaticCompileError({
      code: 'DUPLICATE_SCRIPT_BLOCK',
      message:
        '不支持同时编写 `<script>` 与 `<script setup>` 两个脚本块。请合并为单个 `<script setup lang="ts">` 块。',
      file: filePath,
      line: descriptor.scriptSetup.loc.start.line,
      column: descriptor.scriptSetup.loc.start.column,
    })
  }

  if (descriptor.script) {
    const lang = descriptor.script.lang?.toLowerCase()
    if (lang === 'jsx' || lang === 'tsx') {
      throw new VueStaticCompileError({
        code: 'NO_JSX',
        message: `不支持 \`lang="${descriptor.script.lang}"\`（JSX/TSX）。请使用标准的 \`<template>\` 与 \`<script setup lang="ts">\`。`,
        file: filePath,
        line: descriptor.script.loc.start.line,
        column: descriptor.script.loc.start.column,
      })
    }
    const rawTag = descriptor.script.lang ? `<script lang="${descriptor.script.lang}">` : '<script>'
    throw new VueStaticCompileError({
      code: 'REQUIRE_SCRIPT_SETUP_TS',
      message: `不支持 \`${rawTag}\` 写法。本编译器唯一支持的脚本块写法为 \`<script setup lang="ts">\`，请改写为 \`<script setup lang="ts">\`。`,
      file: filePath,
      line: descriptor.script.loc.start.line,
      column: descriptor.script.loc.start.column,
    })
  }

  const styles: ParsedStyleBlock[] = []
  for (const style of descriptor.styles) {
    if (style.lang) {
      throw new VueStaticCompileError({
        code: 'NO_STYLE_PREPROCESSOR',
        message: `不支持 \`<style lang="${style.lang}">\` 预处理器。请直接使用原生 CSS（\`<style>\` 或 \`<style scoped>\`，支持原生 CSS 嵌套与变量）。`,
        file: filePath,
        line: style.loc.start.line,
        column: style.loc.start.column,
      })
    }
    if (style.module) {
      throw new VueStaticCompileError({
        code: 'NO_STYLE_MODULE',
        message: '不支持 `<style module>`，请改用 `<style scoped>` 进行组件样式隔离。',
        file: filePath,
        line: style.loc.start.line,
        column: style.loc.start.column,
      })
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
      throw new VueStaticCompileError({
        code: 'NO_JSX',
        message: `不支持 \`lang="${scriptBlock.lang}"\`（JSX/TSX）。请使用标准的 \`<template>\` 与 \`<script setup lang="ts">\`。`,
        file: filePath,
        line: scriptBlock.loc.start.line,
        column: scriptBlock.loc.start.column,
      })
    }
    if (lang !== 'ts') {
      const rawTag = scriptBlock.lang
        ? `<script setup lang="${scriptBlock.lang}">`
        : '<script setup>'
      throw new VueStaticCompileError({
        code: 'REQUIRE_SCRIPT_SETUP_TS',
        message: `不支持 \`${rawTag}\` 写法。本编译器唯一支持的脚本块写法为 \`<script setup lang="ts">\`，请改写为 \`<script setup lang="ts">\`。`,
        file: filePath,
        line: scriptBlock.loc.start.line,
        column: scriptBlock.loc.start.column,
      })
    }

    scriptContent = scriptBlock.content
    scriptLineOffset = scriptBlock.loc.start.line - 1

    // Parse with tsx first so JSX syntax is cleanly detected and reported as NO_JSX
    const parsed = parseScriptAst(scriptContent, true)
    if (parsed.error) {
      // Fallback to strict ts parse in case `<T>` generic arrow collided with tsx
      const tsParsed = parseScriptAst(scriptContent, false)
      if (tsParsed.error) {
        const pos = offsetToLineCol(scriptContent, tsParsed.error.offset)
        throw new VueStaticCompileError({
          code: 'SCRIPT_PARSE_ERROR',
          message: `脚本语法解析失败：${tsParsed.error.message}`,
          file: filePath,
          line: scriptLineOffset + pos.line,
          column: pos.column,
        })
      }
      scriptAst = tsParsed.program
    } else {
      scriptAst = parsed.program
    }
  }

  const templateAst = descriptor.template?.ast
    ? (descriptor.template.ast as unknown as TemplateRootNode)
    : null
  const templateLineOffset = descriptor.template ? descriptor.template.loc.start.line - 1 : 0

  return {
    filePath,
    templateAst,
    templateLineOffset,
    scriptContent,
    scriptAst,
    scriptLineOffset,
    styles,
  }
}
