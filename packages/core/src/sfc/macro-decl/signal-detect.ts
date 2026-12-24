import type { Expression, ImportDeclaration, Node, Program, Statement } from 'oxc-parser'
import { FRAMEWORK_MACRO_SOURCES, getImportedSpecifierName } from '../../macros.js'
import {
  collectBindingNames,
  collectFreeIdentifiersFromNode,
  isNonReferenceKeyPosition,
  unwrapTsExpr,
  walkRuntimeAst,
} from '../../utils/ast.js'
import type { VariableDeclaration } from 'oxc-parser'
import type { AnalyzedScript } from '../analyze-script.js'

export function isComposableName(name: string): boolean {
  return (
    /^use[A-Z]/.test(name) &&
    name !== 'useTemplateRef' &&
    name !== 'useId' &&
    name !== 'usePage' &&
    name !== 'useModel'
  )
}

export function getComposableCallName(node: Node | null | undefined): string | null {
  const unwrapped = unwrapTsExpr(node as Expression | null | undefined)
  if (!unwrapped || unwrapped.type !== 'CallExpression') return null
  if (unwrapped.callee.type === 'Identifier' && isComposableName(unwrapped.callee.name)) {
    return unwrapped.callee.name
  }
  if (
    unwrapped.callee.type === 'MemberExpression' &&
    !unwrapped.callee.computed &&
    unwrapped.callee.property.type === 'Identifier' &&
    isComposableName(unwrapped.callee.property.name)
  ) {
    return unwrapped.callee.property.name
  }
  return null
}

export function hasComposableSpecifier(stmt: ImportDeclaration): boolean {
  for (const s of stmt.specifiers) {
    if (s.type === 'ImportDefaultSpecifier' && isComposableName(s.local.name)) return true
    if (s.type === 'ImportSpecifier' && s.importKind !== 'type') {
      const imported = s.imported.type === 'Identifier' ? s.imported.name : s.imported.value
      if (isComposableName(imported) || isComposableName(s.local.name)) return true
    }
  }
  return false
}

export function collectComposableNamespaceOwners(body: readonly Statement[]): Set<string> {
  const owners = new Set<string>()
  for (const stmt of body) {
    if (stmt.type === 'ImportDeclaration') continue
    walkRuntimeAst(stmt, {
      enter(node) {
        if (
          node.type === 'CallExpression' &&
          node.callee.type === 'MemberExpression' &&
          !node.callee.computed &&
          node.callee.property.type === 'Identifier' &&
          isComposableName(node.callee.property.name)
        ) {
          let base: Node = node.callee.object
          while (base.type === 'MemberExpression' && !base.computed) base = base.object
          if (base.type === 'Identifier') owners.add(base.name)
        }
        return undefined
      },
    })
  }
  return owners
}

export function hasComposableImportBinding(
  stmt: ImportDeclaration,
  composableOwners: ReadonlySet<string>,
): boolean {
  if (hasComposableSpecifier(stmt)) return true
  if (composableOwners.size === 0) return false
  for (const s of stmt.specifiers) {
    if (s.type === 'ImportSpecifier' && s.importKind === 'type') continue
    if (composableOwners.has(s.local.name)) return true
  }
  return false
}

const SIGNAL_TRIGGER_APIS = new Set([
  'effect',
  'nextTick',
  'shallowRef',
  'watch',
  'watchEffect',
  'onWatcherCleanup',
  'isRef',
  'unref',
  'toValue',
])

