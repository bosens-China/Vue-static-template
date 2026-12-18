import {
  VueStaticCompileError,
  type CompiledAsset,
  type CompiledLocalModule,
  type StaticDataResolver,
} from '../types.js'
import { posixDirname, posixRelative } from '../utils/path.js'
import {
  getCompilerRuntime,
  withCompilerRuntime,
  type CompilerRuntime,
} from '../runtime/adapter.js'
import {
  parseSfc,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateElementNode,
} from '../sfc/parse.js'
import { validateScript } from '../sfc/validate-script.js'
import { validateTemplate } from '../sfc/validate-template.js'
import { analyzeScript, type AnalyzedScript } from '../sfc/analyze-script.js'
import type { ScopedCssMatcher } from '../utils/css-match.js'
import { componentBaseNameFromPath, toPascalCase } from '../utils/html.js'
import type { FallthroughLayer } from './fallthrough/index.js'

export interface ComponentIdentity {
  filePath: string
  kebabName: string
  pascalName: string
  scopeAttr: string
}

export interface TextBinding {
  attrName: string
  attrValue: string
  varName: string
  expr: string
}

export interface HtmlBinding {
  attrName: string
  attrValue: string
  varName: string
  expr: string
}

export interface AttrBinding {
  attrName: string
  attrValue: string
  varName: string
  targetAttr: string
  expr: string
  staticClass?: string
  staticStyle?: string
  isBoolean?: boolean
}

export interface ShowBinding {
  attrName: string
  attrValue: string
  varName: string
  expr: string
}

export interface ModelBinding {
  attrName: string
  attrValue: string
  varName: string
  targetVar: string
  tag: string
  inputType: string
}

export interface EventBinding {
  attrName: string
  attrValue: string
  varName: string
  eventName: string
  handlerExpr: string
  modifiers: string[]
}

export interface DynamicIfBranch {
  condition: string | null
  nodes: TemplateChildNode[]
  staticScope: Record<string, unknown>
}

export interface DynamicIfBlock {
  hostId: string
  varName: string
  branches: DynamicIfBranch[]
  prerendered?: boolean
}

export interface DynamicForBlock {
  listId: string
  varName: string
  sourceExpr: string
  valueVar: string
  indexVar: string | null
  keyVar: string | null
  templateNode: TemplateElementNode
  staticScope: Record<string, unknown>
  prerendered?: boolean
}

export interface ChildInitCall {
  componentKebab: string
  componentPascal: string
  instanceId: string
  runtimeProps: Array<{ key: string; expr: string }>
  eventCallbacks: Array<{ callbackName: string; handlerExpr: string }>
}

export interface ComponentRenderBindings {
  textBindings: TextBinding[]
  htmlBindings: HtmlBinding[]
  attrBindings: AttrBinding[]
  showBindings: ShowBinding[]
  modelBindings: ModelBinding[]
  eventBindings: EventBinding[]
  dynamicIfBlocks: DynamicIfBlock[]
  dynamicForBlocks: DynamicForBlock[]
  childInits: ChildInitCall[]
  elementVarBySelector: Map<string, { varName: string; attrName: string; attrValue: string }>
  rootElementSelectors: Set<string>
  usedRefCounters: Map<string, number>
  needsClassHelper: boolean
  needsStyleHelper: boolean
}

export function createRenderBindings(): ComponentRenderBindings {
  return {
    textBindings: [],
    htmlBindings: [],
    attrBindings: [],
    showBindings: [],
    modelBindings: [],
    eventBindings: [],
    dynamicIfBlocks: [],
    dynamicForBlocks: [],
    childInits: [],
    elementVarBySelector: new Map(),
    rootElementSelectors: new Set(),
    usedRefCounters: new Map(),
    needsClassHelper: false,
    needsStyleHelper: false,
  }
}

export function nextScopedCounter(bindings: ComponentRenderBindings, prefix: string): number {
  const next = (bindings.usedRefCounters.get(prefix) ?? 0) + 1
  bindings.usedRefCounters.set(prefix, next)
  return next
}

