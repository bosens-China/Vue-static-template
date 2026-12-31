import type { Node, Program } from 'oxc-parser'
import { isBindingIdentifierPosition } from '../../codegen/helpers/pruning/ast.js'
import { FRAMEWORK_MACRO_SOURCES } from '../../macros.js'
import {
  analyzeAstScope,
  collectBindingNames,
  getStringLiteralValue,
  isNonReferenceKeyPosition,
  parseJsExpression,
  unwrapTsExpr,
  walkScopedRuntimeAst,
} from '../../utils/ast.js'
import type { ScriptRaiseFn } from './early-checks.js'

export interface UsePageDestructuredKey {
  pageKey: string
  localName: string
}

/**
 * Validate a top-level `const <pattern> = usePage()` binding pattern.
 * Accepts a plain identifier (`const page = usePage()`) or a single-level
 * object destructuring pattern (`const { locale, rootPrefix: rp = './' } = usePage()`).
 */
export function isValidUsePagePattern(id: Node): boolean {
  if (id.type === 'Identifier') return true
  if (id.type !== 'ObjectPattern' || id.properties.length === 0) return false
  return id.properties.every((prop) => {
    if (prop.type !== 'Property' || prop.computed) return false
    const keyName = prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
    if (!keyName) return false
    if (prop.value.type === 'Identifier') return true
    if (prop.value.type === 'AssignmentPattern' && prop.value.left.type === 'Identifier') {
      return true
    }
    return false
  })
}

export function extractUsePageDestructuredKeys(id: Node): UsePageDestructuredKey[] | undefined {
  if (id.type !== 'ObjectPattern') return undefined
  const out: UsePageDestructuredKey[] = []
  for (const prop of id.properties) {
    if (prop.type !== 'Property' || prop.computed) continue
    const pageKey = prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
    if (!pageKey) continue
    const localName =
      prop.value.type === 'Identifier'
        ? prop.value.name
        : prop.value.type === 'AssignmentPattern' && prop.value.left.type === 'Identifier'
          ? prop.value.left.name
          : null
    if (localName) out.push({ pageKey, localName })
  }
  return out.length > 0 ? out : undefined
}

/**
 * Reject passing or aliasing `href.locale` as a value (or destructuring `const { locale } = href`)
 * when `href` refers to the framework macro (not a user-declared variable or prop).
 */
export function validateHrefLocaleUsageInScript(program: Program, raise: ScriptRaiseFn): void {
  let frameworkHrefImported = false
  for (const stmt of program.body) {
    if (stmt.type !== 'ImportDeclaration' || stmt.importKind === 'type') continue
    if (!FRAMEWORK_MACRO_SOURCES.has(stmt.source.value)) continue
    for (const spec of stmt.specifiers) {
      if (spec.type === 'ImportSpecifier' && spec.importKind !== 'type') {
        const imported =
          spec.imported.type === 'Identifier' ? spec.imported.name : spec.imported.value
        if (imported === 'href' && spec.local.name === 'href') {
          frameworkHrefImported = true
        }
      }
    }
  }

  const analysis = analyzeAstScope(program)
  const rootScope = analysis.rootScope
  const isMacroHref = (scope: ReturnType<typeof analyzeAstScope>['rootScope']): boolean => {
    const owner = scope.find_owner('href')
    return owner === null || (owner === rootScope && frameworkHrefImported)
  }

  for (const stmt of program.body) {
    if (stmt.type === 'ImportDeclaration') continue
    walkScopedRuntimeAst(
      stmt,
      (node, parent, key, scope) => {
        if (node.type === 'MemberExpression') {
          const obj = unwrapTsExpr(node.object)
          if (obj?.type !== 'Identifier' || obj.name !== 'href' || !isMacroHref(scope)) {
            return undefined
          }
          const propName =
            !node.computed && node.property.type === 'Identifier'
              ? node.property.name
              : node.computed
                ? getStringLiteralValue(node.property)
                : null
          if (propName !== 'locale') return undefined
          if (parent?.type === 'CallExpression' && key === 'callee') return undefined
          raise(
            'INVALID_HREF_USAGE',
            'Cannot pass or alias `href.locale` as a value; call it directly as `href.locale(locale, route, params?)`.',
            node,
          )
          return false
        }
        if (node.type === 'VariableDeclarator' && node.id.type === 'ObjectPattern') {
          const init = unwrapTsExpr(node.init)
          if (
            init?.type === 'Identifier' &&
            init.name === 'href' &&
            !isBindingIdentifierPosition(parent, key) &&
            !isNonReferenceKeyPosition(parent, key) &&
            isMacroHref(scope)
          ) {
            raise(
              'INVALID_HREF_USAGE',
              'Cannot destructure `href`; call `href(route, params?)` or `href.locale(locale, route, params?)` directly.',
              node.init!,
            )
          }
        }
        return undefined
      },
      analysis,
    )
  }
}

