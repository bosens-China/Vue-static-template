import type { IdentifierAllocator } from '../hygiene/index.js'

export interface MountFactoryExportParams {
  componentPascalName: string
  templateHtml: string
  hasInitFn: boolean
  hasSecondParam: boolean
  useSignalRuntime: boolean
  scopeFnName: string
  allocator: IdentifierAllocator
}

export function buildMountFactoryExport(params: MountFactoryExportParams): string {
  const {
    componentPascalName,
    templateHtml,
    hasInitFn,
    hasSecondParam,
    useSignalRuntime,
    scopeFnName,
    allocator,
  } = params
  const tplVar = allocator.allocate('__tpl', 'underscore')
  const cloneFn = allocator.allocate('__clone', 'underscore')
  const mountFn = `mount${componentPascalName}`
  const initFn = `init${componentPascalName}`

  const cloneBlock = [
    `let ${tplVar}`,
    `function ${cloneFn}() {`,
    `  if (!${tplVar}) {`,
    `    ${tplVar} = document.createElement('template')`,
    `    ${tplVar}.innerHTML = ${JSON.stringify(templateHtml)}`,
    `  }`,
    `  return ${tplVar}.content.firstElementChild.cloneNode(true)`,
    `}`,
  ].join('\n')

  if (!hasInitFn) {
    const mountBlock = [
      `export function ${mountFn}(__props, __existing) {`,
      `  const __root = __existing || ${cloneFn}()`,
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
  if (useSignalRuntime) {
    const mountBlock = [
      `export function ${mountFn}(__props, __existing) {`,
      `  const __root = __existing || ${cloneFn}()`,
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
    `export function ${mountFn}(__props, __existing) {`,
    `  const __root = __existing || ${cloneFn}()`,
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

export function resolveChildMountAndStop(params: {
  isRoot: boolean
  useSignalRuntime: boolean
  componentPascalName: string
  secondParam: string
  emitMountTemplateHtml?: string
  stopLines: readonly string[]
  scopeFnName: string
  onDisposeFnName: string
  allocator: IdentifierAllocator
  baseEmittedParts: readonly string[]
}): { scopeStopLine: string; mountExportCode: string; emittedCodeParts: string[] } {
  const { isRoot, useSignalRuntime, componentPascalName, secondParam, emitMountTemplateHtml } =
    params
  const { stopLines, scopeFnName, onDisposeFnName, allocator, baseEmittedParts } = params
  const scopeStopLine =
    !isRoot && useSignalRuntime && stopLines.length > 0
      ? `${onDisposeFnName}(() => { ${stopLines.join('; ')} })`
      : ''
  const mountExportCode =
    !isRoot && emitMountTemplateHtml !== undefined
      ? buildMountFactoryExport({
          componentPascalName,
          templateHtml: emitMountTemplateHtml,
          hasInitFn: true,
          hasSecondParam: Boolean(secondParam),
          useSignalRuntime,
          scopeFnName,
          allocator,
        })
      : ''
  const emittedCodeParts = [
    ...baseEmittedParts,
    ...(scopeStopLine ? [scopeStopLine] : []),
    ...(mountExportCode ? [mountExportCode] : []),
  ]
  return { scopeStopLine, mountExportCode, emittedCodeParts }
}

export function appendMountExportAndAssert(
  assembled: { code: string; usedNpmPackages: string[]; needsRootPrefix?: boolean },
  mountExportCode: string,
  filePath: string,
  assertValid: (code: string, filePath: string) => void,
): { code: string; usedNpmPackages: string[]; needsRootPrefix?: boolean } {
  if (!mountExportCode) return assembled
  const fullCode = `${assembled.code}\n\n${mountExportCode}`
  assertValid(fullCode, filePath)
  return { ...assembled, code: fullCode }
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
  mountExportCode: string
  filePath: string
  assembleAndAssert: typeof import('../local-imports.js').assembleAndAssertCode
  assertValid: (code: string, filePath: string) => void
}): { code: string; usedNpmPackages: string[]; needsRootPrefix?: boolean } {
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
  return appendMountExportAndAssert(
    assembled,
    params.mountExportCode,
    params.filePath,
    params.assertValid,
  )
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
