import type { ParsedSfc } from '../sfc/parse.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import { extractFreeIdentifiers } from '../utils/ast.js'
import type { ScopedCssMatcher } from '../utils/css-match.js'
import { toEmitCallbackName } from '../utils/html.js'
import type { ComponentRenderBindings } from '../compiler/context.js'
import { collectPropDerivedNames, computeJsImportPrefixes } from '../compiler/render-helpers.js'
import { CLASS_HELPER_CODE, STYLE_HELPER_CODE } from './dom-helpers.js'
import { generateDynamicForFunction, generateDynamicIfFunction } from './dynamic-render.js'
import { buildListenerLines } from './helpers/listeners.js'
import {
  resolveRuntimeLocalUtilImports,
  serializeStaticVarOrThrow,
} from './helpers/local-imports.js'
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

  const queryRoot = isRoot ? 'document' : 'root'
  const { vendorPrefix, compImportPrefix } = computeJsImportPrefixes(jsFileName)

  const refNames = new Set(analyzed.refs.keys())
  const computedNames = new Set(analyzed.computeds.keys())
  const templateRefNames = new Set(analyzed.templateRefs.keys())

  const topImports: string[] = []
  const usedNpmPackages: string[] = []
  const bodyChunks: string[] = []

  const importedChildAlias = new Map<string, string>()
  const usedInitFnNames = new Set<string>()
  for (const child of bindings.childInits) {
    if (!importedChildAlias.has(child.componentKebab)) {
      const exportFn = `init${child.componentPascal}`
      let localFn = exportFn
      let suffix = 2
      while (usedInitFnNames.has(localFn)) {
        localFn = `${exportFn}${suffix++}`
      }
      usedInitFnNames.add(localFn)
      importedChildAlias.set(child.componentKebab, localFn)
      const importSpec = localFn === exportFn ? exportFn : `${exportFn} as ${localFn}`
      topImports.push(
        `import { ${importSpec} } from '${compImportPrefix}${child.componentKebab}.js'`,
      )
    }
  }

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

  const browserReferencedIds = findBrowserReferencedIdsWithFolding(sfc, analyzed, foldedRefInits)
  const addBindingIds = (expr: string): void => {
    for (const id of extractFreeIdentifiers(expr)) browserReferencedIds.add(id)
  }
  for (const b of bindings.textBindings) addBindingIds(b.expr)
  for (const b of bindings.htmlBindings) addBindingIds(b.expr)
  for (const b of bindings.attrBindings) addBindingIds(b.expr)
  for (const b of bindings.showBindings) addBindingIds(b.expr)
  for (const b of bindings.eventBindings) addBindingIds(b.handlerExpr)
  for (const b of bindings.dynamicIfBlocks) {
    for (const br of b.branches) if (br.condition) addBindingIds(br.condition)
  }
  for (const b of bindings.dynamicForBlocks) addBindingIds(b.sourceExpr)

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

  for (const name of staticVarNames) {
    if (
      !browserReferencedIds.has(name) ||
      runtimePropNames.has(name) ||
      importedBindingNames.has(name)
    ) {
      continue
    }
    if (!isRoot && propDerivedConsts.has(name)) {
      bodyChunks.push(`const ${name} = ${propDerivedConsts.get(name)!}`)
    } else if (name in staticScope) {
      bodyChunks.push(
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

  const updatePlan = useSignalRuntime ? null : buildRefUpdatePlan(analyzed, bindings, resolveElVar)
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

  const listenerLines = buildListenerLines(
    bindings,
    updatePlan?.refUpdateFnMap ?? new Map(),
    useSignalRuntime ? EMPTY_SET : computedNames,
    useSignalRuntime ? EMPTY_SET : templateRefNames,
    resolveElVar,
    useSignalRuntime,
  )

  const childInitLines: string[] = []
  for (const child of bindings.childInits) {
    const entries: string[] = []
    for (const rp of child.runtimeProps) entries.push(`${rp.key}: ${rp.expr}`)
    for (const cb of child.eventCallbacks) entries.push(`${cb.callbackName}: ${cb.handlerExpr}`)
    const propsArg = entries.length > 0 ? `, { ${entries.join(', ')} }` : ''
    const initFn = importedChildAlias.get(child.componentKebab) ?? `init${child.componentPascal}`
    childInitLines.push(
      `${initFn}(${queryRoot}.querySelector('[data-c="${child.instanceId}"]')${propsArg})`,
    )
  }

  if (useSignalRuntime) {
    addSignalRuntimeImport({
      analyzed,
      effectLines: signalEffectLines,
      emittedCodeParts: [
        ...signalEffectLines,
        ...dynamicFnLines,
        ...listenerLines,
        ...childInitLines,
      ],
      vendorPrefix,
      topImports,
      usedNpmPackages,
    })
  }

  if (queryLines.length > 0) bodyChunks.push(queryLines.join('\n'))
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

  const bodyText = bodyChunks.filter(Boolean).join('\n\n')
  const importsText = [...new Set(topImports)].join('\n')
  const helpersText = helperLines.join('\n\n')

  let code: string
  if (isRoot) {
    code = [importsText, helpersText, bodyText].filter(Boolean).join('\n\n')
  } else {
    const params: string[] = []
    const seenParamNames = new Set<string>()
    for (const prop of analyzed.props) {
      if (runtimePropNames.has(prop.localName)) {
        const def = prop.defaultExpr ? ` = ${prop.defaultExpr}` : ''
        params.push(
          prop.propName === prop.localName
            ? `${prop.localName}${def}`
            : `${prop.propName}: ${prop.localName}${def}`,
        )
        seenParamNames.add(prop.localName)
      }
    }
    for (const evt of analyzed.emitEvents) {
      const cbName = toEmitCallbackName(evt)
      if (!seenParamNames.has(cbName)) {
        seenParamNames.add(cbName)
        params.push(cbName)
      }
    }
    const secondParam = params.length > 0 ? `, { ${params.join(', ')} } = {}` : ''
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
