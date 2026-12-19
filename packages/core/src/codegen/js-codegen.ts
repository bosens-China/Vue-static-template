import type { ParsedSfc } from '../sfc/parse.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import type { ScopedCssMatcher } from '../utils/css-match.js'
import type { ComponentRenderBindings } from '../compiler/context.js'
import { collectPropDerivedNames, computeJsImportPrefixes } from '../compiler/render-helpers.js'
import { CLASS_HELPER_CODE, STYLE_HELPER_CODE } from './dom-helpers.js'
import { generateDynamicForFunction, generateDynamicIfFunction } from './dynamic-render.js'
import { buildListenerLines } from './helpers/listeners.js'
import {
  resolveRuntimeLocalUtilImports,
  serializeStaticVarOrThrow,
} from './helpers/local-imports.js'
import {
  buildPropSignalMap,
  collectActiveReactiveProps,
  rewritePropExprForSignal,
} from './helpers/props/index.js'
import {
  addBindingReferencedIds,
  allocateChildHandles,
  buildChildInitAndSyncLines,
  buildChildSecondParam,
  buildChildUpdateReturnBlock,
  buildSignalPropPreamble,
  collectChildInitImports,
  expandPropDerivedReferencedIds,
} from './helpers/props/codegen.js'
import { assertValidGeneratedJs } from './helpers/shared-transform.js'
import {
  computeFoldedRefInits,
  findBrowserReferencedIdsWithFolding,
} from './helpers/static-folding.js'
import { buildRefUpdatePlan, buildTrackedUpdateEntries } from './ref-deps.js'
import { transformUserScript } from './script-transform.js'
import {
  addSignalRuntimeImport,
  buildSignalEffectLines,
  transformSignalUserScript,
} from './signal-codegen.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

export interface JsCodegenOptions {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  bindings: ComponentRenderBindings
  staticScope: Record<string, unknown>
  isRoot: boolean
  componentPascalName: string
  scopeAttr: string | null
  scopeMatcher: ScopedCssMatcher | null
  runtimePropNames: Set<string>
  jsFileName: string
  localModuleImportMap?: ReadonlyMap<string, string>
  resolveUtilImportPath?: (specifier: string) => string | null
}

export interface JsCodegenResult {
  code: string
  usedNpmPackages: string[]
}

