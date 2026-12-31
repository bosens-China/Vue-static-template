import type { Node } from 'oxc-parser'
import { isBindingIdentifierPosition } from '../../codegen/helpers/pruning/ast.js'
import { FRAMEWORK_MACRO_SOURCES, getImportedSpecifierName } from '../../macros.js'
import { VueStaticCompileError, type CompileDiagnostic } from '../../types.js'
import {
  analyzeAstScope,
  collectBindingNames,
  getStringLiteralValue,
  isNonReferenceKeyPosition,
  offsetToLineCol,
  unwrapTsExpr,
  walkScopedRuntimeAst,
} from '../../utils/ast.js'
import { toCamelCase } from '../../utils/html.js'
import {
  isDefineAsyncComponentCall,
  parseAsyncComponentStatement,
} from '../async-component/index.js'
import type { ParsedSfc } from '../parse.js'
import { resolveMacroTypes } from '../type-resolve/index.js'
import { VALID_PAGE_CONTEXT_KEYS, formatUnknownPagePropertyMessage } from './constants.js'

export interface VueComponentImportDecl {
  localName: string
  specifier: string
  start: number
}

export interface TemplateRefCallDecl {
  varName: string
  refKey: string
  start: number
}

export interface CheckableScriptBinding {
  name: string
  kind: 'ref' | 'computed' | 'function'
  start: number
  stmtIndex: number
}

export interface ScriptCheckInfo {
  declaredIdentifiers: Set<string>
  hasUnresolvedPropsType: boolean
  vueComponentImports: VueComponentImportDecl[]
  availableComponentNames: Set<string>
  usePageVars: Set<string>
  templateRefCalls: TemplateRefCallDecl[]
  checkableBindings: CheckableScriptBinding[]
  scriptRefsByName: Map<string, Set<number>>
}

function recordRef(map: Map<string, Set<number>>, name: string, stmtIndex: number): void {
  let set = map.get(name)
  if (!set) {
    set = new Set<number>()
    map.set(name, set)
  }
  set.add(stmtIndex)
}

