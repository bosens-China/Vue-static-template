import type { ImportDeclaration } from 'oxc-parser'
import type { ScannedStaticImport } from './runtime/adapter.js'
import type { PageContext, PageMeta, RegisteredLocale } from './types.js'
import type { TemplateRef } from './runtime/reactivity.js'
export {
  computed,
  effect,
  isRef,
  nextTick,
  onWatcherCleanup,
  ref,
  shallowRef,
  toValue,
  unref,
  useModel,
  watch,
  watchEffect,
  type ComputedRef,
  type MaybeRef,
  type MaybeRefOrGetter,
  type OnCleanup,
  type Ref,
  type ShallowRef,
  type TemplateRef,
  type WatchCallback,
  type WatchEffectOptions,
  type WatchFlush,
  type WatchOptions,
  type WatchSource,
  type WatchStopHandle,
} from './runtime/reactivity.js'

type DomElement = typeof globalThis extends { Element: { prototype: infer E } } ? E : unknown
type DomHtmlElement = typeof globalThis extends { HTMLElement: { prototype: infer E } }
  ? E
  : unknown
type DomRoot = typeof globalThis extends {
  Element: { prototype: infer E }
  Document: { prototype: infer D }
}
  ? E | D
  : unknown

export const REACTIVITY_RUNTIME_PACKAGE = '@vue-static-template/core/reactivity'
export const DOM_RUNTIME_PACKAGE = '@vue-static-template/core/dom'

export const FRAMEWORK_MACRO_SOURCES: ReadonlySet<string> = new Set([
  'vite-plugin-vue-static',
  'vite-plugin-vue-static/reactivity',
  '@vue-static-template/node',
  '@vue-static-template/node/reactivity',
  '@vue-static-template/core',
  '@vue-static-template/core/browser',
  REACTIVITY_RUNTIME_PACKAGE,
])

export const REACTIVITY_RUNTIME_SYMBOLS: ReadonlySet<string> = new Set([
  'ref',
  'shallowRef',
  'computed',
  'effect',
  'nextTick',
  'watch',
  'watchEffect',
  'onWatcherCleanup',
  'isRef',
  'unref',
  'toValue',
  'useModel',
])

export const COMPILE_TIME_ONLY_SYMBOLS: ReadonlySet<string> = new Set([
  'useTemplateRef',
  'useId',
  'usePage',
  'href',
  'definePageMeta',
  'defineProps',
  'defineEmits',
  'defineSlots',
  'defineModel',
  'defineAsyncComponent',
  'hydrateOnVisible',
  'hydrateOnIdle',
  'hydrateOnInteraction',
  'hydrateOnMediaQuery',
])

export const ALLOWED_COMPILE_TIME_SYMBOLS: ReadonlySet<string> = new Set([
  ...REACTIVITY_RUNTIME_SYMBOLS,
  ...COMPILE_TIME_ONLY_SYMBOLS,
])

export function findCompileOnlyMacroImports(imports: readonly ScannedStaticImport[]): string[] {
  const forbidden = new Set<string>()
  for (const imp of imports) {
    if (imp.isTypeOnly || !FRAMEWORK_MACRO_SOURCES.has(imp.source)) continue
    for (const name of imp.named) {
      if (COMPILE_TIME_ONLY_SYMBOLS.has(name)) {
        forbidden.add(name)
      }
    }
  }
  return [...forbidden]
}

export function getImportedSpecifierName(
  imported: { type: 'Identifier'; name: string } | { type: 'Literal'; value: string },
): string {
  return imported.type === 'Identifier' ? imported.name : imported.value
}

export function hasRuntimeImportSpecifier(stmt: ImportDeclaration): boolean {
  if (stmt.specifiers.length === 0) return true
  const isFrameworkSource = FRAMEWORK_MACRO_SOURCES.has(stmt.source.value)
  return stmt.specifiers.some((s) => {
    if (s.type !== 'ImportSpecifier') return true
    if (s.importKind === 'type') return false
    return !(
      isFrameworkSource && ALLOWED_COMPILE_TIME_SYMBOLS.has(getImportedSpecifierName(s.imported))
    )
  })
}

export function rewriteFrameworkMacroImport(
  stmt: ImportDeclaration,
  targetSource: string,
): { matched: false } | { matched: true; code: string | null } {
  const hasCompileTimeSpec =
    FRAMEWORK_MACRO_SOURCES.has(stmt.source.value) &&
    stmt.specifiers.some(
      (s) =>
        s.type === 'ImportSpecifier' &&
        s.importKind !== 'type' &&
        ALLOWED_COMPILE_TIME_SYMBOLS.has(getImportedSpecifierName(s.imported)),
    )
  if (!hasCompileTimeSpec) return { matched: false }

  const parts: string[] = []
  const namedParts: string[] = []
  for (const s of stmt.specifiers) {
    if (s.type === 'ImportDefaultSpecifier') {
      parts.push(s.local.name)
    } else if (s.type === 'ImportNamespaceSpecifier') {
      parts.push(`* as ${s.local.name}`)
    } else if (s.type === 'ImportSpecifier' && s.importKind !== 'type') {
      const importedName = getImportedSpecifierName(s.imported)
      if (ALLOWED_COMPILE_TIME_SYMBOLS.has(importedName)) continue
      const importedText =
        s.imported.type === 'Identifier' ? s.imported.name : JSON.stringify(s.imported.value)
      namedParts.push(
        importedName === s.local.name && s.imported.type === 'Identifier'
          ? importedText
          : `${importedText} as ${s.local.name}`,
      )
    }
  }
  if (namedParts.length > 0) parts.push(`{ ${namedParts.join(', ')} }`)
  return {
    matched: true,
    code: parts.length > 0 ? `import ${parts.join(', ')} from ${targetSource}` : null,
  }
}