export function generateComponentJs(opts: JsCodegenOptions): JsCodegenResult {
  const {
    sfc,
    analyzed,
    bindings,
    staticScope,
    isRoot,
    componentPascalName,
    scopeAttr,
    scopeMatcher,
    runtimePropNames,
    jsFileName,
    localModuleImportMap = new Map(),
    resolveUtilImportPath,
  } = opts

  const useSignalRuntime = analyzed.useSignalRuntime
  const propSignalMap = useSignalRuntime ? buildPropSignalMap(analyzed) : new Map<string, string>()
  const activeReactiveProps = isRoot ? [] : collectActiveReactiveProps(analyzed, runtimePropNames)
  const useSignalPropBox = !isRoot && useSignalRuntime && activeReactiveProps.length > 0

  const queryRoot = isRoot ? 'document' : 'root'
  const { vendorPrefix, compImportPrefix } = computeJsImportPrefixes(jsFileName)

  const refNames = new Set(analyzed.refs.keys())
  const computedNames = new Set(analyzed.computeds.keys())
  const templateRefNames = new Set(analyzed.templateRefs.keys())

  const topImports: string[] = []
  const usedNpmPackages: string[] = []
  const bodyChunks: string[] = []

  const importedChildAlias = collectChildInitImports(
    bindings.childInits,
    compImportPrefix,
    topImports,
  )

  const { propNames, propDerivedConsts } = collectPropDerivedNames(analyzed)
  const excludedStaticNames = isRoot
    ? new Set<string>()
    : new Set<string>([...propNames, ...propDerivedConsts.keys()])

  const foldedRefInits = computeFoldedRefInits(
    analyzed,
    staticScope,
    excludedStaticNames,
    sfc.filePath,
  )

  const dynamicRenderCtx = {
    analyzed,
    computedNames,
    templateRefNames,
    scopeAttr,
    scopeMatcher,
    reactiveVarNames: analyzed.reactiveVarNames,
    excludedStaticNames,
  }
  const dynamicFnLines: string[] = []
  bindings.dynamicIfBlocks.forEach((block, i) => {
    dynamicFnLines.push(generateDynamicIfFunction(block, `renderIf${i + 1}`, dynamicRenderCtx))
  })
  bindings.dynamicForBlocks.forEach((block, i) => {
    dynamicFnLines.push(generateDynamicForFunction(block, `renderList${i + 1}`, dynamicRenderCtx))
  })

  const browserReferencedIds = findBrowserReferencedIdsWithFolding(sfc, analyzed, foldedRefInits)
  addBindingReferencedIds(
    bindings,
    analyzed,
    runtimePropNames,
    browserReferencedIds,
    dynamicFnLines,
  )
  if (!isRoot) {
    expandPropDerivedReferencedIds(propDerivedConsts, browserReferencedIds)
  }

  const { utilImportLines, importedBindingNames } = resolveRuntimeLocalUtilImports({
    analyzed,
    browserReferencedIds,
    runtimePropNames,
    staticScope,
    resolveUtilImportPath,
    filePath: sfc.filePath,
  })
  topImports.push(...utilImportLines)

  const staticVarNames = new Set<string>()
  for (const imp of analyzed.staticDataImports) {
    for (const b of imp.bindings) staticVarNames.add(b.localName)
  }
  for (const c of analyzed.staticConsts) staticVarNames.add(c.name)
  for (const u of analyzed.useIdVars) staticVarNames.add(u.name)

  const staticValueChunks: string[] = []
  const propDerivedChunks: string[] = []
  for (const name of staticVarNames) {
    if (
      !browserReferencedIds.has(name) ||
      runtimePropNames.has(name) ||
      importedBindingNames.has(name)
    ) {
      continue
    }
    if (!isRoot && propDerivedConsts.has(name)) {
      const rawExpr = propDerivedConsts.get(name)!
      const finalExpr = useSignalPropBox
        ? rewritePropExprForSignal(rawExpr, propSignalMap)
        : rawExpr
      propDerivedChunks.push(`const ${name} = ${finalExpr}`)
    } else if (name in staticScope) {
      staticValueChunks.push(
        `const ${name} = ${serializeStaticVarOrThrow(name, staticScope[name], sfc.filePath)}`,
      )
    }
  }

  const userTemplateRefByKey = new Map<string, string>()
  for (const tplRef of analyzed.templateRefs.values()) {
    userTemplateRefByKey.set(tplRef.refKey, tplRef.name)
  }

  const varRenames = new Map<string, string>()
  const templateRefElVarByKey = new Map<string, string>()
  const reservedUserNames = new Set<string>([
    ...analyzed.templateRefs.keys(),
    ...analyzed.refs.keys(),
    ...analyzed.computeds.keys(),
    ...analyzed.composableBindings,
    ...analyzed.props.map((p) => p.localName),
  ])
  const usedQueryVarNames = new Set<string>()
  const queryLines: string[] = []
  for (const [selectorKey, { varName, attrName, attrValue }] of bindings.elementVarBySelector) {
    if (!useSignalRuntime && attrName === 'data-ref' && userTemplateRefByKey.has(attrValue)) {
      const existingName = userTemplateRefByKey.get(attrValue)!
      if (existingName !== varName) varRenames.set(varName, existingName)
      continue
    }
    let finalVarName = varName
    if (
      useSignalRuntime &&
      (reservedUserNames.has(finalVarName) || usedQueryVarNames.has(finalVarName))
    ) {
      let candidate = `__${varName}`
      let idx = 2
      while (reservedUserNames.has(candidate) || usedQueryVarNames.has(candidate)) {
        candidate = `__${varName}${idx++}`
      }
      finalVarName = candidate
      varRenames.set(varName, finalVarName)
    }
    usedQueryVarNames.add(finalVarName)
    if (useSignalRuntime && attrName === 'data-ref' && userTemplateRefByKey.has(attrValue)) {
      templateRefElVarByKey.set(attrValue, finalVarName)
    }
    if (!isRoot && bindings.rootElementSelectors.has(selectorKey)) {
      queryLines.push(`const ${finalVarName} = root`)
    } else {
      queryLines.push(
        `const ${finalVarName} = ${queryRoot}.querySelector('[${attrName}="${attrValue}"]')`,
      )
    }
  }
  const resolveElVar = (name: string): string => varRenames.get(name) ?? name
  const childHandleMap = allocateChildHandles(
    bindings.childInits,
    new Set([...reservedUserNames, ...usedQueryVarNames, ...propSignalMap.values()]),
  )

  const updatePlan = useSignalRuntime
    ? null
    : buildRefUpdatePlan(analyzed, bindings, resolveElVar, childHandleMap)
  const signalEffectLines = useSignalRuntime
    ? buildSignalEffectLines(buildTrackedUpdateEntries(analyzed, bindings, resolveElVar))
    : []

  const transformedScript = useSignalRuntime
    ? transformSignalUserScript({
        sfc,
        analyzed,
        queryRoot,
        vendorPrefix,
        emitVarName: analyzed.emitVarName,
        rootElementSelectors: bindings.rootElementSelectors,
        templateRefElVarByKey,
        localModuleImportMap,
        foldedRefInits,
        propSignalMap,
        topImports,
        usedNpmPackages,
      })
    : transformUserScript({
        sfc,
        analyzed,
        queryRoot,
        vendorPrefix,
        refNames,
        computedNames,
        templateRefNames,
        emitVarName: analyzed.emitVarName,
        refUpdateFnMap: updatePlan!.refUpdateFnMap,
        rootElementSelectors: bindings.rootElementSelectors,
        foldedRefInits,
        topImports,
        usedNpmPackages,
      })

  const helperLines: string[] = []
  if (bindings.needsClassHelper) helperLines.push(CLASS_HELPER_CODE)
  if (bindings.needsStyleHelper) helperLines.push(STYLE_HELPER_CODE)

  const listenerLines = buildListenerLines(
    bindings,
    updatePlan?.refUpdateFnMap ?? new Map(),
    useSignalRuntime ? EMPTY_SET : computedNames,
    useSignalRuntime ? EMPTY_SET : templateRefNames,
    resolveElVar,
    useSignalRuntime,
  )

  const { childHandleDecls, childInitLines, childSyncLines } = buildChildInitAndSyncLines({
    childInits: bindings.childInits,
    importedChildAlias,
    queryRoot,
    useSignalRuntime,
    refUpdateFnMap: updatePlan?.refUpdateFnMap,
    childHandleMap,
  })

  let propsParamName = '__props'
  let signalPreambleCode = ''
  if (useSignalPropBox) {
    const built = buildSignalPropPreamble({
      analyzed,
      activeReactiveProps,
      runtimePropNames,
      propSignalMap,
      takenNames: new Set([
        ...reservedUserNames,
        ...usedQueryVarNames,
        ...propSignalMap.values(),
        ...childHandleMap.values(),
      ]),
    })
    propsParamName = built.propsParamName
    signalPreambleCode = built.preambleCode
  }
  if (staticValueChunks.length > 0) bodyChunks.push(...staticValueChunks)
  if (signalPreambleCode) bodyChunks.push(signalPreambleCode)
  if (propDerivedChunks.length > 0) bodyChunks.push(...propDerivedChunks)

  if (useSignalRuntime) {
    const extraApis: string[] = []
    if (useSignalPropBox) extraApis.push('ref')
    if (childSyncLines.length > 0) extraApis.push('watch')
    addSignalRuntimeImport({
      analyzed,
      effectLines: signalEffectLines,
      emittedCodeParts: [
        ...signalEffectLines,
        ...dynamicFnLines,
        ...listenerLines,
        ...childInitLines,
        ...childSyncLines,
      ],
      extraApis,
      vendorPrefix,
      topImports,
      usedNpmPackages,
    })
  }

  if (queryLines.length > 0) bodyChunks.push(queryLines.join('\n'))
  if (childHandleDecls.length > 0) bodyChunks.push(childHandleDecls.join('\n'))
  if (transformedScript) bodyChunks.push(transformedScript)
  if (dynamicFnLines.length > 0) bodyChunks.push(dynamicFnLines.join('\n\n'))
  if (useSignalRuntime) {
    if (signalEffectLines.length > 0) bodyChunks.push(signalEffectLines.join('\n'))
  } else if (updatePlan && updatePlan.updateFunctions.length > 0) {
    for (const fn of updatePlan.updateFunctions) {
      bodyChunks.push(`function ${fn.name}() {\n${fn.lines.map((l) => `  ${l}`).join('\n')}\n}`)
    }
    if (updatePlan.initLines.length > 0) {
      bodyChunks.push(updatePlan.initLines.join('\n'))
    }
  }
  if (listenerLines.length > 0) bodyChunks.push(listenerLines.join('\n'))
  if (childInitLines.length > 0) bodyChunks.push(childInitLines.join('\n'))
  if (childSyncLines.length > 0) bodyChunks.push(childSyncLines.join('\n'))
  if (!isRoot && activeReactiveProps.length > 0) {
    const returnBlock = buildChildUpdateReturnBlock({
      activeReactiveProps,
      useSignalRuntime,
      propSignalMap,
      refUpdateFnMap: updatePlan?.refUpdateFnMap,
    })
    if (returnBlock) bodyChunks.push(returnBlock)
  }

  const bodyText = bodyChunks.filter(Boolean).join('\n\n')
  const importsText = [...new Set(topImports)].join('\n')
  const helpersText = helperLines.join('\n\n')

  let code: string
  if (isRoot) {
    code = [importsText, helpersText, bodyText].filter(Boolean).join('\n\n')
  } else {
    const secondParam = buildChildSecondParam({
      analyzed,
      runtimePropNames,
      useSignalPropBox,
      propsParamName,
    })
    const fnBlock = `export function init${componentPascalName}(root${secondParam}) {\n  if (!root) return\n\n${indentBlock(bodyText, 2)}\n}`
    code = [importsText, helpersText, fnBlock].filter(Boolean).join('\n\n')
  }

  assertValidGeneratedJs(code, sfc.filePath)
  return {
    code,
    usedNpmPackages: [...new Set(usedNpmPackages)],
  }
}

function indentBlock(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces)
  return text
    .split('\n')
    .map((line) => (line ? pad + line : line))
    .join('\n')
}
