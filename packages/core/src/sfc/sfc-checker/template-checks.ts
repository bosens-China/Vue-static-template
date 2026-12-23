import { VueStaticCompileError, type CompileDiagnostic } from '../../types.js'
import {
  analyzeAstScope,
  getStringLiteralValue,
  normalizeEventHandlerExpr,
  parseJsExpression,
  parseScriptAst,
  unwrapTsExpr,
  walkScopedRuntimeAst,
} from '../../utils/ast.js'
import { toCamelCase, toPascalCase } from '../../utils/html.js'
import { extractArrowPatternBindings, parseTemplateForScope } from '../macro-decl/emit-events.js'
import {
  NODE_TYPES,
  type AstLoc,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../parse.js'
import {
  ALLOWED_TEMPLATE_DIRECTIVES,
  STANDARD_TEMPLATE_GLOBALS,
  VALID_PAGE_CONTEXT_KEYS,
  findClosestName,
  formatUnknownPagePropertyMessage,
  isKnownNativeOrBuiltinTag,
} from './constants.js'
import type { ScriptCheckInfo } from './script-info.js'

export interface TemplateCheckResult {
  usedTemplateTags: Set<string>
  usedTemplateIdentifiers: Set<string>
  templateRefKeys: Set<string>
}

interface InteractiveAncestors {
  a: boolean
  button: boolean
}

function hasDirective(el: TemplateElementNode, name: string): boolean {
  return el.props.some((p) => p.type === NODE_TYPES.DIRECTIVE && p.name === name)
}

function isValidEventHandlerExpr(expText: string): boolean {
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

function isEmptyDirectiveExpr(dir: TemplateDirectiveNode): boolean {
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

export function checkTemplateAgainstScript(params: {
  sfc: ParsedSfc
  scriptInfo: ScriptCheckInfo
  skipScriptDependentChecks: boolean
  onError: (diag: CompileDiagnostic) => void
}): TemplateCheckResult {
  const { sfc, scriptInfo, skipScriptDependentChecks, onError } = params
  const result: TemplateCheckResult = {
    usedTemplateTags: new Set(),
    usedTemplateIdentifiers: new Set(),
    templateRefKeys: new Set(),
  }

  if (!sfc.templateAst) return result

  const raise = (code: string, message: string, loc?: AstLoc): void => {
    const err = new VueStaticCompileError(
      {
        code,
        message,
        file: sfc.filePath,
        line: loc?.start.line,
        column: loc?.start.column,
      },
      sfc.source,
    )
    onError({ ...err.diagnostic, severity: 'error' })
  }

  const checkExpr = (
    rawExpr: string,
    localVars: ReadonlySet<string>,
    loc: AstLoc,
    opts: { checkUndeclared: boolean; isEvent?: boolean },
  ): void => {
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
        result.usedTemplateIdentifiers.add(id)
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

  const checkElementAttrsAndDirs = (
    el: TemplateElementNode,
    parentLocals: ReadonlySet<string>,
  ): ReadonlySet<string> => {
    const isNative = isKnownNativeOrBuiltinTag(el.tag)
    const normalizeAttr = (name: string): string => (isNative ? name.toLowerCase() : name)
    const seenStaticAttrs = new Set<string>()
    const seenBoundAttrs = new Set<string>()

    let elLocals = parentLocals
    for (const prop of el.props) {
      if (prop.type === NODE_TYPES.DIRECTIVE && prop.name === 'for' && prop.exp?.content) {
        const parsedFor = parseTemplateForScope(prop.exp.content)
        if (parsedFor) {
          checkExpr(parsedFor.sourceExpr, parentLocals, prop.loc, { checkUndeclared: true })
          if (parsedFor.bindings.size > 0) {
            elLocals = new Set([...elLocals, ...parsedFor.bindings])
          }
        }
      }
    }

    let childLocals = elLocals
    for (const prop of el.props) {
      if (prop.type === NODE_TYPES.ATTRIBUTE) {
        const key = normalizeAttr(prop.name)
        if (seenStaticAttrs.has(key)) {
          raise(
            'INVALID_TEMPLATE_STRUCTURE',
            `Duplicate attribute \`${prop.name}\` on \`<${el.tag}>\`.`,
            prop.loc,
          )
        } else if (seenBoundAttrs.has(key) && key !== 'class' && key !== 'style') {
          raise(
            'INVALID_TEMPLATE_STRUCTURE',
            `Duplicate attribute \`${prop.name}\` and \`:${prop.name}\` on \`<${el.tag}>\`.`,
            prop.loc,
          )
        }
        seenStaticAttrs.add(key)

        if (prop.name === 'ref' && prop.value?.content) {
          result.templateRefKeys.add(prop.value.content)
        }
        continue
      }

      if (prop.name === 'slot') {
        if (prop.exp?.content) {
          const slotVars = extractArrowPatternBindings(prop.exp.content)
          if (slotVars.size > 0) childLocals = new Set([...childLocals, ...slotVars])
        }
        continue
      }

      if (!ALLOWED_TEMPLATE_DIRECTIVES.has(prop.name)) continue
      if (prop.arg && !prop.arg.isStatic) continue
      if (prop.name === 'on' && !prop.arg) continue

      if (isEmptyDirectiveExpr(prop)) {
        const label = prop.rawName ?? `v-${prop.name}`
        raise(
          'INVALID_TEMPLATE_STRUCTURE',
          `Directive \`${label}\` on \`<${el.tag}>\` has an empty expression.`,
          prop.loc,
        )
        continue
      }

      if (prop.name === 'bind' && prop.arg?.isStatic) {
        const key = normalizeAttr(prop.arg.content)
        if (seenBoundAttrs.has(key)) {
          raise(
            'INVALID_TEMPLATE_STRUCTURE',
            `Duplicate bound attribute \`:${prop.arg.content}\` on \`<${el.tag}>\`.`,
            prop.loc,
          )
        } else if (seenStaticAttrs.has(key) && key !== 'class' && key !== 'style') {
          raise(
            'INVALID_TEMPLATE_STRUCTURE',
            `Duplicate attribute \`${prop.arg.content}\` and \`:${prop.arg.content}\` on \`<${el.tag}>\`.`,
            prop.loc,
          )
        }
        seenBoundAttrs.add(key)

        if (prop.arg.content === 'ref' && prop.exp?.content) {
          try {
            const parsedRef = parseJsExpression(prop.exp.content.trim())
            const staticRef = getStringLiteralValue(parsedRef.expr)
            if (staticRef !== null) result.templateRefKeys.add(staticRef)
          } catch {
            // Ignore non-literal or malformed :ref expression
          }
        }
      }

      if (prop.name === 'for' || prop.name === 'else') continue

      if (prop.name === 'on') {
        const raw = prop.exp?.content.trim() ?? ''
        if (!raw) continue
        const validEvent = isValidEventHandlerExpr(raw)
        checkExpr(raw, elLocals, prop.loc, { checkUndeclared: validEvent, isEvent: validEvent })
        continue
      }

      if (prop.name === 'model') {
        const raw = prop.exp?.content.trim() ?? ''
        if (raw) checkExpr(raw, elLocals, prop.loc, { checkUndeclared: true })
        continue
      }

      const exprText =
        prop.exp?.content.trim() ||
        (prop.name === 'bind' && prop.arg?.isStatic ? toCamelCase(prop.arg.content) : '')
      if (exprText) {
        checkExpr(exprText, elLocals, prop.loc, { checkUndeclared: true })
      }
    }

    return childLocals
  }

  const visitSiblings = (
    nodes: TemplateChildNode[],
    locals: ReadonlySet<string>,
    ancestors: InteractiveAncestors,
  ): void => {
    let prevMeaningful: TemplateChildNode | null = null

    for (const node of nodes) {
      if (node.type === NODE_TYPES.COMMENT) continue
      if (node.type === NODE_TYPES.TEXT) {
        if (node.content.trim()) prevMeaningful = node
        continue
      }
      if (node.type === NODE_TYPES.INTERPOLATION) {
        checkExpr(node.content.content, locals, node.loc, { checkUndeclared: true })
        prevMeaningful = node
        continue
      }

      const hasIf = hasDirective(node, 'if')
      const elseIfDir = node.props.find(
        (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === 'else-if',
      )
      const elseDir = node.props.find(
        (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === 'else',
      )
      const branchDir = elseIfDir ?? elseDir
      if (branchDir) {
        if (hasIf) {
          raise(
            'INVALID_TEMPLATE_STRUCTURE',
            `Cannot combine \`v-if\` and \`v-${branchDir.name}\` on the same \`<${node.tag}>\` element.`,
            branchDir.loc,
          )
        } else {
          const validPrev =
            prevMeaningful?.type === NODE_TYPES.ELEMENT &&
            (hasDirective(prevMeaningful, 'if') || hasDirective(prevMeaningful, 'else-if'))
          if (!validPrev) {
            raise(
              'INVALID_TEMPLATE_STRUCTURE',
              `Orphan \`v-${branchDir.name}\` on \`<${node.tag}>\` has no preceding \`v-if\` or \`v-else-if\` sibling element.`,
              branchDir.loc,
            )
          }
        }
      }

      const tagLower = node.tag.toLowerCase()
      if (tagLower === 'a' && ancestors.a) {
        raise(
          'INVALID_TEMPLATE_STRUCTURE',
          'Illegal interactive nesting: `<a>` cannot be nested inside another `<a>` element.',
          node.loc,
        )
      } else if (tagLower === 'button' && ancestors.button) {
        raise(
          'INVALID_TEMPLATE_STRUCTURE',
          'Illegal interactive nesting: `<button>` cannot be nested inside another `<button>` element.',
          node.loc,
        )
      }

      result.usedTemplateTags.add(node.tag)
      result.usedTemplateTags.add(toPascalCase(node.tag))

      if (!skipScriptDependentChecks && !isKnownNativeOrBuiltinTag(node.tag)) {
        const matched =
          scriptInfo.availableComponentNames.has(node.tag) ||
          scriptInfo.availableComponentNames.has(toPascalCase(node.tag))
        if (!matched) {
          const closest = findClosestName(node.tag, scriptInfo.availableComponentNames)
          const hint = closest ? ` Did you mean \`<${closest}>\`?` : ''
          raise(
            'UNIMPORTED_COMPONENT',
            `Component \`<${node.tag}>\` is used in \`<template>\` but not imported in \`<script setup lang="ts">\`.${hint}`,
            node.loc,
          )
        }
      }

      const childLocals = checkElementAttrsAndDirs(node, locals)
      const nextAncestors: InteractiveAncestors = {
        a: ancestors.a || tagLower === 'a',
        button: ancestors.button || tagLower === 'button',
      }
      visitSiblings(node.children, childLocals, nextAncestors)
      prevMeaningful = node
    }
  }

  visitSiblings(sfc.templateAst.children, new Set(), { a: false, button: false })
  return result
}