export function registerElementRef(
  bindings: ComponentRenderBindings,
  attrName: string,
  attrValue: string,
  preferredVarBase: string,
): string {
  const selectorKey = `${attrName}=${attrValue}`
  const existing = bindings.elementVarBySelector.get(selectorKey)
  if (existing) {
    return existing.varName
  }

  const sanitized = preferredVarBase.replace(/[^a-zA-Z0-9_$]/g, '_') || 'el'
  const base = /^[0-9]/.test(sanitized) ? `el_${sanitized}` : sanitized
  const usedNames = new Set([...bindings.elementVarBySelector.values()].map((v) => v.varName))
  let candidate = `${base}El`
  let suffix = 2
  while (usedNames.has(candidate)) {
    candidate = `${base}El${suffix++}`
  }

  bindings.elementVarBySelector.set(selectorKey, {
    varName: candidate,
    attrName,
    attrValue,
  })
  return candidate
}

export interface SlotEntry {
  propsParam: string | null
  nodes: TemplateChildNode[]
  rawHtml?: string
  parentScope: Record<string, unknown>
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
  parentComponentPrefix: string
  parentIsRoot: boolean
  parentReactiveVars: ReadonlySet<string>
  parentBindings: ComponentRenderBindings
  parentSfc: ParsedSfc
  parentAnalyzed: AnalyzedScript
  parentSlots: Map<string, SlotEntry>
}

export interface RenderComponentOptions {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  staticScope: Record<string, unknown>
  scopeAttr: string | null
  scopeMatcher: ScopedCssMatcher | null
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
  componentPrefix: string
  isRoot: boolean
  slots: Map<string, SlotEntry>
  bindings: ComponentRenderBindings
  pageCtx: CompilePageContext
  compileChildComponent: ChildComponentCompiler
  instanceAttr?: string
  fallthroughLayers?: FallthroughLayer[]
}

export type ChildComponentCompiler = (args: {
  childFilePath: string
  passedProps: Record<string, unknown>
  runtimeProps: Array<{ key: string; expr: string }>
  eventCallbacks: Array<{ callbackName: string; handlerExpr: string }>
  slots: Map<string, SlotEntry>
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
  parentBindings: ComponentRenderBindings
  fallthroughLayers?: FallthroughLayer[]
  forwardedInstanceAttr?: string
}) => Promise<string>

export interface CompiledComponentCacheEntry {
  identity: ComponentIdentity
  hasInteraction: boolean
  js: string
  css: string
  usedNpmPackages: string[]
  runtimePropNames: Set<string>
  emitEventNames: string[]
}

export class CompilePageContext {
  readonly resolver: StaticDataResolver | null
  readonly runtime: CompilerRuntime
  readonly usedFiles = new Set<string>()
  readonly npmImports = new Set<string>()
  readonly componentStyles = new Map<string, CompiledAsset>()
  readonly componentScripts = new Map<string, CompiledAsset>()
  readonly localModules = new Map<string, CompiledLocalModule>()

  private readonly parsedCache = new Map<string, ParsedSfc>()
  private readonly analyzedCache = new Map<string, AnalyzedScript>()
  private readonly staticDataCache = new Map<string, Record<string, unknown>>()
  private readonly identities = new Map<string, ComponentIdentity>()
  private readonly usedKebabNames = new Map<string, string>()
  private readonly localModuleBySource = new Map<string, string>()
  private readonly instanceCounters = new Map<string, number>()
  private readonly compiledComponents = new Map<string, CompiledComponentCacheEntry>()
  private useIdSeq = 0

  constructor(resolver: StaticDataResolver | null, runtime?: CompilerRuntime) {
    this.resolver = resolver
    this.runtime = runtime ?? getCompilerRuntime()
  }

  withRuntime<T>(fn: () => T): T {
    return withCompilerRuntime(this.runtime, fn)
  }

  nextUseId(): string {
    this.useIdSeq += 1
    return `v-id-${this.useIdSeq}`
  }

  nextInstanceId(kebabName: string): string {
    const next = (this.instanceCounters.get(kebabName) ?? 0) + 1
    this.instanceCounters.set(kebabName, next)
    return `${kebabName}-${next}`
  }

