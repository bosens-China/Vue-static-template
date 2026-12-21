import type { PageMeta } from '@vue-static-template/core'

export interface TypedDynamicPagePathEntry<
  Props extends Record<string, unknown> = Record<string, unknown>,
  Params extends Record<string, string> = Record<string, string>,
> {
  params: Params
  props: Props
  meta?: PageMeta
}

export type PagePathsLoader<
  Props extends Record<string, unknown> = Record<string, unknown>,
  Params extends Record<string, string> = Record<string, string>,
> =
  | readonly TypedDynamicPagePathEntry<Props, Params>[]
  | (() =>
      | readonly TypedDynamicPagePathEntry<Props, Params>[]
      | Promise<readonly TypedDynamicPagePathEntry<Props, Params>[]>)

export function definePaths<
  Props extends Record<string, unknown> = Record<string, unknown>,
  Params extends Record<string, string> = Record<string, string>,
>(paths: PagePathsLoader<Props, Params>): PagePathsLoader<Props, Params> {
  return paths
}
