import type { HasRegisteredLocales, PageMeta, RegisteredLocale } from '@vue-static-template/core'

export interface TypedDynamicPagePathEntry<
  Props extends object = Record<string, unknown>,
  Params extends { readonly [K in keyof Params]: string | number } = Record<string, string>,
> {
  params: Params
  props: Props
  meta?: PageMeta
}

export type PagePathsContext = HasRegisteredLocales extends true
  ? { readonly locale: RegisteredLocale }
  : { readonly locale?: RegisteredLocale }

export type PagePathsLoader<
  Props extends object = Record<string, unknown>,
  Params extends { readonly [K in keyof Params]: string | number } = Record<string, string>,
> =
  | readonly TypedDynamicPagePathEntry<Props, Params>[]
  | ((
      ctx: PagePathsContext,
    ) =>
      | readonly TypedDynamicPagePathEntry<Props, Params>[]
      | Promise<readonly TypedDynamicPagePathEntry<Props, Params>[]>)

export function definePaths<
  Props extends object = Record<string, unknown>,
  Params extends { readonly [K in keyof Params]: string | number } = Record<string, string>,
>(paths: PagePathsLoader<Props, Params>): PagePathsLoader<Props, Params> {
  return paths
}
