import {
  VueStaticCompileError,
  type CompileDiagnostic,
  type CompilePageCache,
  type CompiledAsset,
  type CompiledLocalModule,
  type ComponentIdentity,
  type ComponentIdentityRegistry,
  type PageContext,
  type PageMeta,
  type StaticDataResolver,
} from '../types.js'
import { posixDirname, posixRelative } from '../utils/path.js'
import {
  getCompilerRuntime,
  withCompilerRuntime,
  type CompilerRuntime,
} from '../runtime/adapter.js'
import { parseSfc, type ParsedSfc, type ParsedStyleBlock } from '../sfc/parse.js'
import { compileStylesWithMatcher, type CompiledStyleResult } from '../sfc/style.js'
import { validateScript } from '../sfc/validate-script.js'
import { validateTemplate } from '../sfc/validate-template.js'
import { analyzeScript, type AnalyzedScript } from '../sfc/analyze-script.js'
import { componentBaseNameFromPath, toPascalCase } from '../utils/html.js'
import type { ComponentRenderBindings } from './variants/binding-types.js'
import { asInternalCompileCache, type InternalCompilePageCache } from './variants/compile-cache.js'

export type {
  CompilePageCache,
  ComponentIdentity,
  ComponentIdentityRegistry,
  ComponentIdentityRegistryOptions,
} from '../types.js'
export { createCompilePageCache } from './variants/compile-cache.js'
export {
  createComponentIdentityRegistry,
  normalizeIdentityPath,
} from './variants/identity-registry.js'
import { normalizeIdentityPath } from './variants/identity-registry.js'

export type {
  AttrBinding,
  ChildComponentCompiler,
  ChildInitCall,
  ComponentRenderBindings,
  DynamicForBlock,
  DynamicIfBlock,
  DynamicIfBranch,
  EventBinding,
  HtmlBinding,
  ModelBinding,
  RenderComponentOptions,
  ShowBinding,
  SlotEntry,
  TextBinding,
} from './variants/binding-types.js'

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
    usedElementVarNames: new Set(),
    rootElementSelectors: new Set(),
    usedRefCounters: new Map(),
    needsClassHelper: false,
    needsStyleHelper: false,
    needsBindHelper: false,
    needsAnchorHelper: false,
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
  let candidate = `${base}El`
  let suffix = 2
  while (bindings.usedElementVarNames.has(candidate)) {
    candidate = `${base}El${suffix++}`
  }
  bindings.usedElementVarNames.add(candidate)

  bindings.elementVarBySelector.set(selectorKey, {
    varName: candidate,
    attrName,
    attrValue,
  })
  return candidate
}

export class CompilePageContext {
  readonly resolver: StaticDataResolver | null
  readonly runtime: CompilerRuntime
  readonly rootPrefix: string
  readonly cleanUrls: boolean
  readonly indexRoutes?: ReadonlySet<string>
  pageContext: PageContext
  readonly usedFiles = new Set<string>()
  readonly npmImports = new Set<string>()
  readonly importedStyles = new Map<string, CompiledAsset>()
  readonly componentStyles = new Map<string, CompiledAsset>()
  readonly componentScripts = new Map<string, CompiledAsset>()
  readonly localModules = new Map<string, CompiledLocalModule>()
  readonly warnings: CompileDiagnostic[] = []

  private readonly parsedCache = new Map<string, ParsedSfc>()
  private readonly analyzedCache = new Map<string, AnalyzedScript>()
  private readonly sourceByFile = new Map<string, string>()
  private readonly staticDataCache = new Map<string, Record<string, unknown>>()
  private readonly identities = new Map<string, ComponentIdentity>()
  private readonly usedKebabNames = new Map<string, string>()
  private readonly identityRegistry: ComponentIdentityRegistry | null
  private readonly sharedCache: InternalCompilePageCache | null
  private readonly localModuleBySource = new Map<string, string>()
  private readonly importedStyleBySource = new Map<string, string>()
  private useIdSeq = 0

  constructor(
    resolver: StaticDataResolver | null,
    runtime?: CompilerRuntime,
    identityRegistry?: ComponentIdentityRegistry,
    compileCache?: CompilePageCache,
    rootPrefix = './',
    routing?: {
      cleanUrls?: boolean
      indexRoutes?: ReadonlySet<string>
      pageContext?: PageContext
    },
  ) {
    this.resolver = resolver
    this.runtime = runtime ?? getCompilerRuntime()
    this.rootPrefix = rootPrefix
    this.cleanUrls = routing?.cleanUrls ?? false
    this.indexRoutes = routing?.indexRoutes
    this.pageContext = routing?.pageContext ?? {
      pathname: '/',
      route: '/',
      params: {},
      rootPrefix,
      base: '/',
      frontmatter: {},
    }
    this.identityRegistry = identityRegistry ?? null
    this.sharedCache = asInternalCompileCache(compileCache)
  }

  setResolvedPageMeta(meta: PageMeta | undefined): void {
    if (meta !== undefined) {
      this.pageContext = { ...this.pageContext, meta }
    }
  }

  withRuntime<T>(fn: () => T): T {
    return withCompilerRuntime(this.runtime, fn)
  }

  addWarning(diagnostic: CompileDiagnostic): void {
    const duplicate = this.warnings.some(
      (w) =>
        w.code === diagnostic.code &&
        w.file === diagnostic.file &&
        w.line === diagnostic.line &&
        w.message === diagnostic.message,
    )
    if (!duplicate) {
      this.warnings.push(diagnostic)
    }
  }

  nextUseId(): string {
    this.useIdSeq += 1
    return `v-id-${this.useIdSeq}`
  }

