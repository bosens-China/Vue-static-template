import { tryClassifySpecialSfcImport } from '../compiler/assets/index.js'
import { FRAMEWORK_MACRO_SOURCES, hasRuntimeImportSpecifier } from '../macros.js'
import type { StaticDataResolver } from '../types.js'
import { collectBindingNames, sliceNodeSource, unwrapTsExpr } from '../utils/ast.js'
import { isPureStaticExpression } from '../utils/expr.js'
import { tryRecordAsyncComponentDecl } from './async-component/index.js'
import { applyBarrelComponentUnwrap } from './barrel/unwrap.js'
import type { ParsedSfc } from './parse.js'
import {
  appendResolvedEmitEvents,
  appendResolvedTypeProps,
  classifyDerivedReactiveDecl,
  collectComposableNamespaceOwners,
  createEmptyAnalyzedScript,
  extractDestructuredProps,
  finalizeAnalyzedScript,
  getComposableCallName,
  hasComposableImportBinding,
  isTypeOnlyExport,
  tryRecordReactiveMacroDecl,
  type ComponentImportInfo,
  type ComputedDefInfo,
  type LocalBrowserImportInfo,
  type NpmImportInfo,
  type PropDefInfo,
  type RefDefInfo,
  type SfcHygienePlan,
  type StaticConstInfo,
  type StaticDataImportInfo,
  type StyleImportInfo,
  type TemplateRefDefInfo,
} from './script-props.js'
import { extractPageMetaExprs, type PageMetaExprMap } from './page-meta/index.js'
import {
  recordBrowserStatementOrigin,
  type NonStaticBindingOrigin,
} from './macro-decl/static-origin.js'
import { resolveMacroTypes, type ResolvedMacroTypes } from './type-resolve/index.js'
import type { ModelDefInfo } from './macro-decl/define-model.js'
import {
  extractUsePageDestructuredKeys,
  isValidUsePagePattern,
  type UsePageDestructuredKey,
} from './macro-decl/page-href-checks.js'

export type { ModelDefInfo } from './macro-decl/define-model.js'
export type { NonStaticBindingOrigin } from './macro-decl/static-origin.js'
export type { UsePageDestructuredKey } from './macro-decl/page-href-checks.js'

export {
  findReferencedIdentifiersInBrowserScript,
  isComposableName,
  resolveStaticPropValues,
  type ComponentImportInfo,
  type ComputedDefInfo,
  type LocalBrowserImportInfo,
  type NpmImportInfo,
  type PropDefInfo,
  type RefDefInfo,
  type StaticConstInfo,
  type StaticDataImportInfo,
  type StyleImportInfo,
  type TemplateRefDefInfo,
} from './script-props.js'

export interface AnalyzedScript {
  componentImports: Map<string, ComponentImportInfo>
  styleImports: StyleImportInfo[]
  staticDataImports: StaticDataImportInfo[]
  npmImports: NpmImportInfo[]
  localBrowserImports: LocalBrowserImportInfo[]
  props: PropDefInfo[]
  propsStatementIndex: number | null
  models: Map<string, ModelDefInfo>
  emitVarName: string | null
  emitEvents: string[]
  emitsStatementIndex: number | null
  slotsStatementIndex: number | null
  pageMetaExprs: PageMetaExprMap | undefined
  useIdVars: Array<{ name: string; statementIndex: number }>
  usePageDecls: Array<{
    patternSrc: string
    boundNames: string[]
    destructuredKeys?: readonly UsePageDestructuredKey[]
    statementIndex: number
  }>
  usesHref: boolean
  refs: Map<string, RefDefInfo>
  computeds: Map<string, ComputedDefInfo>
  templateRefs: Map<string, TemplateRefDefInfo>
  composableBindings: Set<string>
  composableObjectVars: Set<string>
  derivedReactiveVars: Set<string>
  staticConsts: StaticConstInfo[]
  nonStaticBindings: Map<string, NonStaticBindingOrigin>
  browserStatementIndices: Set<number>
  reactiveVarNames: Set<string>
  reactivePropNames: Set<string>
  hasTopLevelBrowserLogic: boolean
  useSignalRuntime: boolean
  usedReactivityApis: Set<string>
  typeDependencyFiles: string[]
  hygiene?: SfcHygienePlan
  computedGetterMap?: ReadonlyMap<string, string>
  sharedObjectStaticNames?: ReadonlySet<string>
  excludedLocaleStaticNames?: ReadonlySet<string>
  shallowSafeRefs?: ReadonlySet<string>
  probedComposableValues?: ReadonlyMap<string, unknown>
}

const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/

export function isBareNpmSpecifier(specifier: string): boolean {
  return !/^(?:\.|\/|@\/|virtual:)/.test(specifier)
}

