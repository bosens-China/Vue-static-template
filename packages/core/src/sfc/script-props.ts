import {
  type CallExpression,
  type Expression,
  type ImportDeclaration,
  type Node,
  type Statement,
} from 'oxc-parser'
import { VueStaticCompileError } from '../types.js'
import {
  collectFreeIdentifiersFromNode,
  getStringLiteralValue,
  offsetToLineCol,
  sliceNodeSource,
  unwrapTsExpr,
  walkRuntimeAst,
} from '../utils/ast.js'
import { evaluateStaticExpression } from '../utils/expr.js'
import { toCamelCase } from '../utils/html.js'
import { canSafelyEraseComponentRefs } from '../codegen/helpers/erasure/prove-safe.js'
import { buildSfcHygienePlan, type SfcHygienePlan } from '../codegen/helpers/hygiene/index.js'
import { computeShallowSafeSignalRefs } from '../codegen/helpers/props/index.js'
import { collectConditionalTemplateRefKeys } from '../codegen/helpers/template-ref/index.js'
import type { ImportAssetMode } from '../compiler/assets/index.js'
import type { ParsedSfc } from './parse.js'
import type { AnalyzedScript } from './analyze-script.js'
import { detectSignalRuntimeUsage } from './macro-decl/signal-detect.js'

export { detectSignalRuntimeUsage }

export type { SfcHygienePlan }

export interface ComponentImportInfo {
  localName: string
  specifier: string
  resolvedPath?: string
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
  shallow?: boolean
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
  dynamic?: boolean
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

export function isComposableName(name: string): boolean {
  return (
    /^use[A-Z]/.test(name) && name !== 'useTemplateRef' && name !== 'useId' && name !== 'usePage'
  )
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

export function tryRecordReactiveMacroDecl(params: {
  init: CallExpression
  declId: Node
  source: string
  statementIndex: number
  sfc: ParsedSfc
  result: AnalyzedScript
  knownStaticNames: Set<string>
}): boolean {
  const { init, declId, source, statementIndex, sfc, result, knownStaticNames } = params
  if (init.callee.type !== 'Identifier' || declId.type !== 'Identifier') return false
  const name = init.callee.name
  const throwMacro = (code: string, message: string): never => {
    const pos = offsetToLineCol(source, init.start)
    throw new VueStaticCompileError(
      {
        code,
        message,
        file: sfc.filePath,
        line: sfc.scriptLineOffset + pos.line,
        column: pos.column,
      },
      sfc.source,
    )
  }
  if (name === 'useId') {
    result.useIdVars.push({ name: declId.name, statementIndex })
    knownStaticNames.add(declId.name)
    return true
  }
  if (name === 'ref' || name === 'shallowRef') {
    const arg = init.arguments[0]
    const isShallow = name === 'shallowRef'
    result.refs.set(declId.name, {
      name: declId.name,
      initExpr: arg ? sliceNodeSource(source, arg) : 'undefined',
      statementIndex,
      ...(isShallow ? { shallow: true } : {}),
    })
    if (isShallow) {
      result.useSignalRuntime = true
      result.usedReactivityApis.add('shallowRef')
    }
    result.reactiveVarNames.add(declId.name)
    result.browserStatementIndices.add(statementIndex)
    return true
  }
  if (name === 'computed') {
    const arg = init.arguments[0]
    if (!arg) {
      throwMacro(
        'INVALID_COMPUTED',
        '`computed()` requires a getter function, e.g. `computed(() => count.value * 2)`.',
      )
    }
    result.computeds.set(declId.name, {
      name: declId.name,
      getterExpr: sliceNodeSource(source, arg!),
      statementIndex,
    })
    result.reactiveVarNames.add(declId.name)
    result.browserStatementIndices.add(statementIndex)
    return true
  }
  if (name === 'useTemplateRef') {
    const refKey = getStringLiteralValue(init.arguments[0])
    if (refKey === null) {
      throwMacro(
        'INVALID_TEMPLATE_REF',
        "`useTemplateRef()` requires a static string literal, e.g. `useTemplateRef('box')`.",
      )
    }
    result.templateRefs.set(declId.name, { name: declId.name, refKey: refKey!, statementIndex })
    result.browserStatementIndices.add(statementIndex)
    return true
  }
  return false
}

export function finalizeAnalyzedScript(
  sfc: ParsedSfc,
  result: AnalyzedScript,
  includedIndices?: ReadonlySet<number>,
): void {
  if (result.templateRefs.size > 0 && sfc.templateAst) {
    const dynamicKeys = collectConditionalTemplateRefKeys(sfc.templateAst)
    if (dynamicKeys.size > 0) {
      for (const tplRef of result.templateRefs.values()) {
        if (dynamicKeys.has(tplRef.refKey)) tplRef.dynamic = true
      }
    }
  }
  if (sfc.scriptAst) {
    detectSignalRuntimeUsage(sfc.scriptAst, result, includedIndices)
    if (!result.useSignalRuntime && !canSafelyEraseComponentRefs(sfc, result, includedIndices)) {
      result.useSignalRuntime = true
    }
    result.shallowSafeRefs = computeShallowSafeSignalRefs(sfc.scriptAst, result)
  }
  const hygiene = buildSfcHygienePlan(sfc, result.computeds.keys(), result)
  result.hygiene = hygiene
  result.computedGetterMap = hygiene.computedGetterMap
}
