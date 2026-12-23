import type MagicString from 'magic-string'
import type { VariableDeclaration } from 'oxc-parser'
import type { AnalyzedScript, PropDefInfo } from '../../../sfc/analyze-script.js'
import type { ModelDefInfo } from '../../../sfc/macro-decl/define-model.js'
import { toCamelCase, toEmitCallbackName } from '../../../utils/html.js'
import type { IdentifierAllocator } from '../hygiene/index.js'
import { serializeStaticVarOrThrow } from '../local-imports.js'
import { formatTemplateRefInitializer } from '../template-ref/index.js'
import {
  buildPropSignalMap,
  collectActiveReactiveProps,
  formatPropAccess,
  rewritePropExprForSignal,
} from './index.js'

export interface ModelBoxInfo {
  localName: string
  wireKey: string
  propSig: string
  hasSig: string
  emitCb: string
  defaultExpr: string | null
}

export function buildModelBoxMap(
  analyzed: AnalyzedScript,
  allocator: IdentifierAllocator,
): Map<string, ModelBoxInfo> {
  const map = new Map<string, ModelBoxInfo>()
  for (const model of analyzed.models.values()) {
    const wireKey = toCamelCase(model.propName)
    const propSig = allocator.allocate(`__prop_${wireKey}`, 'underscore')
    const hasSig = allocator.allocate(`__has_${wireKey}`, 'underscore')
    const rawCb = toEmitCallbackName(model.emitEvent)
    const emitCb = analyzed.hygiene?.emitCallbackMap.get(rawCb) ?? rawCb
    map.set(model.localName, {
      localName: model.localName,
      wireKey,
      propSig,
      hasSig,
      emitCb,
      defaultExpr: model.defaultExpr,
    })
  }
  return map
}

export function buildModelPreambleLines(
  modelBoxMap: ReadonlyMap<string, ModelBoxInfo> | undefined,
  propsParamName: string,
  refFnName: string,
): string[] {
  if (!modelBoxMap || modelBoxMap.size === 0) return []
  const lines: string[] = []
  for (const box of modelBoxMap.values()) {
    const access = formatPropAccess(propsParamName, box.wireKey)
    lines.push(`const ${box.propSig} = ${refFnName}(${access})`)
    lines.push(
      `const ${box.hasSig} = ${refFnName}(${JSON.stringify(box.wireKey)} in ${propsParamName})`,
    )
  }
  return lines
}

export function buildModelUpdateClauses(
  modelBoxMap: ReadonlyMap<string, ModelBoxInfo> | undefined,
): string[] {
  if (!modelBoxMap || modelBoxMap.size === 0) return []
  const clauses: string[] = []
  for (const box of modelBoxMap.values()) {
    const access = formatPropAccess('__next', box.wireKey)
    clauses.push(
      `    if (${JSON.stringify(box.wireKey)} in __next) {\n      ${box.hasSig}.value = true\n      ${box.propSig}.value = ${access}\n    }`,
    )
  }
  return clauses
}

export function formatDefineModelCallExpr(params: {
  model: ModelDefInfo
  modelBox: ModelBoxInfo | undefined
  useModelFn: string
  propSignalMap?: ReadonlyMap<string, string>
  staticScope?: Record<string, unknown>
  filePath?: string
}): string {
  const { model, modelBox, useModelFn, propSignalMap, staticScope, filePath } = params
  const rawDefault = model.defaultExpr !== null ? model.defaultExpr.trim() : 'undefined'
  const defaultArg =
    propSignalMap && propSignalMap.size > 0 && rawDefault !== 'undefined'
      ? rewritePropExprForSignal(rawDefault, propSignalMap)
      : rawDefault

  if (modelBox) {
    return `${useModelFn}(() => ${modelBox.propSig}.value, ${modelBox.emitCb}, ${defaultArg}, () => ${modelBox.hasSig}.value)`
  }

  if (
    staticScope &&
    Object.hasOwn(staticScope, model.localName) &&
    staticScope[model.localName] !== undefined
  ) {
    const serialized = serializeStaticVarOrThrow(
      model.localName,
      staticScope[model.localName],
      filePath ?? '<component>',
    )
    return `${useModelFn}(() => ${serialized}, undefined, ${defaultArg}, () => true)`
  }

  return `${useModelFn}(() => undefined, undefined, ${defaultArg}, () => false)`
}