export function analyzeScript(
  sfc: ParsedSfc,
  resolver?: StaticDataResolver | null,
): AnalyzedScript {
  const result = createEmptyAnalyzedScript()

  if (!sfc.scriptAst || sfc.scriptContent === null) {
    finalizeAnalyzedScript(sfc, result)
    return result
  }
  const source = sfc.scriptContent
  const body = sfc.scriptAst.body
  const composableOwners = collectComposableNamespaceOwners(body)
  const knownStaticNames = new Set<string>()
  const localFunctions = new Set<string>()
  let resolvedMacroTypes: ResolvedMacroTypes | null = null
  const getMacroTypes = (): ResolvedMacroTypes => {
    if (!resolvedMacroTypes) {
      resolvedMacroTypes = resolveMacroTypes(sfc, resolver)
      for (const dep of resolvedMacroTypes.typeDependencies) {
        if (!result.typeDependencyFiles.includes(dep)) result.typeDependencyFiles.push(dep)
      }
    }
    return resolvedMacroTypes
  }

  body.forEach((stmt, index) => {
    if (stmt.type === 'ImportDeclaration') {
      if (
        stmt.type === 'ImportDeclaration' &&
        (stmt.importKind === 'type' ||
          (stmt.specifiers.length > 0 &&
            stmt.specifiers.every((s) => s.type === 'ImportSpecifier' && s.importKind === 'type')))
      ) {
        return
      }
      const spec = stmt.source.value
      if (
        tryClassifySpecialSfcImport({
          stmt,
          statementIndex: index,
          source,
          filePath: sfc.filePath,
          scriptLineOffset: sfc.scriptLineOffset,
          result,
          knownStaticNames,
        })
      ) {
        return
      }

      const isBare = isBareNpmSpecifier(spec)
      const resolvedTarget =
        !spec.endsWith('.vue') && isBare && resolver && !FRAMEWORK_MACRO_SOURCES.has(spec)
          ? resolver.resolveImport(spec, sfc.filePath)
          : null
      const isNodeModulesTarget = Boolean(resolvedTarget && NODE_MODULES_RE.test(resolvedTarget))
      const localPath = resolvedTarget && !isNodeModulesTarget ? resolvedTarget : null

      if (spec.endsWith('.vue') || resolvedTarget?.endsWith('.vue')) {
        for (const s of stmt.specifiers) {
          if (s.type === 'ImportDefaultSpecifier') {
            result.componentImports.set(s.local.name, { localName: s.local.name, specifier: spec })
          }
        }
        return
      }
      const barrelUnwrap = FRAMEWORK_MACRO_SOURCES.has(spec)
        ? null
        : applyBarrelComponentUnwrap(stmt, sfc.filePath, resolvedTarget, resolver, result)
      if (barrelUnwrap?.allRuntimeSpecifiersUnwrapped) return
      const isComposableImp = hasComposableImportBinding(stmt, composableOwners)
      const canUseResolvedStaticData =
        Boolean(localPath) ||
        (isNodeModulesTarget && stmt.specifiers.length > 0 && !isComposableImp)
      if (isBare && !canUseResolvedStaticData) {
        if (FRAMEWORK_MACRO_SOURCES.has(spec)) {
          for (const s of stmt.specifiers) {
            if (s.type === 'ImportSpecifier' && s.importKind !== 'type') {
              const imported = s.imported.type === 'Identifier' ? s.imported.name : s.imported.value
              if (imported === 'href') {
                result.usesHref = true
                knownStaticNames.add(s.local.name)
              }
            }
          }
        }
        if (hasRuntimeImportSpecifier(stmt)) {
          result.npmImports.push({ specifier: spec, statementIndex: index })
          result.browserStatementIndices.add(index)
          result.hasTopLevelBrowserLogic = true
          if (isComposableImp) result.useSignalRuntime = true
        }
        return
      }

      const isJson = spec.endsWith('.json') || Boolean(resolvedTarget?.endsWith('.json'))
      if (!isJson && isComposableImp) {
        result.localBrowserImports.push({ specifier: spec, statementIndex: index })
        result.browserStatementIndices.add(index)
        result.hasTopLevelBrowserLogic = true
        result.useSignalRuntime = true
        return
      }

      const bindings: StaticDataImportInfo['bindings'] = []
      for (const s of stmt.specifiers) {
        if (s.type === 'ImportSpecifier' && s.importKind === 'type') continue
        if (barrelUnwrap?.unwrappedLocalNames.has(s.local.name)) continue
        const importedName =
          s.type === 'ImportDefaultSpecifier'
            ? 'default'
            : s.type === 'ImportNamespaceSpecifier'
              ? '*'
              : s.imported.type === 'Identifier'
                ? s.imported.name
                : s.imported.value
        bindings.push({ localName: s.local.name, importedName })
        knownStaticNames.add(s.local.name)
      }
      if (stmt.specifiers.length > 0 && bindings.length === 0) return
      result.staticDataImports.push({ specifier: spec, bindings, statementIndex: index })
      return
    }

    if (
      stmt.type === 'TSInterfaceDeclaration' ||
      stmt.type === 'TSTypeAliasDeclaration' ||
      stmt.type === 'EmptyStatement' ||
      isTypeOnlyExport(stmt)
    ) {
      return
    }

    if (stmt.type === 'ExpressionStatement' && stmt.expression.type === 'CallExpression') {
      const callee = stmt.expression.callee
      if (callee.type === 'Identifier') {
        if (callee.name === 'defineProps') {
          result.propsStatementIndex = index
          appendResolvedTypeProps(getMacroTypes().propNames, result.props, knownStaticNames)
          return
        }
        if (callee.name === 'defineEmits') {
          result.emitsStatementIndex = index
          appendResolvedEmitEvents(getMacroTypes().emitEvents, result.emitEvents)
          return
        }
        if (callee.name === 'defineSlots') {
          result.slotsStatementIndex = index
          return
        }
        if (callee.name === 'definePageMeta') {
          result.pageMetaExprs = extractPageMetaExprs(stmt.expression, source, sfc.scriptLineOffset)
          return
        }
      }
    }

    if (stmt.type === 'VariableDeclaration' && stmt.declarations.length === 1) {
      if (tryRecordAsyncComponentDecl(stmt, result.componentImports)) return
      const decl = stmt.declarations[0]!
      const init = decl.init
      const unwrappedInit = unwrapTsExpr(init)

      if (
        stmt.kind === 'const' &&
        isValidUsePagePattern(decl.id) &&
        unwrappedInit?.type === 'CallExpression' &&
        unwrappedInit.callee.type === 'Identifier' &&
        unwrappedInit.callee.name === 'usePage' &&
        unwrappedInit.arguments.length === 0
      ) {
        const boundNames = new Set<string>()
        collectBindingNames(decl.id, boundNames)
        for (const bound of boundNames) knownStaticNames.add(bound)
        const destructuredKeys = extractUsePageDestructuredKeys(decl.id)
        result.usePageDecls.push({
          patternSrc: sliceNodeSource(source, decl.id),
          boundNames: [...boundNames],
          ...(destructuredKeys ? { destructuredKeys } : {}),
          statementIndex: index,
        })
        return
      }

      if (init && init.type === 'CallExpression' && init.callee.type === 'Identifier') {
        const calleeName = init.callee.name

        if (calleeName === 'defineProps') {
          result.propsStatementIndex = index
          extractDestructuredProps(decl.id, init, source, result.props, knownStaticNames, sfc)
          appendResolvedTypeProps(getMacroTypes().propNames, result.props, knownStaticNames)
          return
        }
        if (calleeName === 'defineEmits') {
          result.emitsStatementIndex = index
          if (decl.id.type === 'Identifier') result.emitVarName = decl.id.name
          appendResolvedEmitEvents(getMacroTypes().emitEvents, result.emitEvents)
          return
        }
        if (calleeName === 'defineSlots') {
          result.slotsStatementIndex = index
          return
        }
        if (
          tryRecordReactiveMacroDecl({
            init,
            declId: decl.id,
            source,
            statementIndex: index,
            sfc,
            result,
            knownStaticNames,
          })
        )
          return
      }

      if (getComposableCallName(unwrappedInit)) {
        const boundNames = new Set<string>()
        collectBindingNames(decl.id, boundNames)
        for (const bound of boundNames) {
          result.composableBindings.add(bound)
          result.reactiveVarNames.add(bound)
        }
        if (decl.id.type === 'Identifier') {
          result.composableObjectVars.add(decl.id.name)
        }
        result.useSignalRuntime = true
        result.browserStatementIndices.add(index)
        result.hasTopLevelBrowserLogic = true
        return
      }

      if (
        stmt.kind === 'const' &&
        decl.id.type === 'Identifier' &&
        init &&
        init.type !== 'ArrowFunctionExpression' &&
        init.type !== 'FunctionExpression' &&
        isPureStaticExpression(init, knownStaticNames, result.reactiveVarNames)
      ) {
        result.staticConsts.push({
          name: decl.id.name,
          initExpr: sliceNodeSource(source, init),
          statementIndex: index,
        })
        knownStaticNames.add(decl.id.name)
        return
      }
    }

    result.browserStatementIndices.add(index)
    result.hasTopLevelBrowserLogic = true
    if (stmt.type === 'VariableDeclaration' && classifyDerivedReactiveDecl(stmt, result)) {
      return
    }
    recordBrowserStatementOrigin({ stmt, sfc, result, knownStaticNames, localFunctions })
  })

  finalizeAnalyzedScript(sfc, result)
  return result
}
