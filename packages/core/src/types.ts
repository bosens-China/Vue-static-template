import type { CompilerRuntime, FormatOption } from './runtime/adapter.js'

export interface CompileDiagnostic {
  code: string
  message: string
  file: string
  line?: number
  column?: number
}

export class VueStaticCompileError extends Error {
  readonly diagnostic: CompileDiagnostic

  constructor(diagnostic: CompileDiagnostic) {
    const loc =
      diagnostic.line !== undefined
        ? `:${diagnostic.line}${diagnostic.column !== undefined ? `:${diagnostic.column}` : ''}`
        : ''
    super(`[${diagnostic.code}] ${diagnostic.file}${loc}\n${diagnostic.message}`)
    this.name = 'VueStaticCompileError'
    this.diagnostic = diagnostic
  }
}

export interface StaticDataResolver {
  resolveImport(specifier: string, importer: string): string | null
  readFile(filePath: string): string
  loadStaticData(filePath: string): Promise<Record<string, unknown>>
}

export interface CompiledComponent {
  id: string
  name: string
  filePath: string
  html: string
  css: string
  js: string
  hasInteraction: boolean
  usedNpmPackages: string[]
}

export interface CompiledAsset {
  fileName: string
  code: string
  sourceFile?: string
  /** Canonical unhashed logical filename for content-hashed component variants. */
  baseFileName?: string
}

export interface CompiledLocalModule {
  fileName: string
  sourcePath: string
}

export interface PageMeta {
  title?: string
  description?: string
  lang?: string
  meta?: Record<string, string>
}

export interface ComponentIdentity {
  filePath: string
  kebabName: string
  pascalName: string
  scopeAttr: string
}

export interface ComponentIdentityRegistryOptions {
  rootDir?: string
}

export interface ComponentIdentityRegistry {
  resolve(
    filePath: string,
    preferredKebab?: string,
    pageLocalUsed?: ReadonlyMap<string, string>,
  ): ComponentIdentity
  resolveRoot(filePath: string, pageLocalUsed?: ReadonlyMap<string, string>): ComponentIdentity
  canonicalizeCollisions(): Set<string>
  clear(): void
}

export interface CompilePageCache {
  clear(): void
}

export interface CompilePageOptions {
  entryFile: string
  props?: Record<string, unknown>
  resolver: StaticDataResolver
  format?: FormatOption
  layouts?: string[]
  pagePrefix?: string
  routePath?: string
  metaOverride?: PageMeta
  styleFileName?: string
  scriptFileName?: string
  rootPrefix?: string
  runtime?: CompilerRuntime
  identityRegistry?: ComponentIdentityRegistry
  compileCache?: CompilePageCache
}

export interface CompilePageResult {
  html: string
  styles: CompiledAsset[]
  scripts: CompiledAsset[]
  npmImports: string[]
  localModules?: CompiledLocalModule[]
  warnings?: CompileDiagnostic[]
  usedFiles: string[]
  meta?: PageMeta
}

export interface CompileSfcOptions {
  props?: Record<string, unknown>
  format?: FormatOption
  runtime?: CompilerRuntime
}
