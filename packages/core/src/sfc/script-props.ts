import type { CallExpression, ImportDeclaration, Node, Program, Statement } from 'oxc-parser'
import { FRAMEWORK_MACRO_SOURCES, getImportedSpecifierName } from '../macros.js'
import { VueStaticCompileError } from '../types.js'
import {
  collectFreeIdentifiersFromNode,
  getStringLiteralValue,
  isNonReferenceKeyPosition,
  offsetToLineCol,
  sliceNodeSource,
  walkRuntimeAst,
} from '../utils/ast.js'
import { evaluateStaticExpression } from '../utils/expr.js'
import { toCamelCase } from '../utils/html.js'
import { canSafelyEraseComponentRefs } from '../codegen/helpers/erasure/prove-safe.js'
import { buildSfcHygienePlan, type SfcHygienePlan } from '../codegen/helpers/hygiene/index.js'
import { computeShallowSafeSignalRefs } from '../codegen/helpers/props/index.js'
import type { ImportAssetMode } from '../compiler/assets/index.js'
import type { ParsedSfc } from './parse.js'
import type { AnalyzedScript } from './analyze-script.js'

export type { SfcHygienePlan }

export interface ComponentImportInfo {
  localName: string
  specifier: string
}

export interface StyleImportInfo {
  specifier: string
  statementIndex: number
}

export interface StaticDataImportInfo {
  specifier: string
  cleanSpecifier?: string
  assetMode?: ImportAssetMode
  bindings: Array<{
    localName: string
    importedName: string | 'default' | '*'
  }>
  statementIndex: number
}

export interface NpmImportInfo {
  specifier: string
  statementIndex: number
}

export interface LocalBrowserImportInfo {
  specifier: string
  statementIndex: number
}

export interface PropDefInfo {
  propName: string
  localName: string
  defaultExpr: string | null
}

export interface RefDefInfo {
  name: string
  initExpr: string
  statementIndex: number
}

export interface ComputedDefInfo {
  name: string
  getterExpr: string
  statementIndex: number
}

export interface TemplateRefDefInfo {
  name: string
  refKey: string
  statementIndex: number
}

export interface StaticConstInfo {
  name: string
  initExpr: string
  statementIndex: number
}

const JS_IDENTIFIER_RE = /^[A-Za-z_$][\w$]*$/

export function isTypeOnlyExport(stmt: Statement): boolean {
  if (stmt.type === 'ExportAllDeclaration') return stmt.exportKind === 'type'
  if (stmt.type !== 'ExportNamedDeclaration') return false
  if (stmt.exportKind === 'type') return true
  if (stmt.declaration) {
    const t = stmt.declaration.type
    return (
      t === 'TSInterfaceDeclaration' ||
      t === 'TSTypeAliasDeclaration' ||
      t === 'TSDeclareFunction' ||
      t === 'TSModuleDeclaration'
    )
  }
  return stmt.specifiers.length > 0 && stmt.specifiers.every((s) => s.exportKind === 'type')
}

export function appendResolvedTypeProps(
  propNames: readonly string[],
  out: PropDefInfo[],
  knownStaticNames: Set<string>,
): void {
  for (const name of propNames) {
    const localName = JS_IDENTIFIER_RE.test(name) ? name : toCamelCase(name)
    if (!out.some((p) => p.propName === name || p.propName === localName)) {
      out.push({ propName: name, localName, defaultExpr: null })
      knownStaticNames.add(localName)
    }
  }
}

export function extractDestructuredProps(
  id: Node,
  call: CallExpression,
  source: string,
  out: PropDefInfo[],
  knownStaticNames: Set<string>,
  sfc: ParsedSfc,
): void {
  if (id.type === 'ObjectPattern') {
    for (const prop of id.properties) {
      if (prop.type === 'RestElement') continue
      const propName =
        prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
      if (!propName) continue

      if (prop.value.type === 'Identifier') {
        out.push({ propName, localName: prop.value.name, defaultExpr: null })
        knownStaticNames.add(prop.value.name)
      } else if (prop.value.type === 'AssignmentPattern' && prop.value.left.type === 'Identifier') {
        out.push({
          propName,
          localName: prop.value.left.name,
          defaultExpr: sliceNodeSource(source, prop.value.right),
        })
        knownStaticNames.add(prop.value.left.name)
      }
    }
    return
  }

  if (id.type === 'Identifier') {
    const pos = offsetToLineCol(source, call.start)
    throw new VueStaticCompileError({
      code: 'INVALID_DEFINE_PROPS',
      message:
        "Destructure `defineProps` using Vue 3.5 syntax, e.g. `const { title = 'Default' } = defineProps<{ title?: string }>()`.",
      file: sfc.filePath,
      line: sfc.scriptLineOffset + pos.line,
      column: pos.column,
    })
  }
}

export function appendResolvedEmitEvents(emitEvents: readonly string[], out: string[]): void {
  for (const name of emitEvents) {
    if (name && !out.includes(name)) {
      out.push(name)
    }
  }
}

export function findReferencedIdentifiersInBrowserScript(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
): Set<string> {
  const refs = new Set<string>()
  if (!sfc.scriptAst) return refs

  const body = sfc.scriptAst.body
  for (const idx of analyzed.browserStatementIndices) {
    const stmt = body[idx]
    if (!stmt || stmt.type === 'ImportDeclaration') continue
    collectFreeIdentifiersFromNode(stmt, undefined, refs)
  }

  return refs
}

export function resolveStaticPropValues(
  analyzed: AnalyzedScript,
  passedProps: Record<string, unknown>,
  baseScope: Record<string, unknown>,
  file: string,
): Record<string, unknown> {
  const scope: Record<string, unknown> = { ...baseScope }
  for (const prop of analyzed.props) {
    const camelName = toCamelCase(prop.propName)
    if (Object.hasOwn(passedProps, prop.propName) && passedProps[prop.propName] !== undefined) {
      scope[prop.localName] = passedProps[prop.propName]
    } else if (Object.hasOwn(passedProps, camelName) && passedProps[camelName] !== undefined) {
      scope[prop.localName] = passedProps[camelName]
    } else if (prop.defaultExpr !== null) {
      scope[prop.localName] = evaluateStaticExpression(prop.defaultExpr, scope, file)
    } else {
      scope[prop.localName] = undefined
    }
  }
  return scope
}

const SIGNAL_TRIGGER_APIS = new Set(['effect', 'watch', 'watchEffect', 'isRef', 'unref', 'toValue'])

export function isComposableName(name: string): boolean {
  return /^use[A-Z]/.test(name) && name !== 'useTemplateRef' && name !== 'useId'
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

export function finalizeAnalyzedScript(
  sfc: ParsedSfc,
  result: AnalyzedScript,
  includedIndices?: ReadonlySet<number>,
): void {
  if (sfc.scriptAst) {
    detectSignalRuntimeUsage(sfc.scriptAst, result, includedIndices)
    if (!result.useSignalRuntime && !canSafelyEraseComponentRefs(sfc, result, includedIndices)) {
      result.useSignalRuntime = true
    }
    result.shallowSafeRefs = computeShallowSafeSignalRefs(sfc.scriptAst, result)
  }
  const hygiene = buildSfcHygienePlan(sfc, result.computeds.keys())
  result.hygiene = hygiene
  result.computedGetterMap = hygiene.computedGetterMap
}