function compileTimeOnlyError(name: string): Error {
  return new Error(
    `\`${name}()\` is a Vue Static Template compile-time primitive/macro and can only be used inside \`.vue\` \`<script setup lang="ts">\` files.`,
  )
}

export function useTemplateRef<T extends DomElement = DomHtmlElement>(
  _key: string,
): TemplateRef<T | null> {
  throw compileTimeOnlyError('useTemplateRef')
}

export function useId(): string {
  throw compileTimeOnlyError('useId')
}

export function usePage<
  Frontmatter extends object = Record<string, unknown>,
>(): PageContext<Frontmatter> {
  throw compileTimeOnlyError('usePage')
}

type RegisteredRouteMap = globalThis.VueStaticRouteRegistry extends {
  routes: infer M extends Record<string, object>
}
  ? M
  : [keyof globalThis.VueStaticInferredRouteMap] extends [never]
    ? never
    : globalThis.VueStaticInferredRouteMap

type IsEmptyParams<P> = [keyof P] extends [never]
  ? true
  : [P[keyof P]] extends [never]
    ? true
    : false

type WithSuffix<R extends string> = R | `${R}?${string}` | `${R}#${string}`

type BaseRouteOf<R extends string> = R extends `${infer B}#${string}`
  ? B extends `${infer P}?${string}`
    ? P
    : B
  : R extends `${infer P}?${string}`
    ? P
    : R

export type HrefRoutePattern = [RegisteredRouteMap] extends [never]
  ? string
  : WithSuffix<Extract<keyof RegisteredRouteMap, string>>

export type HrefStaticRoutePattern = [RegisteredRouteMap] extends [never]
  ? string
  : {
      [K in Extract<keyof RegisteredRouteMap, string>]: IsEmptyParams<
        RegisteredRouteMap[K]
      > extends true
        ? K
        : never
    }[Extract<keyof RegisteredRouteMap, string>]

export type HrefParamsTuple<R extends string> = [RegisteredRouteMap] extends [never]
  ? [params?: Record<string, string | number>]
  : BaseRouteOf<R> extends keyof RegisteredRouteMap
    ? IsEmptyParams<RegisteredRouteMap[BaseRouteOf<R>]> extends true
      ? []
      : [params: RegisteredRouteMap[BaseRouteOf<R>]]
    : [params?: Record<string, string | number>]

export interface HrefFunction {
  <R extends HrefRoutePattern>(route: R, ...params: HrefParamsTuple<R>): string
  locale<R extends HrefRoutePattern>(
    locale: RegisteredLocale,
    route: R,
    ...params: HrefParamsTuple<R>
  ): string
}

function hrefImpl<R extends HrefRoutePattern>(_route: R, ..._params: HrefParamsTuple<R>): string {
  throw compileTimeOnlyError('href')
}

hrefImpl.locale = function hrefLocale<R extends HrefRoutePattern>(
  _locale: RegisteredLocale,
  _route: R,
  ..._params: HrefParamsTuple<R>
): string {
  throw compileTimeOnlyError('href.locale')
}

export const href: HrefFunction = hrefImpl

export function definePageMeta(_meta: PageMeta): void {
  throw compileTimeOnlyError('definePageMeta')
}

export interface HydrateVisibleOptions {
  root?: DomRoot | null
  rootMargin?: string
  threshold?: number | number[]
}

export interface HydrationStrategy {
  readonly __vstHydrateStrategy?: 'visible' | 'idle' | 'interaction' | 'mediaQuery'
}

type UnwrapAsyncComponent<M> = M extends { default: infer C } ? C : M

export type AsyncComponentLoader<M = Record<string, unknown>> = () => Promise<M>

export interface AsyncComponentOptions<M = Record<string, unknown>> {
  loader: AsyncComponentLoader<M>
  hydrate: HydrationStrategy
}

export function defineAsyncComponent<M = Record<string, unknown>>(
  _options: AsyncComponentOptions<M>,
): UnwrapAsyncComponent<M> {
  throw compileTimeOnlyError('defineAsyncComponent')
}

export function hydrateOnVisible(_options?: HydrateVisibleOptions): HydrationStrategy {
  throw compileTimeOnlyError('hydrateOnVisible')
}

export function hydrateOnIdle(_maxTimeout?: number): HydrationStrategy {
  throw compileTimeOnlyError('hydrateOnIdle')
}

/** Common trigger events for editor completion; any other DOM event name is accepted too. */
export type HydrateInteraction =
  | 'click'
  | 'pointerdown'
  | 'pointerenter'
  | 'pointerover'
  | 'touchstart'
  | 'focusin'
  | 'keydown'
  | 'input'
  | (string & {})

export function hydrateOnInteraction(
  _events: HydrateInteraction | readonly HydrateInteraction[],
): HydrationStrategy {
  throw compileTimeOnlyError('hydrateOnInteraction')
}

export function hydrateOnMediaQuery(_query: string): HydrationStrategy {
  throw compileTimeOnlyError('hydrateOnMediaQuery')
}