function typeNodeHasProp(
  node: Node | null | undefined,
  propName: string,
  localTypes: ReadonlyMap<string, Node>,
  seen: Set<string>,
): boolean {
  if (!node) return false
  if (node.type === 'TSParenthesizedType') {
    return typeNodeHasProp(node.typeAnnotation, propName, localTypes, seen)
  }
  if (node.type === 'TSTypeLiteral') {
    return node.members.some(
      (m) =>
        m.type === 'TSPropertySignature' &&
        !m.computed &&
        ((m.key.type === 'Identifier' && m.key.name === propName) ||
          getStringLiteralValue(m.key) === propName),
    )
  }
  if (node.type === 'TSInterfaceDeclaration') {
    if (
      node.body.body.some(
        (m) =>
          m.type === 'TSPropertySignature' &&
          !m.computed &&
          ((m.key.type === 'Identifier' && m.key.name === propName) ||
            getStringLiteralValue(m.key) === propName),
      )
    ) {
      return true
    }
    return node.extends.some((ext) => {
      if (ext.expression.type !== 'Identifier') return false
      const name = ext.expression.name
      if (seen.has(name)) return false
      seen.add(name)
      return typeNodeHasProp(localTypes.get(name), propName, localTypes, seen)
    })
  }
  if (node.type === 'TSIntersectionType' || node.type === 'TSUnionType') {
    return node.types.some((t) => typeNodeHasProp(t, propName, localTypes, seen))
  }
  if (node.type === 'TSTypeReference' && node.typeName.type === 'Identifier') {
    const refName = node.typeName.name
    if (refName === 'Partial' || refName === 'Required' || refName === 'Readonly') {
      return typeNodeHasProp(node.typeArguments?.params[0], propName, localTypes, seen)
    }
    if (seen.has(refName)) return false
    seen.add(refName)
    return typeNodeHasProp(localTypes.get(refName), propName, localTypes, seen)
  }
  return false
}

export function scanScriptTemplateValidationInfo(program: Program | null | undefined): {
  emitVarName: string | null
  hrefShadowedInScript: boolean
} {
  let emitVarName: string | null = null
  let hrefShadowedInScript = false
  if (!program) return { emitVarName, hrefShadowedInScript }

  const localTypes = new Map<string, Node>()
  for (const stmt of program.body) {
    if (stmt.type === 'TSInterfaceDeclaration') {
      localTypes.set(stmt.id.name, stmt)
    } else if (stmt.type === 'TSTypeAliasDeclaration') {
      localTypes.set(stmt.id.name, stmt.typeAnnotation)
    }
  }

  for (const stmt of program.body) {
    if (
      stmt.type === 'ImportDeclaration' &&
      stmt.importKind !== 'type' &&
      !FRAMEWORK_MACRO_SOURCES.has(stmt.source.value) &&
      stmt.specifiers.some(
        (s) =>
          !(s.type === 'ImportSpecifier' && s.importKind === 'type') && s.local.name === 'href',
      )
    ) {
      hrefShadowedInScript = true
    }
    if (
      (stmt.type === 'FunctionDeclaration' || stmt.type === 'ClassDeclaration') &&
      stmt.id?.name === 'href'
    ) {
      hrefShadowedInScript = true
    }
    if (
      stmt.type === 'ExpressionStatement' &&
      stmt.expression.type === 'CallExpression' &&
      stmt.expression.callee.type === 'Identifier' &&
      stmt.expression.callee.name === 'defineProps' &&
      typeNodeHasProp(stmt.expression.typeArguments?.params[0], 'href', localTypes, new Set())
    ) {
      hrefShadowedInScript = true
    }
    if (stmt.type === 'VariableDeclaration') {
      for (const decl of stmt.declarations) {
        if (collectBindingNames(decl.id).has('href')) hrefShadowedInScript = true
        if (
          decl.init?.type === 'CallExpression' &&
          decl.init.callee.type === 'Identifier' &&
          decl.init.callee.name === 'defineProps' &&
          typeNodeHasProp(decl.init.typeArguments?.params[0], 'href', localTypes, new Set())
        ) {
          hrefShadowedInScript = true
        }
      }
      if (
        stmt.declarations.length === 1 &&
        stmt.declarations[0]!.id.type === 'Identifier' &&
        stmt.declarations[0]!.init?.type === 'CallExpression' &&
        stmt.declarations[0]!.init.callee.type === 'Identifier' &&
        stmt.declarations[0]!.init.callee.name === 'defineEmits'
      ) {
        emitVarName = stmt.declarations[0]!.id.name
      }
    }
  }
  return { emitVarName, hrefShadowedInScript }
}

export function findDisallowedHrefLocaleValueInExpr(
  rawExpr: string,
  localVars: ReadonlySet<string>,
  hrefShadowedInScript: boolean,
): boolean {
  if (hrefShadowedInScript || !rawExpr.includes('href') || !rawExpr.includes('locale')) {
    return false
  }
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(rawExpr)
  } catch {
    return false
  }
  let found = false
  const analysis = analyzeAstScope(parsed.expr)
  walkScopedRuntimeAst(
    parsed.expr,
    (node, parent, key, scope) => {
      if (found || node.type !== 'MemberExpression') return false
      const obj = unwrapTsExpr(node.object)
      if (
        obj?.type !== 'Identifier' ||
        obj.name !== 'href' ||
        localVars.has('href') ||
        scope.find_owner('href') !== null
      ) {
        return undefined
      }
      const propName =
        !node.computed && node.property.type === 'Identifier'
          ? node.property.name
          : node.computed
            ? getStringLiteralValue(node.property)
            : null
      if (propName === 'locale' && !(parent?.type === 'CallExpression' && key === 'callee')) {
        found = true
        return false
      }
      return undefined
    },
    analysis,
  )
  return found
}