export function resolveSignalBoxPlan(params: {
  analyzed: AnalyzedScript
  isRoot: boolean
  useSignalRuntime: boolean
  runtimePropNames: ReadonlySet<string>
  allocator: IdentifierAllocator
}): {
  propSignalMap: Map<string, string>
  modelBoxMap: Map<string, ModelBoxInfo>
  activeReactiveProps: PropDefInfo[]
  useSignalPropBox: boolean
} {
  const { analyzed, isRoot, useSignalRuntime, runtimePropNames, allocator } = params
  const propSignalMap = useSignalRuntime ? buildPropSignalMap(analyzed) : new Map<string, string>()
  allocator.reserveAll(propSignalMap.values())
  const modelBoxMap =
    !isRoot && useSignalRuntime && analyzed.models.size > 0
      ? buildModelBoxMap(analyzed, allocator)
      : new Map<string, ModelBoxInfo>()
  const activeReactiveProps = isRoot ? [] : collectActiveReactiveProps(analyzed, runtimePropNames)
  const useSignalPropBox =
    !isRoot && useSignalRuntime && (activeReactiveProps.length > 0 || modelBoxMap.size > 0)
  return { propSignalMap, modelBoxMap, activeReactiveProps, useSignalPropBox }
}

export function tryRewriteSignalVarDecl(params: {
  stmt: VariableDeclaration
  index: number
  source: string
  filePath: string
  analyzed: AnalyzedScript
  queryRoot: string
  rootElementSelectors: ReadonlySet<string>
  templateRefElVarByKey: ReadonlyMap<string, string>
  foldedRefInits?: ReadonlyMap<string, string>
  propSignalMap?: ReadonlyMap<string, string>
  modelBoxMap?: ReadonlyMap<string, ModelBoxInfo>
  staticScope?: Record<string, unknown>
  ms: MagicString
  skipPropRewriteIndices: Set<number>
}): boolean {
  const { stmt, index, source, filePath, analyzed, queryRoot, rootElementSelectors } = params
  const { templateRefElVarByKey, foldedRefInits, propSignalMap, modelBoxMap, staticScope } = params
  const { ms, skipPropRewriteIndices } = params
  if (stmt.declarations.length !== 1) return false
  const decl = stmt.declarations[0]!
  if (decl.id.type !== 'Identifier' || !decl.init) return false

  const modelDef = analyzed.models.get(decl.id.name)
  if (modelDef && modelDef.statementIndex === index) {
    ms.overwrite(
      decl.init.start,
      decl.init.end,
      formatDefineModelCallExpr({
        model: modelDef,
        modelBox: modelBoxMap?.get(decl.id.name),
        useModelFn: analyzed.hygiene?.reactivityAliases.useModel ?? 'useModel',
        propSignalMap,
        staticScope,
        filePath,
      }),
    )
    skipPropRewriteIndices.add(index)
    return true
  }

  const folded = foldedRefInits?.get(decl.id.name)
  if (folded !== undefined && decl.init.type === 'CallExpression' && decl.init.arguments[0]) {
    const arg = decl.init.arguments[0]
    ms.overwrite(arg.start, arg.end, folded)
    skipPropRewriteIndices.add(index)
    return true
  }

  const tplRef = analyzed.templateRefs.get(decl.id.name)
  if (tplRef) {
    ms.overwrite(
      decl.init.start,
      decl.init.end,
      formatTemplateRefInitializer({
        tplRef,
        queryRoot,
        rootElementSelectors,
        existingElVar: templateRefElVarByKey.get(tplRef.refKey),
        useSignalRuntime: true,
        shallowRefFn: analyzed.hygiene?.reactivityAliases.shallowRef,
      }),
    )
    skipPropRewriteIndices.add(index)
    return true
  }

  if (analyzed.computeds.has(decl.id.name) && decl.init.type === 'CallExpression') {
    if (!/\/\*\s*[#@]__PURE__\s*\*\/\s*$/.test(source.slice(stmt.start, decl.init.start))) {
      ms.prependLeft(decl.init.start, '/*#__PURE__*/ ')
    }
  }
  return false
}
