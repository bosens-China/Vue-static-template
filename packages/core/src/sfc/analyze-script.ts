import type { Statement } from 'oxc-parser'
import { hasRuntimeImportSpecifier } from '../macros.js'
import { VueStaticCompileError, type PageMeta } from '../types.js'
import {
  collectBindingNames,
  getStringLiteralValue,
  offsetToLineCol,
  sliceNodeSource,
} from '../utils/ast.js'
import { isPureStaticExpression } from '../utils/expr.js'
import type { ParsedSfc } from './parse.js'
import {
  detectSignalRuntimeUsage,
  extractDestructuredProps,
  extractEmitEventNames,
  extractPageMeta,
  extractTypePropNames,
  hasComposableSpecifier,
  isComposableName,
} from './script-props.js'

export {
  findReferencedIdentifiersInBrowserScript,
  isComposableName,
  resolveStaticPropValues,
} from './script-props.js'

export interface ComponentImportInfo {
  localName: string
  specifier: string
}

export interface StaticDataImportInfo {
  specifier: string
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

export interface AnalyzedScript {
  componentImports: Map<string, ComponentImportInfo>
  staticDataImports: StaticDataImportInfo[]
  npmImports: NpmImportInfo[]
  localBrowserImports: LocalBrowserImportInfo[]
  props: PropDefInfo[]
  propsStatementIndex: number | null
  emitVarName: string | null
  emitEvents: string[]
  emitsStatementIndex: number | null
  slotsStatementIndex: number | null
  pageMeta: PageMeta | undefined
  useIdVars: Array<{ name: string; statementIndex: number }>
  refs: Map<string, RefDefInfo>
  computeds: Map<string, ComputedDefInfo>
  templateRefs: Map<string, TemplateRefDefInfo>
  composableBindings: Set<string>
  composableObjectVars: Set<string>
  staticConsts: StaticConstInfo[]
  browserStatementIndices: Set<number>
  reactiveVarNames: Set<string>
  hasTopLevelBrowserLogic: boolean
  useSignalRuntime: boolean
  usedReactivityApis: Set<string>
}

function isTypeOnlyExport(stmt: Statement): boolean {
  if (stmt.type === 'ExportAllDeclaration') {
    return stmt.exportKind === 'type'
  }
  if (stmt.type !== 'ExportNamedDeclaration') {
    return false
  }
  if (stmt.exportKind === 'type') return true
  if (stmt.declaration) {
    return (
      stmt.declaration.type === 'TSInterfaceDeclaration' ||
      stmt.declaration.type === 'TSTypeAliasDeclaration' ||
      stmt.declaration.type === 'TSDeclareFunction' ||
      stmt.declaration.type === 'TSModuleDeclaration'
    )
  }
  return stmt.specifiers.length > 0 && stmt.specifiers.every((s) => s.exportKind === 'type')
}

export function isBareNpmSpecifier(specifier: string): boolean {
  if (specifier === 'vue') return false
  return (
    !specifier.startsWith('.') &&
    !specifier.startsWith('/') &&
    !specifier.startsWith('@/') &&
    !specifier.startsWith('virtual:')
  )
}

export function analyzeScript(sfc: ParsedSfc): AnalyzedScript {
  const result: AnalyzedScript = {
    componentImports: new Map(),
    staticDataImports: [],
    npmImports: [],
    localBrowserImports: [],
    props: [],
    propsStatementIndex: null,
    emitVarName: null,
    emitEvents: [],
    emitsStatementIndex: null,
    slotsStatementIndex: null,
    pageMeta: undefined,
    useIdVars: [],
    refs: new Map(),
    computeds: new Map(),
    templateRefs: new Map(),
    composableBindings: new Set(),
    composableObjectVars: new Set(),
    staticConsts: [],
    browserStatementIndices: new Set(),
    reactiveVarNames: new Set(),
    hasTopLevelBrowserLogic: false,
    useSignalRuntime: false,
    usedReactivityApis: new Set(),
  }

  if (!sfc.scriptAst || sfc.scriptContent === null) {
    return result
  }

  const source = sfc.scriptContent
  const body = sfc.scriptAst.body
  const knownStaticNames = new Set<string>()

  body.forEach((stmt, index) => {
    if (stmt.type === 'ImportDeclaration') {
      if (stmt.importKind === 'type') return
      const spec = stmt.source.value
      if (spec === 'vue') return

      if (spec.endsWith('.vue')) {
        for (const s of stmt.specifiers) {
          if (s.type === 'ImportDefaultSpecifier') {
            result.componentImports.set(s.local.name, {
              localName: s.local.name,
              specifier: spec,
            })
          }
        }
        return
      }

      if (isBareNpmSpecifier(spec)) {
        if (hasRuntimeImportSpecifier(stmt)) {
          result.npmImports.push({ specifier: spec, statementIndex: index })
          result.browserStatementIndices.add(index)
          result.hasTopLevelBrowserLogic = true
          if (hasComposableSpecifier(stmt)) result.useSignalRuntime = true
        }
        return
      }

      if (!spec.endsWith('.json') && hasComposableSpecifier(stmt)) {
        result.localBrowserImports.push({ specifier: spec, statementIndex: index })
        result.browserStatementIndices.add(index)
        result.hasTopLevelBrowserLogic = true
        result.useSignalRuntime = true
        return
      }

      const bindings: StaticDataImportInfo['bindings'] = []
      for (const s of stmt.specifiers) {
        if (s.type === 'ImportDefaultSpecifier') {
          bindings.push({ localName: s.local.name, importedName: 'default' })
          knownStaticNames.add(s.local.name)
        } else if (s.type === 'ImportNamespaceSpecifier') {
          bindings.push({ localName: s.local.name, importedName: '*' })
          knownStaticNames.add(s.local.name)
        } else if (s.type === 'ImportSpecifier' && s.importKind !== 'type') {
          const imported = s.imported.type === 'Identifier' ? s.imported.name : s.imported.value
          bindings.push({ localName: s.local.name, importedName: imported })
          knownStaticNames.add(s.local.name)
        }
      }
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
          extractTypePropNames(stmt.expression, result.props, knownStaticNames)
          return
        }
        if (callee.name === 'defineEmits') {
          result.emitsStatementIndex = index
          extractEmitEventNames(stmt.expression, result.emitEvents)
          return
        }
        if (callee.name === 'defineSlots') {
          result.slotsStatementIndex = index
          return
        }
        if (callee.name === 'definePageMeta') {
          result.pageMeta = extractPageMeta(stmt.expression)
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
          return
        }

        if (calleeName === 'defineEmits') {
          result.emitsStatementIndex = index
          if (decl.id.type === 'Identifier') result.emitVarName = decl.id.name
          extractEmitEventNames(init, result.emitEvents)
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

  detectSignalRuntimeUsage(sfc.scriptAst, result)
  return result
}
