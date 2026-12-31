import type { LiftedI18nProp } from '../../../compiler/routing/i18n-lift.js'
import type { ChildInitCall } from '../../../compiler/variants/binding-types.js'
import { REACTIVITY_RUNTIME_PACKAGE } from '../../../macros.js'
import type { AnalyzedScript } from '../../../sfc/analyze-script.js'
import { isSvgOnlyTag } from '../../../sfc/sfc-checker/constants.js'
import { IdentifierAllocator } from '../hygiene/index.js'

export interface MountFactoryExportParams {
  componentPascalName: string
  templateHtml: string
  hasInitFn: boolean
  hasSecondParam: boolean
  /** Collect effects created below this mount, whichever component of the subtree creates them. */
  useOwnerScope: boolean
  scopeFnName: string
  allocator: IdentifierAllocator
}

/** Whether initializing the component creates effects, directly or in a statically nested child. */
export function needsOwnerScope(
  analyzed: AnalyzedScript,
  childInits: readonly ChildInitCall[],
): boolean {
  return analyzed.useSignalRuntime || childInits.some((child) => child.needsOwnerScope)
}

export function buildMountFactoryExport(params: MountFactoryExportParams): string {
  const {
    componentPascalName,
    templateHtml,
    hasInitFn,
    hasSecondParam,
    useOwnerScope,
    scopeFnName,
    allocator,
  } = params
  // Without an `<svg>` parent the HTML parser would create these roots as unknown HTML elements.
  const rootTag = /<([a-z][\w-]*)/i.exec(templateHtml)?.[1] ?? ''
  const svgRoot = rootTag !== 'svg' && isSvgOnlyTag(rootTag)
  const html = svgRoot ? `<svg>${templateHtml}</svg>` : templateHtml
  const rootPath = svgRoot ? 'firstElementChild.firstElementChild' : 'firstElementChild'
  const tplVar = allocator.allocate('__tpl', 'underscore')
  const cloneFn = allocator.allocate('__clone', 'underscore')
  const mountFn = `mount${componentPascalName}`
  const initFn = `init${componentPascalName}`

  const cloneBlock = [
    `let ${tplVar}`,
    `function ${cloneFn}(attrs) {`,
    `  if (!${tplVar}) {`,
    `    ${tplVar} = document.createElement('template')`,
    `    ${tplVar}.innerHTML = ${JSON.stringify(html)}`,
    `  }`,
    `  const root = ${tplVar}.content.${rootPath}.cloneNode(true)`,
    `  for (const name in attrs) root.setAttribute(name, attrs[name])`,
    `  return root`,
    `}`,
  ].join('\n')

  if (!hasInitFn) {
    const mountBlock = [
      `export function ${mountFn}(__props, __existing, __attrs) {`,
      `  const __root = __existing || ${cloneFn}(__attrs)`,
      `  return {`,
      `    nodes: [__root],`,
      `    update() {},`,
      `    stop() {},`,
      `  }`,
      `}`,
    ].join('\n')
    return `${cloneBlock}\n\n${mountBlock}`
  }

  const initCall = hasSecondParam ? `${initFn}(__root, __props)` : `${initFn}(__root)`
  if (useOwnerScope) {
    const mountBlock = [
      `export function ${mountFn}(__props, __existing, __attrs) {`,
      `  const __root = __existing || ${cloneFn}(__attrs)`,
      `  const __scope = ${scopeFnName}()`,
      `  const __handle = __scope.run(() => ${initCall})`,
      `  return {`,
      `    nodes: [__root],`,
      `    update(__next) {`,
      `      __handle?.update?.(__next)`,
      `    },`,
      `    stop() {`,
      `      __scope.stop()`,
      `      __handle?.stop?.()`,
      `    },`,
      `  }`,
      `}`,
    ].join('\n')
    return `${cloneBlock}\n\n${mountBlock}`
  }

  const mountBlock = [
    `export function ${mountFn}(__props, __existing, __attrs) {`,
    `  const __root = __existing || ${cloneFn}(__attrs)`,
    `  const __handle = ${initCall}`,
    `  return {`,
    `    nodes: [__root],`,
    `    update(__next) {`,
    `      __handle?.update?.(__next)`,
    `    },`,
    `    stop() {`,
    `      __handle?.stop?.()`,
    `    },`,
    `  }`,
    `}`,
  ].join('\n')
  return `${cloneBlock}\n\n${mountBlock}`
}

export function buildStandaloneMountModule(params: {
  componentPascalName: string
  templateHtml: string
  initScriptKebab?: string
  hasSecondParam: boolean
  useOwnerScope: boolean
}): { code: string; usesReactivity: boolean } {
  const { componentPascalName, templateHtml, initScriptKebab, hasSecondParam, useOwnerScope } =
    params
  const hasInitFn = Boolean(initScriptKebab)
  const usesReactivity = hasInitFn && useOwnerScope
  const initFn = `init${componentPascalName}`
  const mountFn = `mount${componentPascalName}`
  const allocator = new IdentifierAllocator([initFn, mountFn, '_createScope'])
  const imports: string[] = []
  if (initScriptKebab) {
    imports.push(`import { ${initFn} } from './${initScriptKebab}.js'`)
  }
  if (usesReactivity) {
    imports.push(`import { _createScope } from '../vendor/${REACTIVITY_RUNTIME_PACKAGE}.js'`)
  }
  const factory = buildMountFactoryExport({
    componentPascalName,
    templateHtml,
    hasInitFn,
    hasSecondParam,
    useOwnerScope: usesReactivity,
    scopeFnName: '_createScope',
    allocator,
  })
  return {
    code: imports.length > 0 ? `${imports.join('\n')}\n\n${factory}` : factory,
    usesReactivity,
  }
}

