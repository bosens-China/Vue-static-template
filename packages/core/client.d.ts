/// <reference path="./ambient.d.ts" />

import type {
  ComputedRef as VueComputedRef,
  Ref as VueRef,
  ShallowRef as VueShallowRef,
} from '@vue/reactivity'

export interface Ref<T = unknown, S = T> extends VueRef<T, S> {
  get value(): T
  set value(_: S)
}

export interface ShallowRef<T = unknown, S = T> extends VueShallowRef<T, S> {
  get value(): T
  set value(_: S)
}

export interface ComputedRef<T = unknown> extends VueComputedRef<T> {
  readonly value: T
}

export type MaybeRef<T = unknown> = T | Ref<T> | ShallowRef<T> | ComputedRef<T>
export type MaybeRefOrGetter<T = unknown> = MaybeRef<T> | (() => T)

export type TemplateRef<T extends Element | null = Element | null> = Readonly<VueShallowRef<T>>

export interface PageMeta {
  title?: string
  description?: string
  lang?: string
  canonical?: string
  meta?: Record<string, string>
  links?: ReadonlyArray<Record<string, string>>
  locales?: false | readonly RegisteredLocale[]
}

export interface PageHeading {
  depth: number
  text: string
  id: string
}

export type ContentHeading = PageHeading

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
  locale: RegisteredLocale
  locales: readonly RegisteredLocale[]
  defaultLocale: RegisteredLocale
  alternates: Partial<Record<RegisteredLocale, string>>
}

interface PageContextI18nOptional {
  locale?: RegisteredLocale
  locales?: readonly RegisteredLocale[]
  defaultLocale?: RegisteredLocale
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
  headings: readonly PageHeading[]
} & (HasRegisteredLocales extends true ? PageContextI18nRequired : PageContextI18nOptional)

export type VueStaticPageMeta = PageMeta

declare global {
  interface VueStaticRouteRegistry {
    readonly _brand?: 'VueStaticRouteRegistry'
  }
  interface VueStaticInferredRouteMap {}
  function defineProps<T extends object>(): T
  function defineEmits<T extends (...args: never[]) => void>(): T
  function defineEmits<T extends { [K in keyof T]: readonly unknown[] }>(): <K extends keyof T>(
    event: K,
    ...args: T[K]
  ) => void
  function defineSlots<T extends { [K in keyof T]?: ((props: never) => unknown) | undefined }>(): T
  function defineModel<T = unknown>(): Ref<T | undefined>
  function defineModel<T>(options: { required: true; default?: T }): Ref<T>
  function defineModel<T>(options: { default: T; required?: boolean }): Ref<T>
  function defineModel<T = unknown>(options: {
    default?: T
    required?: boolean
  }): Ref<T | undefined>
  function defineModel<T = unknown>(name: string): Ref<T | undefined>
  function defineModel<T>(name: string, options: { required: true; default?: T }): Ref<T>
  function defineModel<T>(name: string, options: { default: T; required?: boolean }): Ref<T>
  function defineModel<T = unknown>(
    name: string,
    options: { default?: T; required?: boolean },
  ): Ref<T | undefined>
}
