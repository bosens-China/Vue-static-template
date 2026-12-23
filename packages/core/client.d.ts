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
}

export interface PageHeading {
  depth: number
  text: string
  id: string
}

export type ContentHeading = PageHeading

export interface PageContext<Frontmatter extends object = Record<string, unknown>> {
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
}

export type VueStaticPageMeta = PageMeta

declare global {
  interface VueStaticRouteRegistry {
    readonly _brand?: 'VueStaticRouteRegistry'
  }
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

declare module '*.vue' {
  const component: Record<string, unknown>
  export default component
}

declare module '*.css' {}

declare module '*?raw' {
  const src: string
  export default src
}

declare module '*?url' {
  const src: string
  export default src
}

declare module '*?inline' {
  const src: string
  export default src
}

declare module '*.png' {
  const src: string
  export default src
}
declare module '*.jpg' {
  const src: string
  export default src
}
declare module '*.jpeg' {
  const src: string
  export default src
}
declare module '*.jfif' {
  const src: string
  export default src
}
declare module '*.pjpeg' {
  const src: string
  export default src
}
declare module '*.pjp' {
  const src: string
  export default src
}
declare module '*.gif' {
  const src: string
  export default src
}
declare module '*.svg' {
  const src: string
  export default src
}
declare module '*.ico' {
  const src: string
  export default src
}
declare module '*.webp' {
  const src: string
  export default src
}
declare module '*.avif' {
  const src: string
  export default src
}
declare module '*.apng' {
  const src: string
  export default src
}
declare module '*.mp4' {
  const src: string
  export default src
}
declare module '*.webm' {
  const src: string
  export default src
}
declare module '*.ogg' {
  const src: string
  export default src
}
declare module '*.mp3' {
  const src: string
  export default src
}
declare module '*.wav' {
  const src: string
  export default src
}
declare module '*.flac' {
  const src: string
  export default src
}
declare module '*.aac' {
  const src: string
  export default src
}
declare module '*.opus' {
  const src: string
  export default src
}
declare module '*.woff' {
  const src: string
  export default src
}
declare module '*.woff2' {
  const src: string
  export default src
}
declare module '*.eot' {
  const src: string
  export default src
}
declare module '*.ttf' {
  const src: string
  export default src
}
declare module '*.otf' {
  const src: string
  export default src
}
declare module '*.webmanifest' {
  const src: string
  export default src
}
declare module '*.pdf' {
  const src: string
  export default src
}
declare module '*.txt' {
  const src: string
  export default src
}
