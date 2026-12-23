import { FRAMEWORK_MACRO_SOURCES, getImportedSpecifierName } from '../macros.js'
import { parseAsyncComponentStatement } from '../sfc/async-component/index.js'
import type { ParsedSfc } from '../sfc/parse.js'
import { resolveMacroTypes } from '../sfc/type-resolve/index.js'
import { parseGenericParamNames } from '../sfc/type-resolve/generics.js'
import { collectBindingNames, unwrapTsExpr } from '../utils/ast.js'
import { toCamelCase } from '../utils/html.js'
import {
  appendScriptSlice,
  buildComponentTypeExprs,
  collectDeclReferencedNames,
  collectDefaultedPropKeys,
  collectHoistableTypeDecls,
  findStaticImportExpression,
  getScriptBaseOffset,
  isTopLevelTypeExport,
  readMacroTypeArg,
  registerComponentName,
  rewriteImportSpecifier,
} from './script-helpers.js'
import type { GenerateVirtualTsOptions, VirtualTsBuilder } from './types.js'

export interface ExposedPropEntry {
  localName: string
  propKey: string
}

export interface ScriptEmitMeta {
  componentBindings: Map<string, string>
  unwrapBindings: string[]
  propsVarName: string | null
  exposedProps: ExposedPropEntry[]
  emitVarName: string | null
  propsTypeExpr: string
  emitsTypeExpr: string
  /** Raw `defineSlots<...>()` type argument, if declared. */
  slotsRawType: string | null
  hasPropsOrEmits: boolean
}

export function emitScriptImportsAndTopTypes(
  sfc: ParsedSfc,
  topBuilder: VirtualTsBuilder,
  options: GenerateVirtualTsOptions,
): { hoistedIndices: Set<number>; componentBindings: Map<string, string> } {
  const hoistedIndices = new Set<number>()
  const componentBindings = new Map<string, string>()
  if (!sfc.scriptAst || sfc.scriptContent === null) {
    return { hoistedIndices, componentBindings }
  }

  const script = sfc.scriptContent
  const baseOffset = getScriptBaseOffset(sfc)
  const isGeneric = Boolean(sfc.scriptGeneric)
  const declUsedNames = options.declarationOnly ? collectDeclReferencedNames(sfc) : null
  const hoistableTypes = collectHoistableTypeDecls(
    sfc.scriptAst.body,
    sfc.scriptGeneric ? parseGenericParamNames(sfc.scriptGeneric) : new Set(),
  )

  sfc.scriptAst.body.forEach((stmt, idx) => {
    if (hoistableTypes.has(idx)) {
      hoistedIndices.add(idx)
      appendScriptSlice(topBuilder, script, baseOffset, stmt.start, stmt.end)
      topBuilder.appendLine()
      return
    }
    if (stmt.type === 'ImportDeclaration') {
      hoistedIndices.add(idx)
      const specSrc = stmt.source.value
      const isFramework = specSrc === 'vue' || FRAMEWORK_MACRO_SOURCES.has(specSrc)
      if (options.declarationOnly) {
        if (stmt.specifiers.length === 0 || specSrc.endsWith('.css')) return
        const anyUsed = stmt.specifiers.some((s) => declUsedNames?.has(s.local.name))
        if (!anyUsed) return
      }
      if (stmt.importKind !== 'type') {
        for (const spec of stmt.specifiers) {
          if (spec.type === 'ImportSpecifier' && spec.importKind === 'type') continue
          const localName = spec.local.name
          if (specSrc.endsWith('.vue')) {
            const isDefault =
              spec.type === 'ImportDefaultSpecifier' ||
              (spec.type === 'ImportSpecifier' &&
                getImportedSpecifierName(spec.imported) === 'default')
            if (isDefault) registerComponentName(componentBindings, localName)
          } else if (!isFramework && /^[A-Z]/.test(localName)) {
            registerComponentName(componentBindings, localName)
          }
        }
      }

      const rewritten = rewriteImportSpecifier(specSrc, options)
      if (rewritten !== null && rewritten !== specSrc) {
        appendScriptSlice(topBuilder, script, baseOffset, stmt.start, stmt.source.start)
        topBuilder.append(JSON.stringify(rewritten))
        appendScriptSlice(topBuilder, script, baseOffset, stmt.source.end, stmt.end)
      } else {
        appendScriptSlice(topBuilder, script, baseOffset, stmt.start, stmt.end)
      }
      topBuilder.appendLine()
      return
    }

    if (isTopLevelTypeExport(stmt)) {
      const exportSource =
        (stmt.type === 'ExportNamedDeclaration' || stmt.type === 'ExportAllDeclaration') &&
        stmt.source
          ? stmt.source
          : null
      if (!isGeneric || exportSource) {
        hoistedIndices.add(idx)
        const rewritten = exportSource ? rewriteImportSpecifier(exportSource.value, options) : null
        if (exportSource && rewritten !== null && rewritten !== exportSource.value) {
          appendScriptSlice(topBuilder, script, baseOffset, stmt.start, exportSource.start)
          topBuilder.append(JSON.stringify(rewritten))
          appendScriptSlice(topBuilder, script, baseOffset, exportSource.end, stmt.end)
        } else {
          appendScriptSlice(topBuilder, script, baseOffset, stmt.start, stmt.end)
        }
        topBuilder.appendLine()
      }
    }
  })

  return { hoistedIndices, componentBindings }
}

