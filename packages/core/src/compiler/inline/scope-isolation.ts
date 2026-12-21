import type { Node } from 'oxc-parser'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { ParsedSfc, TemplateElementNode } from '../../sfc/parse.js'
import type { ComponentIdentity } from '../../types.js'
import { extractFreeIdentifiers, parseJsExpression, walkAst } from '../../utils/ast.js'
import { applyPatches } from '../../utils/expr.js'
import { loadImportedStyles } from '../assets/index.js'
import type { CompilePageContext } from '../context.js'
import { normalizeIdentityPath } from '../variants/identity-registry.js'
import type { InlineAstRewriteContext } from './expr-rewrite.js'

export function collectCapturedParentIds(ctx: InlineAstRewriteContext): Set<string> {
  const ids = new Set<string>()
  for (const expr of ctx.exprMap.values()) {
    for (const id of extractFreeIdentifiers(expr)) ids.add(id)
  }
  for (const expr of ctx.emitHandlers.values()) {
    for (const id of extractFreeIdentifiers(expr)) ids.add(id)
  }
  return ids
}

export function renamePatternBindings(
  pattern: string,
  renameMap: ReadonlyMap<string, string>,
): string {
  if (renameMap.size === 0) return pattern
  const trimmed = pattern.trim()
  if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) return renameMap.get(trimmed) ?? pattern
  try {
    const wrapped = `(${pattern}) => 0`
    const parsed = parseJsExpression(wrapped)
    if (parsed.expr.type !== 'ArrowFunctionExpression') return pattern
    const shift = parsed.offsetShift + 1
    const patches: Array<{ start: number; end: number; replacement: string }> = []
    const walkPattern = (node: Node): void => {
      if (node.type === 'Identifier') {
        const next = renameMap.get(node.name)
        if (next)
          patches.push({ start: node.start - shift, end: node.end - shift, replacement: next })
      } else if (node.type === 'AssignmentPattern') {
        walkPattern(node.left)
      } else if (node.type === 'RestElement') {
        walkPattern(node.argument)
      } else if (node.type === 'ArrayPattern') {
        for (const el of node.elements) if (el) walkPattern(el)
      } else if (node.type === 'ObjectPattern') {
        for (const prop of node.properties) {
          if (prop.type === 'RestElement') walkPattern(prop.argument)
          else if (prop.shorthand && prop.value.type === 'Identifier') {
            const next = renameMap.get(prop.value.name)
            if (next) {
              patches.push({
                start: prop.start - shift,
                end: prop.end - shift,
                replacement: `${prop.value.name}: ${next}`,
              })
            }
          } else walkPattern(prop.value)
        }
      } else {
        walkAst(node, () => false)
      }
    }
    for (const p of parsed.expr.params) walkPattern(p)
    return applyPatches(pattern, patches)
  } catch {
    return pattern
  }
}

export interface ActiveStyleLayer {
  imported: string[]
  components: string[]
}

const ISOLATED_INLINED_SYM = Symbol('vue-static:isolated-inlined')
export const ACTIVE_STYLE_LAYERS = new WeakMap<CompilePageContext, ActiveStyleLayer>()

type IsolatedTaggedElement = TemplateElementNode & {
  [ISOLATED_INLINED_SYM]?: true
}

export function markIsolatedInlinedElement(el: TemplateElementNode): void {
  ;(el as IsolatedTaggedElement)[ISOLATED_INLINED_SYM] = true
}

export function isIsolatedInlinedElement(el: TemplateElementNode): boolean {
  return Boolean((el as IsolatedTaggedElement)[ISOLATED_INLINED_SYM])
}

export function registerComponentImportedStyles(
  ctx: CompilePageContext,
  filePath: string,
  analyzed: AnalyzedScript,
): void {
  loadImportedStyles(ctx, analyzed, filePath)
  const activeLayer = ACTIVE_STYLE_LAYERS.get(ctx)
  if (activeLayer && analyzed.styleImports.length > 0 && ctx.resolver) {
    for (const imp of analyzed.styleImports) {
      const resolved = ctx.resolver.resolveImport(imp.specifier, filePath)
      const norm = resolved ? normalizeIdentityPath(resolved) : undefined
      for (const [key, asset] of ctx.importedStyles) {
        if (norm && asset.sourceFile && normalizeIdentityPath(asset.sourceFile) === norm) {
          if (!activeLayer.imported.includes(key)) activeLayer.imported.push(key)
          break
        }
      }
    }
  }
}

export function registerChildComponentCss(
  ctx: CompilePageContext,
  filePath: string,
  sfc: ParsedSfc,
  identity: ComponentIdentity,
  isRoot: boolean,
  inlineSource?: string,
) {
  const compiled = ctx.compileComponentStyles(
    filePath,
    sfc.styles,
    identity.scopeAttr,
    inlineSource,
  )
  if (!isRoot && compiled.css.trim()) {
    if (!ctx.componentStyles.has(identity.kebabName)) {
      const fileName = `assets/css/components/${identity.kebabName}.css`
      const baseKebab = identity.baseKebabName ?? identity.kebabName
      ctx.componentStyles.set(identity.kebabName, {
        fileName,
        code: compiled.css,
        sourceFile: filePath,
        baseFileName: `assets/css/components/${baseKebab}.css`,
      })
    }
    const activeLayer = ACTIVE_STYLE_LAYERS.get(ctx)
    if (activeLayer && !activeLayer.components.includes(identity.kebabName)) {
      activeLayer.components.push(identity.kebabName)
    }
  }
  return compiled
}
