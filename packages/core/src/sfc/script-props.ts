import type { CallExpression, ImportDeclaration, Node, Program, Statement } from 'oxc-parser'
import { FRAMEWORK_MACRO_SOURCES, getImportedSpecifierName } from '../macros.js'
import { VueStaticCompileError, type PageMeta } from '../types.js'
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
import type { ImportAssetMode } from '../compiler/assets/index.js'
import type { ParsedSfc } from './parse.js'
import type { AnalyzedScript } from './analyze-script.js'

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
    if (prop.propName in passedProps && passedProps[prop.propName] !== undefined) {
      scope[prop.localName] = passedProps[prop.propName]
    } else if (camelName in passedProps && passedProps[camelName] !== undefined) {
      scope[prop.localName] = passedProps[camelName]
    } else if (prop.defaultExpr !== null) {
      scope[prop.localName] = evaluateStaticExpression(prop.defaultExpr, scope, file)
    } else {
      scope[prop.localName] = undefined
    }
  }
  return scope
}

export function extractPageMeta(call: CallExpression): PageMeta | undefined {
  const arg = call.arguments[0]
  if (!arg || arg.type !== 'ObjectExpression') return undefined

  const metaObj: PageMeta = {}
  for (const prop of arg.properties) {
    if (prop.type !== 'Property' || prop.computed) continue
    const key = prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
    if (!key) continue

    if (key === 'meta' && prop.value.type === 'ObjectExpression') {
      const extra: Record<string, string> = {}
      for (const mp of prop.value.properties) {
        if (mp.type !== 'Property' || mp.computed) continue
        const mk = mp.key.type === 'Identifier' ? mp.key.name : getStringLiteralValue(mp.key)
        const mv = getStringLiteralValue(mp.value)
        if (mk && mv !== null) extra[mk] = mv
      }
      metaObj.meta = extra
    } else {
      const val = getStringLiteralValue(prop.value)
      if (val !== null) {
        if (key === 'title') metaObj.title = val
        else if (key === 'description') metaObj.description = val
        else if (key === 'lang') metaObj.lang = val
      }
    }
  }
  return metaObj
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
  const importedSignalApis = new Set<string>()

  for (const stmt of ast.body) {
    if (stmt.type === 'ImportDeclaration' && stmt.importKind !== 'type') {
      const src = stmt.source.value
      if (src === 'vue' || FRAMEWORK_MACRO_SOURCES.has(src)) {
        for (const spec of stmt.specifiers) {
          if (spec.type === 'ImportSpecifier' && spec.importKind !== 'type') {
            const name = getImportedSpecifierName(spec.imported)
            if (SIGNAL_TRIGGER_APIS.has(name)) importedSignalApis.add(spec.local.name)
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
          const name = node.callee.name
          if (isComposableName(name)) {
            result.useSignalRuntime = true
          } else if (SIGNAL_TRIGGER_APIS.has(name)) {
            result.useSignalRuntime = true
            result.usedReactivityApis.add(name)
          } else if (name === 'ref' || name === 'computed') {
            result.usedReactivityApis.add(name)
            if (!topLevelRefCompStarts.has(node.start)) {
              result.useSignalRuntime = true
            }
          }
        } else if (node.type === 'Identifier' && importedSignalApis.has(node.name)) {
          result.useSignalRuntime = true
          result.usedReactivityApis.add(node.name)
        }
        return undefined
      },
    })
  })
}