  getIdentity(filePath: string, preferredKebab?: string, isRoot = false): ComponentIdentity {
    const cached = this.identities.get(filePath)
    if (cached) {
      return cached
    }

    if (this.identityRegistry) {
      const identity =
        !isRoot || preferredKebab
          ? this.identityRegistry.resolve(filePath, preferredKebab, this.usedKebabNames)
          : this.identityRegistry.resolveRoot(filePath, this.usedKebabNames)
      this.usedKebabNames.set(identity.kebabName, filePath)
      this.identities.set(filePath, identity)
      return identity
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
    if (
      cachedSfc &&
      cachedAnalyzed &&
      (inlineSource === undefined || this.sourceByFile.get(filePath) === inlineSource)
    ) {
      return { sfc: cachedSfc, analyzed: cachedAnalyzed }
    }

    const shared = inlineSource === undefined ? this.sharedCache?.getSfc(filePath) : null
    if (shared) {
      this.usedFiles.add(filePath)
      for (const dep of shared.analyzed.typeDependencyFiles) this.usedFiles.add(dep)
      this.sourceByFile.set(filePath, shared.source)
      this.parsedCache.set(filePath, shared.sfc)
      this.analyzedCache.set(filePath, shared.analyzed)
      return { sfc: shared.sfc, analyzed: shared.analyzed }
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
      return { sfc: parsed, analyzed: analyzeScript(parsed, this.resolver) }
    })
    for (const dep of analyzed.typeDependencyFiles) this.usedFiles.add(dep)

    this.sourceByFile.set(filePath, source)
    this.parsedCache.set(filePath, sfc)
    this.analyzedCache.set(filePath, analyzed)
    if (inlineSource === undefined) {
      this.sharedCache?.setSfc(filePath, source, sfc, analyzed)
    }
    return { sfc, analyzed }
  }

  registerImportedStyle(sourceFile: string, code: string): string {
    const normalized = normalizeIdentityPath(sourceFile)
    const existing = this.importedStyleBySource.get(normalized)
    if (existing) return existing

    const base = componentBaseNameFromPath(sourceFile)
    const baseFileName = `assets/css/shared/${base}.css`
    let kebab = base
    let suffix = 2
    while (this.importedStyles.has(`shared:${kebab}`)) {
      kebab = `${base}-${suffix++}`
    }
    const key = `shared:${kebab}`
    const fileName = `assets/css/shared/${kebab}.css`
    this.importedStyleBySource.set(normalized, fileName)
    this.importedStyles.set(key, { fileName, code, sourceFile, baseFileName })
    return fileName
  }

  compileComponentStyles(
    filePath: string,
    styles: ParsedStyleBlock[],
    scopeAttr: string,
    inlineSource?: string,
  ): CompiledStyleResult {
    if (inlineSource !== undefined) {
      return compileStylesWithMatcher(styles, scopeAttr)
    }
    const source = this.sourceByFile.get(filePath)
    if (source !== undefined) {
      const cached = this.sharedCache?.getStyle(filePath, scopeAttr, source)
      if (cached) return cached
    }
    const result = compileStylesWithMatcher(styles, scopeAttr)
    if (source !== undefined) {
      this.sharedCache?.setStyle(filePath, scopeAttr, source, result)
    }
    return result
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

  registerLocalModuleImport(
    specifier: string,
    importerFile: string,
    jsFileName: string,
    bucket: 'composables' | 'utils' = 'composables',
  ): string | null {
    if (!this.resolver) return null
    const sourcePath = this.resolver.resolveImport(specifier, importerFile)
    if (!sourcePath) {
      throw new VueStaticCompileError({
        code: 'LOCAL_MODULE_NOT_FOUND',
        message: `Cannot find composable/local module \`${specifier}\` imported from ${importerFile}.`,
        file: importerFile,
      })
    }
    this.usedFiles.add(sourcePath)
    let targetFile = this.localModuleBySource.get(sourcePath)
    if (!targetFile) {
      const base = componentBaseNameFromPath(sourcePath)
      let candidate = `assets/js/${bucket}/${base}.js`
      let suffix = 2
      while (this.localModules.has(candidate)) {
        candidate = `assets/js/${bucket}/${base}-${suffix++}.js`
      }
      targetFile = candidate
      const normSource = normalizeIdentityPath(sourcePath)
      const normImporter = normalizeIdentityPath(importerFile)
      const rootDir = this.identityRegistry?.rootDir
      const rootPrefix = rootDir ? (rootDir.endsWith('/') ? rootDir : `${rootDir}/`) : undefined
      const outsideRoot = Boolean(
        rootPrefix && normSource !== rootDir && !normSource.startsWith(rootPrefix),
      )
      const isExternalPackage =
        /(?:^|\/)node_modules(?:\/|$)/.test(normSource) ||
        /(?:^|\/)node_modules(?:\/|$)/.test(normImporter) ||
        outsideRoot
      this.localModuleBySource.set(sourcePath, targetFile)
      this.localModules.set(targetFile, {
        fileName: targetFile,
        sourcePath,
        ...(isExternalPackage ? { isExternalPackage: true } : {}),
      })
    }
    const fromDir = posixDirname(jsFileName.replace(/\\/g, '/').replace(/^\/+/, ''))
    const rel = posixRelative(fromDir, targetFile)
    return rel.startsWith('.') ? rel : `./${rel}`
  }

  resolveLocalBrowserImports(
    analyzed: AnalyzedScript,
    importerFile: string,
    jsFileName: string,
  ): Map<string, string> {
    const map = new Map<string, string>()
    for (const imp of analyzed.localBrowserImports) {
      const rel = this.registerLocalModuleImport(
        imp.specifier,
        importerFile,
        jsFileName,
        'composables',
      )
      if (rel) map.set(imp.specifier, rel)
    }
    return map
  }
}