export function extractScriptCheckInfo(
  sfc: ParsedSfc,
  onError: (diag: CompileDiagnostic) => void,
): ScriptCheckInfo {
  const info: ScriptCheckInfo = {
    declaredIdentifiers: new Set(),
    hasUnresolvedPropsType: false,
    vueComponentImports: [],
    availableComponentNames: new Set(),
    usePageVars: new Set(),
    templateRefCalls: [],
    checkableBindings: [],
    scriptRefsByName: new Map(),
  }

  if (!sfc.scriptAst || sfc.scriptContent === null) return info

  const source = sfc.scriptContent
  const lineOffset = sfc.scriptLineOffset
  const raiseScriptError = (code: string, message: string, node: Node): void => {
    const startOffset = 'start' in node && typeof node.start === 'number' ? node.start : 0
    const pos = offsetToLineCol(source, startOffset)
    const err = new VueStaticCompileError(
      {
        code,
        message,
        file: sfc.filePath,
        line: lineOffset + pos.line,
        column: pos.column,
      },
      sfc.source,
    )
    onError({ ...err.diagnostic, severity: 'error' })
  }

  let hasDefineProps = false

  sfc.scriptAst.body.forEach((stmt, stmtIndex) => {
    if (stmt.type === 'ImportDeclaration') {
      if (stmt.importKind === 'type') return
      const specSrc = stmt.source.value
      const isVueFile = specSrc.endsWith('.vue')
      const isFramework = specSrc === 'vue' || FRAMEWORK_MACRO_SOURCES.has(specSrc)

      for (const spec of stmt.specifiers) {
        if (spec.type === 'ImportSpecifier' && spec.importKind === 'type') continue
        const localName = spec.local.name
        info.declaredIdentifiers.add(localName)

        if (isVueFile) {
          const isDefault =
            spec.type === 'ImportDefaultSpecifier' ||
            (spec.type === 'ImportSpecifier' &&
              getImportedSpecifierName(spec.imported) === 'default')
          if (isDefault) {
            info.vueComponentImports.push({
              localName,
              specifier: specSrc,
              start: spec.start,
            })
            info.availableComponentNames.add(localName)
          }
        } else if (!isFramework && /^[A-Z]/.test(localName)) {
          // Allow PascalCase named/default imports (e.g. barrel component re-exports) in single-file checks.
          info.availableComponentNames.add(localName)
        }
      }
      return
    }

    if (stmt.type === 'ExpressionStatement') {
      const expr = unwrapTsExpr(stmt.expression)
      if (
        expr?.type === 'CallExpression' &&
        expr.callee.type === 'Identifier' &&
        expr.callee.name === 'defineProps'
      ) {
        hasDefineProps = true
      }
      return
    }

    if (stmt.type === 'VariableDeclaration') {
      const asyncComp = parseAsyncComponentStatement(stmt)
      if (asyncComp) {
        info.declaredIdentifiers.add(asyncComp.localName)
        info.vueComponentImports.push({
          localName: asyncComp.localName,
          specifier: asyncComp.specifier,
          start: stmt.declarations[0]!.id.start,
        })
        info.availableComponentNames.add(asyncComp.localName)
        return
      }
      for (const decl of stmt.declarations) {
        collectBindingNames(decl.id, info.declaredIdentifiers)
        if (decl.id.type === 'Identifier' && isDefineAsyncComponentCall(decl.init)) {
          // Record errored `defineAsyncComponent()` bindings so template checks do not emit a cascading UNIMPORTED_COMPONENT.
          info.availableComponentNames.add(decl.id.name)
          continue
        }
        const init = unwrapTsExpr(decl.init)

        if (init?.type === 'CallExpression' && init.callee.type === 'Identifier') {
          const calleeName = init.callee.name
          if (calleeName === 'defineProps') {
            hasDefineProps = true
          } else if (
            stmt.kind === 'const' &&
            stmt.declarations.length === 1 &&
            calleeName === 'usePage' &&
            init.arguments.length === 0
          ) {
            if (decl.id.type === 'Identifier') {
              info.usePageVars.add(decl.id.name)
            } else if (decl.id.type === 'ObjectPattern') {
              for (const prop of decl.id.properties) {
                if (prop.type === 'RestElement' || prop.computed) continue
                const propName =
                  prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
                if (propName && !VALID_PAGE_CONTEXT_KEYS.has(propName)) {
                  raiseScriptError(
                    'UNKNOWN_PAGE_PROPERTY',
                    formatUnknownPagePropertyMessage('usePage()', propName),
                    prop.key,
                  )
                }
              }
            }
          } else if (calleeName === 'useTemplateRef') {
            const refKey = getStringLiteralValue(init.arguments[0])
            if (refKey !== null) {
              info.templateRefCalls.push({
                varName: decl.id.type === 'Identifier' ? decl.id.name : '',
                refKey,
                start: init.start,
              })
            }
          } else if (
            stmt.declarations.length === 1 &&
            decl.id.type === 'Identifier' &&
            !decl.id.name.startsWith('_')
          ) {
            if (calleeName === 'ref' || calleeName === 'shallowRef') {
              info.checkableBindings.push({
                name: decl.id.name,
                kind: 'ref',
                start: decl.id.start,
                stmtIndex,
              })
            } else if (calleeName === 'computed') {
              info.checkableBindings.push({
                name: decl.id.name,
                kind: 'computed',
                start: decl.id.start,
                stmtIndex,
              })
            }
          }
        } else if (
          decl.id.type === 'Identifier' &&
          !decl.id.name.startsWith('_') &&
          (init?.type === 'ArrowFunctionExpression' || init?.type === 'FunctionExpression')
        ) {
          info.checkableBindings.push({
            name: decl.id.name,
            kind: 'function',
            start: decl.id.start,
            stmtIndex,
          })
        }
      }
      return
    }

    if (stmt.type === 'FunctionDeclaration' && stmt.id) {
      info.declaredIdentifiers.add(stmt.id.name)
      if (!stmt.id.name.startsWith('_')) {
        info.checkableBindings.push({
          name: stmt.id.name,
          kind: 'function',
          start: stmt.id.start,
          stmtIndex,
        })
      }
      return
    }

    if (stmt.type === 'ClassDeclaration' && stmt.id) {
      info.declaredIdentifiers.add(stmt.id.name)
      return
    }

    if (stmt.type === 'TSEnumDeclaration' && stmt.id) {
      info.declaredIdentifiers.add(stmt.id.name)
      return
    }

    if (stmt.type === 'ExportNamedDeclaration' && stmt.exportKind !== 'type' && stmt.declaration) {
      const decl = stmt.declaration
      if (decl.type === 'VariableDeclaration') {
        for (const d of decl.declarations) collectBindingNames(d.id, info.declaredIdentifiers)
      } else if (
        (decl.type === 'FunctionDeclaration' ||
          decl.type === 'ClassDeclaration' ||
          decl.type === 'TSEnumDeclaration') &&
        decl.id
      ) {
        info.declaredIdentifiers.add(decl.id.name)
      }
    }
  })

  if (hasDefineProps) {
    try {
      const resolved = resolveMacroTypes(sfc, null)
      for (const propName of resolved.propNames) {
        info.declaredIdentifiers.add(propName)
        const camel = toCamelCase(propName)
        if (camel) info.declaredIdentifiers.add(camel)
      }
    } catch {
      info.hasUnresolvedPropsType = true
    }
  }

  const analysis = analyzeAstScope(sfc.scriptAst)
  const rootScope = analysis.rootScope
  const isTopLevelUnshadowed = (
    name: string,
    scope: ReturnType<typeof analyzeAstScope>['rootScope'],
  ): boolean => {
    const owner = scope.find_owner(name)
    return owner === null || owner === rootScope
  }

  sfc.scriptAst.body.forEach((stmt, stmtIndex) => {
    if (stmt.type === 'ImportDeclaration') return
    walkScopedRuntimeAst(
      stmt,
      (node, parent, key, scope) => {
        if (node.type === 'Identifier') {
          if (
            !isNonReferenceKeyPosition(parent, key) &&
            !isBindingIdentifierPosition(parent, key) &&
            isTopLevelUnshadowed(node.name, scope)
          ) {
            recordRef(info.scriptRefsByName, node.name, stmtIndex)
          }
          return undefined
        }

        if (info.usePageVars.size === 0) return undefined

        if (node.type === 'MemberExpression') {
          const obj = unwrapTsExpr(node.object)
          if (
            obj?.type === 'Identifier' &&
            info.usePageVars.has(obj.name) &&
            isTopLevelUnshadowed(obj.name, scope)
          ) {
            const propName =
              !node.computed && node.property.type === 'Identifier'
                ? node.property.name
                : node.computed
                  ? getStringLiteralValue(node.property)
                  : null
            if (propName && !VALID_PAGE_CONTEXT_KEYS.has(propName)) {
              raiseScriptError(
                'UNKNOWN_PAGE_PROPERTY',
                formatUnknownPagePropertyMessage(obj.name, propName),
                node.property,
              )
            }
          }
          return undefined
        }

        if (node.type === 'VariableDeclarator' && node.id.type === 'ObjectPattern') {
          const initObj = unwrapTsExpr(node.init)
          if (
            initObj?.type === 'Identifier' &&
            info.usePageVars.has(initObj.name) &&
            isTopLevelUnshadowed(initObj.name, scope)
          ) {
            for (const prop of node.id.properties) {
              if (prop.type === 'RestElement' || prop.computed) continue
              const propName =
                prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
              if (propName && !VALID_PAGE_CONTEXT_KEYS.has(propName)) {
                raiseScriptError(
                  'UNKNOWN_PAGE_PROPERTY',
                  formatUnknownPagePropertyMessage(initObj.name, propName),
                  prop.key,
                )
              }
            }
          }
        }
        return undefined
      },
      analysis,
    )
  })

  return info
}