export function detectSignalRuntimeUsage(
  ast: Program,
  result: AnalyzedScript,
  includedIndices?: ReadonlySet<number>,
): void {
  const topLevelRefCompStarts = new Set<number>()
  const importedSignalApis = new Map<string, string>()

  for (const stmt of ast.body) {
    if (stmt.type === 'ImportDeclaration' && stmt.importKind !== 'type') {
      const src = stmt.source.value
      if (FRAMEWORK_MACRO_SOURCES.has(src)) {
        for (const spec of stmt.specifiers) {
          if (spec.type === 'ImportSpecifier' && spec.importKind !== 'type') {
            const name = getImportedSpecifierName(spec.imported)
            if (SIGNAL_TRIGGER_APIS.has(name) || name === 'ref' || name === 'computed') {
              importedSignalApis.set(spec.local.name, name)
            }
          }
        }
      }
      continue
    }
    if (stmt.type === 'VariableDeclaration' && stmt.declarations.length === 1) {
      const decl = stmt.declarations[0]!
      if (
        decl.id.type === 'Identifier' &&
        decl.init?.type === 'CallExpression' &&
        decl.init.callee.type === 'Identifier' &&
        (decl.init.callee.name === 'ref' || decl.init.callee.name === 'computed')
      ) {
        topLevelRefCompStarts.add(decl.init.start)
      }
    }
  }

  ast.body.forEach((stmt, index) => {
    if (includedIndices && !includedIndices.has(index)) return
    if (stmt.type === 'ImportDeclaration') return
    walkRuntimeAst(stmt, {
      enter(node, parent, key) {
        if (node.type === 'ImportDeclaration' || isNonReferenceKeyPosition(parent, key)) {
          return false
        }
        if (node.type === 'CallExpression' && node.callee.type === 'Identifier') {
          const localName = node.callee.name
          const canonical = importedSignalApis.get(localName) ?? localName
          if (isComposableName(localName)) {
            result.useSignalRuntime = true
          } else if (SIGNAL_TRIGGER_APIS.has(canonical)) {
            result.useSignalRuntime = true
            result.usedReactivityApis.add(canonical)
          } else if (canonical === 'ref' || canonical === 'computed') {
            result.usedReactivityApis.add(canonical)
            if (!topLevelRefCompStarts.has(node.start)) {
              result.useSignalRuntime = true
            }
          }
        } else if (getComposableCallName(node)) {
          result.useSignalRuntime = true
        } else if (node.type === 'Identifier') {
          const canonical = importedSignalApis.get(node.name)
          if (canonical && SIGNAL_TRIGGER_APIS.has(canonical)) {
            result.useSignalRuntime = true
            result.usedReactivityApis.add(canonical)
          }
        }
        return undefined
      },
    })
  })
}

export function classifyDerivedReactiveDecl(
  stmt: VariableDeclaration,
  result: AnalyzedScript,
): boolean {
  let allClassified = stmt.declarations.length > 0
  for (const decl of stmt.declarations) {
    const init = unwrapTsExpr(decl.init)
    if (!init || init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression') {
      if (stmt.kind !== 'const' && decl.id.type === 'Identifier') {
        result.reactiveVarNames.add(decl.id.name)
      }
      allClassified = false
      continue
    }
    const freeIds = collectFreeIdentifiersFromNode(init)
    let fromComposable = false
    let fromReactive = false
    for (const id of freeIds) {
      if (result.composableBindings.has(id)) {
        fromComposable = true
        fromReactive = true
        break
      }
      if (result.reactiveVarNames.has(id)) {
        fromReactive = true
      }
    }
    if (fromComposable || fromReactive) {
      const boundNames = new Set<string>()
      collectBindingNames(decl.id, boundNames)
      const isConst = stmt.kind === 'const'
      for (const name of boundNames) {
        result.reactiveVarNames.add(name)
        if (!isConst) continue
        if (fromComposable) result.composableBindings.add(name)
        else result.derivedReactiveVars.add(name)
      }
      if (isConst && fromComposable && decl.id.type === 'Identifier') {
        result.composableObjectVars.add(decl.id.name)
      }
    } else {
      if (stmt.kind !== 'const' && decl.id.type === 'Identifier') {
        result.reactiveVarNames.add(decl.id.name)
      }
      allClassified = false
    }
  }
  return allClassified
}