export function emitScriptSetupBody(
  sfc: ParsedSfc,
  bodyBuilder: VirtualTsBuilder,
  hoistedIndices: ReadonlySet<number>,
  componentBindings: Map<string, string>,
  options: GenerateVirtualTsOptions,
  helperPrefix = '',
): ScriptEmitMeta {
  const emptyMeta: ScriptEmitMeta = {
    componentBindings,
    unwrapBindings: [],
    propsVarName: null,
    exposedProps: [],
    emitVarName: null,
    propsTypeExpr: '{}',
    emitsTypeExpr: '{}',
    slotsRawType: null,
    hasPropsOrEmits: false,
  }
  if (!sfc.scriptAst || sfc.scriptContent === null) return emptyMeta

  const script = sfc.scriptContent
  const baseOffset = getScriptBaseOffset(sfc)
  const declaredVars = new Set<string>()
  const unwrapCandidateSet = new Set<string>()
  const defaultedPropKeys = new Set<string>()

  let propsVarName: string | null = null
  let emitVarName: string | null = null
  let propsRawType: string | null = null
  let emitsRawType: string | null = null
  let slotsRawType: string | null = null

  const macroInfo = (() => {
    try {
      return resolveMacroTypes(sfc, options.resolver)
    } catch {
      return { propNames: [], requiredPropNames: [], emitEvents: [], typeDependencies: [] }
    }
  })()

  sfc.scriptAst.body.forEach((stmt, idx) => {
    if (hoistedIndices.has(idx)) return

    if (options.declarationOnly) {
      if (
        stmt.type === 'TSTypeAliasDeclaration' ||
        stmt.type === 'TSInterfaceDeclaration' ||
        stmt.type === 'TSEnumDeclaration'
      ) {
        bodyBuilder.append('  ')
        appendScriptSlice(bodyBuilder, script, baseOffset, stmt.start, stmt.end)
        bodyBuilder.appendLine()
        return
      }
      if (
        stmt.type === 'ExportNamedDeclaration' &&
        isTopLevelTypeExport(stmt) &&
        stmt.declaration
      ) {
        bodyBuilder.append('  ')
        appendScriptSlice(bodyBuilder, script, baseOffset, stmt.declaration.start, stmt.end)
        bodyBuilder.appendLine()
        return
      }
    }

    let bareDefinePropsCallStart: number | null = null
    if (stmt.type === 'ExpressionStatement') {
      const expr = unwrapTsExpr(stmt.expression)
      if (
        expr?.type === 'CallExpression' &&
        expr.callee.type === 'Identifier' &&
        expr.callee.name === 'defineProps'
      ) {
        bareDefinePropsCallStart = stmt.start
        propsVarName = '__vstProps'
        const firstArg = expr.typeArguments?.params[0]
        if (firstArg) propsRawType = script.slice(firstArg.start, firstArg.end)
      } else if (
        expr?.type === 'CallExpression' &&
        expr.callee.type === 'Identifier' &&
        expr.callee.name === 'defineEmits'
      ) {
        const firstArg = expr.typeArguments?.params[0]
        if (firstArg) emitsRawType = script.slice(firstArg.start, firstArg.end)
      } else {
        slotsRawType = readMacroTypeArg(expr, 'defineSlots', script) ?? slotsRawType
      }
    }

    let destructuredDefinePropsDecl: {
      idStart: number
      idEnd: number
      initStart: number
      initEnd: number
    } | null = null
    let asyncCompFlag = false
    if (stmt.type === 'VariableDeclaration') {
      const asyncComp = parseAsyncComponentStatement(stmt)
      asyncCompFlag = Boolean(asyncComp)
      if (asyncComp) {
        registerComponentName(componentBindings, asyncComp.localName)
        declaredVars.add(asyncComp.localName)
      }
      for (const decl of stmt.declarations) {
        const names = new Set<string>()
        collectBindingNames(decl.id, names)
        for (const n of names) declaredVars.add(n)

        const init = unwrapTsExpr(decl.init)
        const isFnInit =
          init?.type === 'ArrowFunctionExpression' || init?.type === 'FunctionExpression'
        const isDefineProps =
          init?.type === 'CallExpression' &&
          init.callee.type === 'Identifier' &&
          init.callee.name === 'defineProps'
        const isDefineEmits =
          init?.type === 'CallExpression' &&
          init.callee.type === 'Identifier' &&
          init.callee.name === 'defineEmits'
        const isDefineSlots =
          init?.type === 'CallExpression' &&
          init.callee.type === 'Identifier' &&
          init.callee.name === 'defineSlots'
        if (isDefineSlots) slotsRawType = readMacroTypeArg(init, 'defineSlots', script)

        if (isDefineProps && init?.type === 'CallExpression') {
          const firstArg = init.typeArguments?.params[0]
          if (firstArg) propsRawType = script.slice(firstArg.start, firstArg.end)
          if (decl.id.type === 'Identifier') {
            propsVarName = decl.id.name
          } else {
            propsVarName = '__vstProps'
            if (stmt.declarations.length === 1 && decl.init) {
              destructuredDefinePropsDecl = {
                idStart: decl.id.start,
                idEnd: decl.id.end,
                initStart: decl.init.start,
                initEnd: decl.init.end,
              }
            }
            for (const k of collectDefaultedPropKeys(decl.id)) defaultedPropKeys.add(k)
          }
        } else if (isDefineEmits && init?.type === 'CallExpression') {
          const firstArg = init.typeArguments?.params[0]
          if (firstArg) emitsRawType = script.slice(firstArg.start, firstArg.end)
          if (decl.id.type === 'Identifier') emitVarName = decl.id.name
        }

        if (!asyncComp && !isFnInit && !isDefineProps && !isDefineEmits && !isDefineSlots) {
          for (const n of names) {
            if (n !== propsVarName) unwrapCandidateSet.add(n)
          }
        }
      }
    }

    if (options.declarationOnly) return

    if (stmt.type === 'ExportNamedDeclaration') {
      if (!stmt.declaration) return
      appendScriptSlice(bodyBuilder, script, baseOffset, stmt.declaration.start, stmt.end)
      bodyBuilder.appendLine()
      return
    }

    if (bareDefinePropsCallStart !== null) {
      bodyBuilder.append('  const __vstProps = ')
      appendScriptSlice(bodyBuilder, script, baseOffset, bareDefinePropsCallStart, stmt.end)
      bodyBuilder.appendLine()
      return
    }

    if (destructuredDefinePropsDecl) {
      bodyBuilder.append('  const __vstProps = ')
      appendScriptSlice(
        bodyBuilder,
        script,
        baseOffset,
        destructuredDefinePropsDecl.initStart,
        destructuredDefinePropsDecl.initEnd,
      )
      bodyBuilder.appendLine()
      bodyBuilder.append('  const ')
      appendScriptSlice(
        bodyBuilder,
        script,
        baseOffset,
        destructuredDefinePropsDecl.idStart,
        destructuredDefinePropsDecl.idEnd,
      )
      bodyBuilder.appendLine(' = __vstProps')
      return
    }

    if (asyncCompFlag) {
      const impExpr = findStaticImportExpression(stmt)
      const rewritten = impExpr ? rewriteImportSpecifier(impExpr.value, options) : null
      if (impExpr && rewritten !== null && rewritten !== impExpr.value) {
        bodyBuilder.append('  ')
        appendScriptSlice(bodyBuilder, script, baseOffset, stmt.start, impExpr.start)
        bodyBuilder.append(JSON.stringify(rewritten))
        appendScriptSlice(bodyBuilder, script, baseOffset, impExpr.end, stmt.end)
        bodyBuilder.appendLine()
        return
      }
    }

    bodyBuilder.append('  ')
    appendScriptSlice(bodyBuilder, script, baseOffset, stmt.start, stmt.end)
    bodyBuilder.appendLine()
  })

  const { propsTypeExpr, emitsTypeExpr, hasModels } = buildComponentTypeExprs({
    sfc,
    script,
    propsRawType,
    emitsRawType,
    defaultedPropKeys,
    emitEvents: macroInfo.emitEvents,
    declarationOnly: options.declarationOnly,
    helperPrefix,
  })

  const exposedProps: ExposedPropEntry[] = []
  if (propsVarName) {
    for (const p of macroInfo.propNames) {
      const camel = toCamelCase(p)
      if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(p) && !declaredVars.has(p)) {
        exposedProps.push({ localName: p, propKey: p })
      }
      if (
        camel &&
        camel !== p &&
        /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(camel) &&
        !declaredVars.has(camel)
      ) {
        exposedProps.push({ localName: camel, propKey: p })
      }
    }
  }

  const unwrapBindings = [...unwrapCandidateSet].filter(
    (name) => !componentBindings.has(name) && name !== emitVarName,
  )

  return {
    componentBindings,
    unwrapBindings,
    propsVarName,
    exposedProps,
    emitVarName,
    propsTypeExpr,
    emitsTypeExpr,
    slotsRawType,
    hasPropsOrEmits: Boolean(propsRawType || emitsRawType || hasModels),
  }
}
