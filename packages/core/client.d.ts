export interface Ref<T = unknown> {
  value: T
}

export interface ComputedRef<T = unknown> {
  readonly value: T
}

export type MaybeRef<T = unknown> = T | Ref<T> | ComputedRef<T>
export type MaybeRefOrGetter<T = unknown> = MaybeRef<T> | (() => T)

export interface TemplateRef<T extends Element | null = Element | null> {
  readonly value: T
}

export interface PageMeta {
  title?: string
  description?: string
  lang?: string
  meta?: Record<string, string>
}

export type VueStaticPageMeta = PageMeta

declare global {
  function defineProps<T extends object>(): T
  function defineEmits<T extends Record<string, unknown[]>>(): <K extends keyof T>(
    event: K,
    ...args: T[K]
  ) => void
  function defineSlots<T extends Record<string, (props: never) => unknown>>(): T
}