  getIdentity(filePath: string, preferredKebab?: string): ComponentIdentity {
    const cached = this.identities.get(filePath)
    if (cached) {
      return cached
    }

    const base = preferredKebab || componentBaseNameFromPath(filePath)
    let kebabName = base
    let suffix = 2
    while (this.usedKebabNames.has(kebabName) && this.usedKebabNames.get(kebabName) !== filePath) {
      kebabName = `${base}-${suffix++}`
    }
    this.usedKebabNames.set(kebabName, filePath)

    const identity: ComponentIdentity = {
      filePath,
      kebabName,
      pascalName: toPascalCase(kebabName),
      scopeAttr: `data-v-${kebabName}`,
    }
    this.identities.set(filePath, identity)
    return identity
  }

  loadAndParseSfc(
    filePath: string,
    inlineSource?: string,
  ): { sfc: ParsedSfc; analyzed: AnalyzedScript } {
    const cachedSfc = this.parsedCache.get(filePath)
    const cachedAnalyzed = this.analyzedCache.get(filePath)
    if (cachedSfc && cachedAnalyzed) {
      return { sfc: cachedSfc, analyzed: cachedAnalyzed }
    }

    const source = inlineSource ?? this.resolver?.readFile(filePath)
    if (source === undefined) {
      throw new Error(`Failed to read component file: ${filePath}`)
    }

    this.usedFiles.add(filePath)
    const { sfc, analyzed } = this.withRuntime(() => {
      const parsed = parseSfc(source, filePath)
      validateScript(parsed)
      validateTemplate(parsed)
      return { sfc: parsed, analyzed: analyzeScript(parsed) }
    })

    this.parsedCache.set(filePath, sfc)
    this.analyzedCache.set(filePath, analyzed)
    return { sfc, analyzed }
  }

  async loadStaticDataModule(filePath: string): Promise<Record<string, unknown>> {
    const cached = this.staticDataCache.get(filePath)
    if (cached) {
      return cached
    }
    if (!this.resolver) {
      return {}
    }
    this.usedFiles.add(filePath)
    const data = await this.resolver.loadStaticData(filePath)
    this.staticDataCache.set(filePath, data)
    return data
  }

  getCompiledComponent(filePath: string): CompiledComponentCacheEntry | undefined {
    return this.compiledComponents.get(filePath)
  }

  setCompiledComponent(filePath: string, entry: CompiledComponentCacheEntry): void {
    this.compiledComponents.set(filePath, entry)
  }

  resolveLocalBrowserImports(
    analyzed: AnalyzedScript,
    importerFile: string,
    jsFileName: string,
  ): Map<string, string> {
    const map = new Map<string, string>()
    if (!this.resolver || analyzed.localBrowserImports.length === 0) return map

    const fromDir = posixDirname(jsFileName.replace(/\\/g, '/').replace(/^\/+/, ''))
    for (const imp of analyzed.localBrowserImports) {
      const sourcePath = this.resolver.resolveImport(imp.specifier, importerFile)
      if (!sourcePath) {
        throw new VueStaticCompileError({
          code: 'LOCAL_MODULE_NOT_FOUND',
          message: `Cannot find composable/local module \`${imp.specifier}\` imported from ${importerFile}.`,
          file: importerFile,
        })
      }
      this.usedFiles.add(sourcePath)
      let targetFile = this.localModuleBySource.get(sourcePath)
      if (!targetFile) {
        const base = componentBaseNameFromPath(sourcePath)
        let candidate = `assets/js/composables/${base}.js`
        let suffix = 2
        while (this.localModules.has(candidate)) {
          candidate = `assets/js/composables/${base}-${suffix++}.js`
        }
        targetFile = candidate
        this.localModuleBySource.set(sourcePath, targetFile)
        this.localModules.set(targetFile, { fileName: targetFile, sourcePath })
      }
      const rel = posixRelative(fromDir, targetFile)
      map.set(imp.specifier, rel.startsWith('.') ? rel : `./${rel}`)
    }
    return map
  }
}
