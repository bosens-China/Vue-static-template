import type { Program } from 'oxc-parser'
import { FRAMEWORK_MACRO_SOURCES, getImportedSpecifierName } from '../../macros.js'
import { isNonReferenceKeyPosition, walkRuntimeAst } from '../../utils/ast.js'
import type { AnalyzedScript } from '../analyze-script.js'
import { getComposableCallName, isComposableName } from '../script-props.js'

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