export function resolveChildMountAndStop(params: {
  isRoot: boolean
  useSignalRuntime: boolean
  ownStopLines: readonly string[]
  childInits: readonly ChildInitCall[]
  childHandleMap: ReadonlyMap<number, string>
  onDisposeFnName: string
  baseEmittedParts: readonly string[]
}): {
  stopLines: string[]
  scopeStopLines: string[]
  emittedCodeParts: string[]
} {
  const { isRoot, useSignalRuntime, childInits, childHandleMap, onDisposeFnName } = params
  const stopLines = [...params.ownStopLines]
  childInits.forEach((child, index) => {
    if (!isRoot && child.returnsStop) stopLines.push(`${childHandleMap.get(index)}?.stop?.()`)
  })
  const scopeStopLines =
    !isRoot && useSignalRuntime && stopLines.length > 0
      ? [`${onDisposeFnName}(() => { ${stopLines.join('; ')} })`]
      : []
  const emittedCodeParts = [...params.baseEmittedParts, ...scopeStopLines]
  return { stopLines, scopeStopLines, emittedCodeParts }
}

export function emitAndAssembleChildModule(params: {
  isRoot: boolean
  componentPascalName: string
  queryRoot: string
  secondParam: string
  topImports: readonly string[]
  helperLines: readonly string[]
  bodyChunks: readonly string[]
  usedNpmPackages: readonly string[]
  needsRootPrefix: boolean
  needsLocale?: boolean
  liftedI18nProps?: readonly LiftedI18nProp[]
  returnsStop: boolean
  filePath: string
  assembleAndAssert: typeof import('../local-imports.js').assembleAndAssertCode
  assertValid: (code: string, filePath: string) => void
}): {
  code: string
  usedNpmPackages: string[]
  needsRootPrefix?: boolean
  needsLocale?: boolean
  liftedI18nProps?: readonly LiftedI18nProp[]
  returnsStop: boolean
  hasSecondParam: boolean
} {
  const assembled = params.assembleAndAssert({
    isRoot: params.isRoot,
    componentPascalName: params.componentPascalName,
    queryRoot: params.queryRoot,
    secondParam: params.secondParam,
    topImports: params.topImports,
    helperLines: params.helperLines,
    bodyChunks: params.bodyChunks,
    usedNpmPackages: params.usedNpmPackages,
    needsRootPrefix: params.needsRootPrefix,
    filePath: params.filePath,
    assertValid: params.assertValid,
  })
  return {
    ...assembled,
    ...(params.needsLocale ? { needsLocale: true } : {}),
    ...(params.liftedI18nProps?.length ? { liftedI18nProps: params.liftedI18nProps } : {}),
    returnsStop: params.returnsStop,
    hasSecondParam: Boolean(params.secondParam),
  }
}

export function buildComponentReturnBlock(params: {
  isRoot: boolean
  useSignalRuntime: boolean
  activeReactiveProps: readonly import('../../../sfc/analyze-script.js').PropDefInfo[]
  propSignalMap: ReadonlyMap<string, string>
  modelBoxMap: ReadonlyMap<string, import('../props/model-codegen.js').ModelBoxInfo>
  refUpdateFnMap?: ReadonlyMap<string, string>
  stopLines: readonly string[]
  buildUpdateBlock: typeof import('../props/codegen.js').buildChildUpdateReturnBlock
}): string {
  const { isRoot, useSignalRuntime, activeReactiveProps, propSignalMap, modelBoxMap } = params
  if (isRoot) return ''
  const rawReturnBlock =
    activeReactiveProps.length > 0 || modelBoxMap.size > 0
      ? params.buildUpdateBlock({
          activeReactiveProps,
          useSignalRuntime,
          propSignalMap,
          modelBoxMap,
          refUpdateFnMap: params.refUpdateFnMap,
        })
      : ''
  return !useSignalRuntime
    ? mergeChildStopIntoReturnBlock(rawReturnBlock, params.stopLines)
    : rawReturnBlock
}

export function mergeChildStopIntoReturnBlock(
  updateReturnBlock: string,
  stopLines: readonly string[],
): string {
  if (stopLines.length === 0) return updateReturnBlock
  const stopBody = stopLines.map((l) => `    ${l}`).join('\n')
  const stopMethod = `  stop() {\n${stopBody}\n  },`
  if (!updateReturnBlock) {
    return `return {\n${stopMethod}\n}`
  }
  const closingIdx = updateReturnBlock.lastIndexOf('\n}')
  if (closingIdx === -1) return updateReturnBlock
  return `${updateReturnBlock.slice(0, closingIdx)}\n${stopMethod}\n}`
}
