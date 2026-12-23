import {
  analyzeAstScope,
  getStringLiteralValue,
  normalizeEventHandlerExpr,
  parseJsExpression,
  parseScriptAst,
  unwrapTsExpr,
  walkScopedRuntimeAst,
} from '../../utils/ast.js'
import type { AstLoc, TemplateDirectiveNode, TemplateElementNode } from '../parse.js'
import { NODE_TYPES } from '../parse.js'
import {
  STANDARD_TEMPLATE_GLOBALS,
  VALID_PAGE_CONTEXT_KEYS,
  findClosestName,
  formatUnknownPagePropertyMessage,
} from './constants.js'
import type { ScriptCheckInfo } from './script-info.js'

export type TemplateRaiseFn = (code: string, message: string, loc?: AstLoc) => void

export function hasDirective(el: TemplateElementNode, name: string): boolean {
  return el.props.some((p) => p.type === NODE_TYPES.DIRECTIVE && p.name === name)
}

export function isValidEventHandlerExpr(expText: string): boolean {
  const parsed = parseScriptAst(expText, false)
  if (parsed.error || parsed.program.body.length !== 1) return false
  const stmt = parsed.program.body[0]!
  if (stmt.type !== 'ExpressionStatement') return false
  const expr = stmt.expression
  if (expr.type === 'Identifier' || expr.type === 'MemberExpression') return true
  if (expr.type === 'CallExpression') {
    return expr.callee.type === 'Identifier' || expr.callee.type === 'MemberExpression'
  }
  return false
}

export function isEmptyDirectiveExpr(dir: TemplateDirectiveNode): boolean {
  const hasContent = Boolean(dir.exp?.content.trim())
  if (dir.name === 'if' || dir.name === 'else-if' || dir.name === 'show' || dir.name === 'html') {
    return !hasContent
  }
  if (dir.name === 'bind') {
    if (!dir.arg) return !hasContent
    return dir.loc.source.includes('=') && !hasContent
  }
  return false
}

export function checkDirectiveAliasShorthand(
  prop: TemplateDirectiveNode,
  raise: TemplateRaiseFn,
): void {
  const rawName = prop.rawName ?? ''
  if (prop.name === 'slot' && rawName.startsWith('v-slot')) {
    const slotName = prop.arg ? prop.arg.content : 'default'
    raise(
      'NO_V_SLOT_ALIAS',
      `Redundant \`${rawName}\` syntax is not supported. Use shorthand \`#${slotName}\` instead.`,
      prop.loc,
    )
    return
  }
  if (prop.name === 'bind' && prop.arg && rawName.startsWith('v-bind:')) {
    raise(
      'NO_V_BIND_ALIAS',
      `Redundant \`${rawName}\` syntax is not supported. Use shorthand \`:${prop.arg.content}\` instead.`,
      prop.loc,
    )
    return
  }
  if (prop.name === 'on' && prop.arg && rawName.startsWith('v-on')) {
    raise(
      'NO_V_ON_ALIAS',
      `Redundant \`${rawName}\` syntax is not supported. Use shorthand \`@${prop.arg.content}="handler"\` instead.`,
      prop.loc,
    )
  }
}

export function checkTemplateExpression(params: {
  rawExpr: string
  localVars: ReadonlySet<string>
  loc: AstLoc
  opts: { checkUndeclared: boolean; isEvent?: boolean }
  skipScriptDependentChecks: boolean
  scriptInfo: ScriptCheckInfo
  usedTemplateIdentifiers: Set<string>
  raise: TemplateRaiseFn
}): void {
  const {
    rawExpr,
    localVars,
    loc,
    opts,
    skipScriptDependentChecks,
    scriptInfo,
    usedTemplateIdentifiers,
    raise,
  } = params
  const exprText = opts.isEvent ? normalizeEventHandlerExpr(rawExpr) : rawExpr.trim()
  if (!exprText) return

  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(exprText)
  } catch {
    return
  }

  const analysis = analyzeAstScope(parsed.expr)
  for (const id of analysis.globals) {
    if (!localVars.has(id)) {
      usedTemplateIdentifiers.add(id)
    }
  }

  if (!skipScriptDependentChecks && scriptInfo.usePageVars.size > 0) {
    walkScopedRuntimeAst(
      parsed.expr,
      (node, _parent, _key, scope) => {
        if (node.type !== 'MemberExpression') return undefined
        const obj = unwrapTsExpr(node.object)
        if (
          obj?.type === 'Identifier' &&
          scriptInfo.usePageVars.has(obj.name) &&
          !localVars.has(obj.name) &&
          scope.find_owner(obj.name) === null
        ) {
          const propName =
            !node.computed && node.property.type === 'Identifier'
              ? node.property.name
              : node.computed
                ? getStringLiteralValue(node.property)
                : null
          if (propName && !VALID_PAGE_CONTEXT_KEYS.has(propName)) {
            raise(
              'UNKNOWN_PAGE_PROPERTY',
              formatUnknownPagePropertyMessage(obj.name, propName),
              loc,
            )
          }
        }
        return undefined
      },
      analysis,
    )
  }

  if (opts.checkUndeclared && !skipScriptDependentChecks && !scriptInfo.hasUnresolvedPropsType) {
    const candidates = [...scriptInfo.declaredIdentifiers, ...localVars]
    for (const id of analysis.globals) {
      if (
        localVars.has(id) ||
        scriptInfo.declaredIdentifiers.has(id) ||
        STANDARD_TEMPLATE_GLOBALS.has(id)
      ) {
        continue
      }
      const closest = findClosestName(id, candidates)
      const hint = closest ? ` Did you mean \`${closest}\`?` : ''
      raise(
        'UNDECLARED_TEMPLATE_IDENTIFIER',
        `Identifier \`${id}\` is used in \`<template>\` but not declared in \`<script setup lang="ts">\`.${hint}`,
        loc,
      )
    }
  }
}
