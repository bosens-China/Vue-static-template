import { tryClassifySpecialSfcImport } from '../compiler/assets/index.js'
import { FRAMEWORK_MACRO_SOURCES, hasRuntimeImportSpecifier } from '../macros.js'
import { VueStaticCompileError, type StaticDataResolver } from '../types.js'
import {
  collectBindingNames,
  getStringLiteralValue,
  offsetToLineCol,
  sliceNodeSource,
} from '../utils/ast.js'
import { isPureStaticExpression } from '../utils/expr.js'
import type { ParsedSfc } from './parse.js'
import {
  appendResolvedEmitEvents,
  appendResolvedTypeProps,
  extractDestructuredProps,
  finalizeAnalyzedScript,
  hasComposableSpecifier,
  isComposableName,
  isTypeOnlyExport,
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
import { resolveMacroTypes, type ResolvedMacroTypes } from './type-resolve/index.js'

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
  emitVarName: string | null
  emitEvents: string[]
  emitsStatementIndex: number | null
  slotsStatementIndex: number | null
  pageMetaExprs: PageMetaExprMap | undefined
  useIdVars: Array<{ name: string; statementIndex: number }>
  refs: Map<string, RefDefInfo>
  computeds: Map<string, ComputedDefInfo>
  templateRefs: Map<string, TemplateRefDefInfo>
  composableBindings: Set<string>
  composableObjectVars: Set<string>
  staticConsts: StaticConstInfo[]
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
  shallowSafeRefs?: ReadonlySet<string>
}

const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/

export function isBareNpmSpecifier(specifier: string): boolean {
  return !/^(?:\.|\/|@\/|virtual:)/.test(specifier)
}

export function analyzeScript(
  sfc: ParsedSfc,
  resolver?: StaticDataResolver | null,
): AnalyzedScript {
  const result: AnalyzedScript = {
    componentImports: new Map(),
    styleImports: [],
    staticDataImports: [],
    npmImports: [],
    localBrowserImports: [],
    props: [],
    propsStatementIndex: null,
    emitVarName: null,
    emitEvents: [],
    emitsStatementIndex: null,
    slotsStatementIndex: null,
    pageMetaExprs: undefined,
    useIdVars: [],
    refs: new Map(),
    computeds: new Map(),
    templateRefs: new Map(),
    composableBindings: new Set(),
    composableObjectVars: new Set(),
    staticConsts: [],
    browserStatementIndices: new Set(),
    reactiveVarNames: new Set(),
    reactivePropNames: new Set(),
    hasTopLevelBrowserLogic: false,
    useSignalRuntime: false,
    usedReactivityApis: new Set(),
    typeDependencyFiles: [],
  }

  if (!sfc.scriptAst || sfc.scriptContent === null) {
    finalizeAnalyzedScript(sfc, result)
    return result
  }

  const source = sfc.scriptContent
  const body = sfc.scriptAst.body
  const knownStaticNames = new Set<string>()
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
        stmt.importKind === 'type' ||
        (stmt.specifiers.length > 0 &&
          stmt.specifiers.every((s) => s.type === 'ImportSpecifier' && s.importKind === 'type'))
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

      const canUseResolvedStaticData =
        Boolean(localPath) ||
        (isNodeModulesTarget && stmt.specifiers.length > 0 && !hasComposableSpecifier(stmt))

      if (isBare && !canUseResolvedStaticData) {
        if (hasRuntimeImportSpecifier(stmt)) {
          result.npmImports.push({ specifier: spec, statementIndex: index })
          result.browserStatementIndices.add(index)
          result.hasTopLevelBrowserLogic = true
          if (hasComposableSpecifier(stmt)) result.useSignalRuntime = true
        }
        return
      }

      const isJson = spec.endsWith('.json') || Boolean(resolvedTarget?.endsWith('.json'))
      if (!isJson && hasComposableSpecifier(stmt)) {
        result.localBrowserImports.push({ specifier: spec, statementIndex: index })
        result.browserStatementIndices.add(index)
        result.hasTopLevelBrowserLogic = true
        result.useSignalRuntime = true
        return
      }

      const bindings: StaticDataImportInfo['bindings'] = []
      for (const s of stmt.specifiers) {
        if (s.type === 'ImportSpecifier' && s.importKind === 'type') continue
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
      const decl = stmt.declarations[0]!
      const init = decl.init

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

        if (calleeName === 'useId' && decl.id.type === 'Identifier') {
          result.useIdVars.push({ name: decl.id.name, statementIndex: index })
          knownStaticNames.add(decl.id.name)
          return
        }

        if (calleeName === 'ref' && decl.id.type === 'Identifier') {
          const arg = init.arguments[0]
          result.refs.set(decl.id.name, {
            name: decl.id.name,
            initExpr: arg ? sliceNodeSource(source, arg) : 'undefined',
            statementIndex: index,
          })
          result.reactiveVarNames.add(decl.id.name)
          result.browserStatementIndices.add(index)
          return
        }

        if (calleeName === 'computed' && decl.id.type === 'Identifier') {
          const arg = init.arguments[0]
          if (!arg) {
            const pos = offsetToLineCol(source, init.start)
            throw new VueStaticCompileError({
              code: 'INVALID_COMPUTED',
              message:
                '`computed()` requires a getter function, e.g. `computed(() => count.value * 2)`.',
              file: sfc.filePath,
              line: sfc.scriptLineOffset + pos.line,
              column: pos.column,
            })
          }
          result.computeds.set(decl.id.name, {
            name: decl.id.name,
            getterExpr: sliceNodeSource(source, arg),
            statementIndex: index,
          })
          result.reactiveVarNames.add(decl.id.name)
          result.browserStatementIndices.add(index)
          return
        }

        if (calleeName === 'useTemplateRef' && decl.id.type === 'Identifier') {
          const refKey = getStringLiteralValue(init.arguments[0])
          if (refKey === null) {
            const pos = offsetToLineCol(source, init.start)
            throw new VueStaticCompileError({
              code: 'INVALID_TEMPLATE_REF',
              message:
                "`useTemplateRef()` requires a static string literal, e.g. `useTemplateRef('box')`.",
              file: sfc.filePath,
              line: sfc.scriptLineOffset + pos.line,
              column: pos.column,
            })
          }
          result.templateRefs.set(decl.id.name, {
            name: decl.id.name,
            refKey,
            statementIndex: index,
          })
          result.browserStatementIndices.add(index)
          return
        }

        if (isComposableName(calleeName)) {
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
    if (stmt.type === 'VariableDeclaration') {
      for (const decl of stmt.declarations) {
        if (stmt.kind !== 'const' && decl.id.type === 'Identifier') {
          result.reactiveVarNames.add(decl.id.name)
        }
      }
    }
  })

  finalizeAnalyzedScript(sfc, result)
  return result
}
