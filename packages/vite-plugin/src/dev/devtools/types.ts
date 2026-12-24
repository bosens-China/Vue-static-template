import type { BuildTimingsSummary } from '../../types.js'

/**
 * - `static`: the component itself has no client state or browser logic (0 B own logic; it may only
 *   boot child component inits).
 * - `erased`: interactive, but reactive state was proven local and erased at compile time (0 B shared runtime).
 * - `runtime`: the shared `@vue-static-template/core/reactivity` kernel is required.
 */
export type ReactivityTier = 'static' | 'erased' | 'runtime'

/**
 * Reason code reported by `inspectSfcReactivity()` from `@vue-static-template/core`, e.g.
 * `REACTIVITY_API`, `NON_PRIMITIVE_REF`, `SHALLOW_REF`, `EXTERNAL_COMPOSABLE`, `REF_ESCAPE`,
 * `IMPURE_COMPUTED`, `REACTIVE_PROPS` or `UNSAFE_REF_USAGE`.
 */
export type ReactivityReasonCode = string

export interface ReactivityReason {
  code: ReactivityReasonCode
  message: string
  /** Offending identifier (e.g. `watch`, `items`, `useCounter`). */
  symbol?: string
  /** 1-based line inside the `.vue` file. */
  line?: number
  /** 1-based column inside the `.vue` file. */
  column?: number
  /** `true` when the reason is inferred (the compiler fell back without a syntactic trigger). */
  inferred?: boolean
  /** Optional, non-intrusive suggestion for reducing runtime overhead or enabling erasure. */
  hint?: string
}

export interface RuntimeAttributionStep {
  /** Project-relative `.vue` path (or script path when no `.vue` source file exists). */
  file: string
  kind: 'page' | 'layout' | 'component'
  tier: ReactivityTier | 'unknown'
}

export interface PageRuntimeAttribution {
  /** Dependency chain from the page entry through layouts/components to the runtime trigger. */
  chain: RuntimeAttributionStep[]
  /** Project-relative file that pulls in the shared reactivity runtime. */
  file: string
  /**
   * Compiler-reported reasons explaining why `file` requires the shared reactivity runtime.
   * Populated when `includeCode: true`; in compact mode, look up `components[].reasons` by `file`.
   */
  reasons?: ReactivityReason[]
}

export interface ErasedBinding {
  symbol: string
  kind: 'ref' | 'computed'
  line: number
}

export interface PageInspection {
  routePath: string
  htmlFileName: string
  /** Project-relative entry `.vue` / content file. */
  entryFile: string
  htmlBytes: number
  cssBytes: number
  jsBytes: number
  /** Bytes of eagerly loaded JS scripts (reachable via static imports from page entry). */
  initialJsBytes: number
  /** Bytes of lazily hydrated component scripts (only loaded via dynamic `import()`). */
  lazyJsBytes: number
  /** Project-relative `.vue` files (or script filenames) lazily hydrated on this page. */
  lazyComponents: string[]
  /** `true` when the page ships 0 B of client JS. */
  isStatic: boolean
  /** `true` when any page script imports the shared reactivity runtime. */
  usesReactivityRuntime: boolean
  /** Project-relative `.vue` files that contributed to this page. Populated when `includeCode: true`. */
  usedFiles?: string[]
  /** Runtime dependency chains explaining why this page ships the shared reactivity kernel. */
  runtimeAttributions: PageRuntimeAttribution[]
}

export interface ComponentInspection {
  /** Project-relative `.vue` path. */
  file: string
  kind: 'page' | 'layout' | 'component'
  /** `unknown` when the file could not be parsed or compiled standalone and no page script mapped to it. */
  tier: ReactivityTier | 'unknown'
  reasons: ReactivityReason[]
  /** Reactive bindings that were erased at compile time (only populated for `erased`). */
  erasedBindings: ErasedBinding[]
  /** Full SFC source; populated only when `includeCode: true`. */
  source?: string
  /** Standalone compiled HTML; populated only when `includeCode: true`. */
  html?: string
  /** Standalone compiled JS; populated only when `includeCode: true`. */
  js?: string
  /** Standalone compiled CSS; populated only when `includeCode: true`. */
  css?: string
  htmlBytes: number
  jsBytes: number
  cssBytes: number
  /** Set when the standalone component compile failed (e.g. it requires props or compile-only macros). */
  compileError?: string
}

export interface SiteInspectionSummary {
  pages: number
  staticPages: number
  runtimePages: number
  components: number
  staticComponents: number
  erasedComponents: number
  runtimeComponents: number
  unknownComponents: number
}

export interface SiteInspection {
  version: 1
  /** Distinguishes unbundled in-memory/dev estimates from production Rolldown/Lightning CSS output. */
  metricsKind: 'dev-estimate'
  /** Resolved Vite `base`. */
  base: string
  summary: SiteInspectionSummary
  pages: PageInspection[]
  components: ComponentInspection[]
  /** Present only when `inspectSite({ timings: true })` was requested. */
  timings?: BuildTimingsSummary
}
