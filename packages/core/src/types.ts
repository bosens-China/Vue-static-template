import { enrichCompileDiagnostic, formatCompileDiagnostic } from './diagnostics/index.js'
import type { CompilerRuntime, FormatOption } from './runtime/adapter.js'

export type DiagnosticSeverity = 'error' | 'warn' | 'off'

export interface DiagnosticLocation {
  file: string
  line?: number
  column?: number
  message?: string
}

export interface OwnerStackFrame {
  file: string
  componentName: string
  routePath?: string
  line?: number
  column?: number
}

export interface CompileDiagnostic {
  code: string
  message: string
  file: string
  line?: number
  column?: number
  endLine?: number
  endColumn?: number
  severity?: 'error' | 'warn'
  hint?: string
  frame?: string
  docsUrl?: string
  related?: DiagnosticLocation[]
}

export class VueStaticCompileError extends Error {
  readonly diagnostic: CompileDiagnostic

  constructor(diagnostic: CompileDiagnostic, source?: string) {
    const enriched = enrichCompileDiagnostic(diagnostic, source)
    super(formatCompileDiagnostic(enriched))
    this.name = 'VueStaticCompileError'
    this.diagnostic = enriched
  }
}

export type StaticAssetResolveMode = 'asset' | 'url' | 'inline'

export interface StaticAssetResolveOptions {
  rootPrefix: string
  mode: StaticAssetResolveMode
}

export interface ImageDimensions {
  width: number
  height: number
}

export interface StaticDataResolver {
  resolveImport(specifier: string, importer: string): string | null
  /** Optional: resolve TypeScript type/declaration imports (including `.d.ts` and `"types"` package exports). */
  resolveTypeImport?(specifier: string, importer: string): string | null
  /** Optional: locate a bare package entry that `resolveImport` keeps external, to find re-exported `.vue` files. */
  resolvePackageEntry?(specifier: string, importer: string): string | null
  readFile(filePath: string): string
  loadStaticData(filePath: string): Promise<Record<string, unknown>>
  /** Optional: read binary bytes for static assets / `?inline` data URIs. */
  readBinaryFile?(filePath: string): Uint8Array
  /** Optional: resolve a static asset (`import img from './logo.png'`, `?url`, `?inline`) to its output URL or data URI. */
  resolveAssetUrl?(filePath: string, options: StaticAssetResolveOptions): string
  /** Optional: resolve a root-relative public asset URL (e.g. `'/hero.png'`) to its absolute file path. */
  resolvePublicAsset?(urlPath: string): string | null
  /** Optional: read natural pixel dimensions of a local image file (for opt-in `<img>` auto-fill). */
  resolveImageDimensions?(filePath: string): ImageDimensions | null | undefined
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
  /** Compile-time component owner chains (outermost -> innermost) that introduced this asset. */
  ownerChains?: OwnerStackFrame[][]
}

export interface CompiledLocalModule {
  fileName: string
  sourcePath: string
  /** True when `sourcePath` or `importerFile` resides in `node_modules` or outside `rootDir`. */
  isExternalPackage?: boolean
}

export interface PageI18nConfig {
  defaultLocale: string
  locales: readonly string[]
  prefixDefaultLocale?: boolean
  unlocalizedRoutes?: ReadonlySet<string> | readonly string[]
  /** Logical routes (e.g. `'/api/'`, `'/api/[slug]'`) that only exist in one locale, mapped to that sole locale. */
  singleLocaleRoutes?: Readonly<Record<string, string>>
}

export interface PageMeta {
  title?: string
  description?: string
  lang?: string
  canonical?: string
  meta?: Record<string, string>
  links?: ReadonlyArray<Record<string, string>>
  /** Per-page i18n opt-out (`false`) or explicit locale subset (static literal only). */
  locales?: false | readonly RegisteredLocale[]
}

/** One heading extracted from a content page (e.g. Markdown), ready to render a table of contents. */
export interface PageHeading {
  /** Heading level, `1` for `<h1>` through `6` for `<h6>`. */
  depth: number
  /** Plain-text heading content (inline markup stripped). */
  text: string
  /** Deterministic anchor `id` emitted on the rendered heading element. */
  id: string
}

/** Alias of {@link PageHeading} used by content extension transform results. */
export type ContentHeading = PageHeading

declare global {
  interface VueStaticRouteRegistry {
    readonly _brand?: 'VueStaticRouteRegistry'
  }

  interface VueStaticInferredRouteMap {}
}

export type VueStaticRouteRegistry = globalThis.VueStaticRouteRegistry

type RawRegisteredLocales = globalThis.VueStaticRouteRegistry extends {
  locales: infer L extends string
}
  ? L
  : globalThis.VueStaticRouteRegistry extends { locales?: infer L }
    ? Extract<Exclude<L, undefined>, string>
    : never

export type HasRegisteredLocales = [RawRegisteredLocales] extends [never] ? false : true

export type RegisteredLocale = [RawRegisteredLocales] extends [never]
  ? string
  : RawRegisteredLocales

interface PageContextI18nRequired {
  /** Active locale code when `i18n` is enabled. */
  locale: RegisteredLocale
  /** Configured locale codes when `i18n` is enabled. */
  locales: readonly RegisteredLocale[]
  /** Configured default locale code when `i18n` is enabled. */
  defaultLocale: RegisteredLocale
  /** Relative URLs of existing alternate-language versions of the current page, keyed by locale. */
  alternates: Partial<Record<RegisteredLocale, string>>
}

interface PageContextI18nOptional {
  /** Active locale code when `i18n` is enabled; `undefined` on single-locale sites. */
  locale?: RegisteredLocale
  /** Configured locale codes when `i18n` is enabled. */
  locales?: readonly RegisteredLocale[]
  /** Configured default locale code when `i18n` is enabled. */
  defaultLocale?: RegisteredLocale
  /** Relative URLs of existing alternate-language versions of the current page, keyed by locale. */
  alternates?: Partial<Record<RegisteredLocale, string>>
}

export type PageContext<Frontmatter extends object = Record<string, unknown>> = {
  pathname: string
  route: string
  params: Record<string, string>
  rootPrefix: string
  base: string
  site?: string
  url?: string
  meta?: PageMeta
  frontmatter: Frontmatter
  /** Headings of a content page (e.g. `.md`), usable for a table of contents. `[]` for `.vue` pages. */
  headings: readonly PageHeading[]
} & (HasRegisteredLocales extends true ? PageContextI18nRequired : PageContextI18nOptional)

export interface ComponentIdentity {
  filePath: string
  kebabName: string
  pascalName: string
  scopeAttr: string
  baseKebabName?: string
}

export interface ComponentIdentityRegistryOptions {
  rootDir?: string
}

export interface ComponentIdentityRegistry {
  readonly rootDir?: string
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
  transformMeta?: (meta: PageMeta | undefined) => PageMeta | undefined
  styleFileName?: string
  scriptFileName?: string
  rootPrefix?: string
  cleanUrls?: boolean
  indexRoutes?: ReadonlySet<string>
  i18n?: PageI18nConfig
  pageContext?: Partial<PageContext>
  rawHtml?: string
  /** Optional inline SFC source to compile instead of reading `entryFile` from disk (e.g. virtual SFC from a content extension). Keeps `entryFile` as the logical page path and bypasses the disk-path cache. */
  inlineSource?: string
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
