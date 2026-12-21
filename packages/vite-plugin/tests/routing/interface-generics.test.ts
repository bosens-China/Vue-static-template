import { describe, expect, expectTypeOf, it } from 'vitest'
import type { PageContext } from '@vue-static-template/core'
import { usePage } from '@vue-static-template/core'
import type { MarkdownPageEntry } from '../../../markdown/src/types.js'
import type { getPages } from '../../../markdown/src/content.js'
import { definePaths, type PagePathsLoader } from '../../src/routing/define-paths.js'

interface ArticleProps {
  title: string
  draft?: boolean
  tags: string[]
}

interface ArticleParams {
  slug: string
  version: number
}

interface GenericMeta<T> {
  value: T
  label?: string
}

type PostMeta = {
  author: string
  summary?: string
}

interface WithTimestamp {
  updatedAt: string
}

type CombinedFrontmatter = ArticleProps & WithTimestamp

describe('natural TypeScript interface generics (no implicit index signature required)', () => {
  it('accepts plain interface, type, optional, generic, and intersection types across definePaths/usePage/PageContext/getPages/MarkdownPageEntry', () => {
    const loader = definePaths<ArticleProps, ArticleParams>([
      {
        params: { slug: 'hello', version: 1 },
        props: { title: 'Hello', tags: ['vue'] },
      },
    ])
    expect(loader).toHaveLength(1)

    const asyncLoader = definePaths<GenericMeta<number>, ArticleParams>(async () => [
      {
        params: { slug: 'v2', version: 2 },
        props: { value: 42 },
      },
    ])
    expectTypeOf(asyncLoader).toEqualTypeOf<PagePathsLoader<GenericMeta<number>, ArticleParams>>()

    const combinedLoader = definePaths<CombinedFrontmatter, { slug: string }>([
      {
        params: { slug: 'merged' },
        props: { title: 'Merged', tags: [], updatedAt: '2026-12-21' },
      },
    ])
    expect(combinedLoader).toHaveLength(1)

    const typeLoader = definePaths<PostMeta, { id: string }>([
      {
        params: { id: '1' },
        props: { author: 'Ada' },
      },
    ])
    expect(typeLoader).toHaveLength(1)

    // Verify type-level signatures for usePage, PageContext, getPages, MarkdownPageEntry
    type UsePageFn = typeof usePage
    type _CheckUsePageInterface = ReturnType<
      <T extends ArticleProps>() => ReturnType<typeof usePage<T>>
    >
    type _CheckPageContext = PageContext<ArticleProps>
    type _CheckPageContextGeneric = PageContext<GenericMeta<string>>
    type _CheckPageContextIntersection = PageContext<CombinedFrontmatter>
    type _CheckMdEntry = MarkdownPageEntry<ArticleProps>
    type _CheckGetPages = ReturnType<typeof getPages<ArticleProps>>

    expectTypeOf<UsePageFn>().toBeFunction()
    expectTypeOf<_CheckUsePageInterface['frontmatter']>().toMatchTypeOf<ArticleProps>()
    expectTypeOf<_CheckPageContext['frontmatter']>().toEqualTypeOf<ArticleProps>()
    expectTypeOf<_CheckPageContextGeneric['frontmatter']>().toEqualTypeOf<GenericMeta<string>>()
    expectTypeOf<
      _CheckPageContextIntersection['frontmatter']
    >().toEqualTypeOf<CombinedFrontmatter>()
    expectTypeOf<_CheckMdEntry['frontmatter']>().toEqualTypeOf<ArticleProps>()
    expectTypeOf<_CheckGetPages>().toEqualTypeOf<Promise<MarkdownPageEntry<ArticleProps>[]>>()
  })

  it('rejects non-string/number route params, non-object props, and invalid frontmatter generics', () => {
    // @ts-expect-error boolean route param is not assignable to string | number
    type _BadBoolParam = PagePathsLoader<ArticleProps, { active: boolean }>
    // @ts-expect-error nested object route param is not assignable to string | number
    type _BadObjParam = PagePathsLoader<ArticleProps, { nested: { id: string } }>
    // @ts-expect-error primitive Props is not assignable to object
    type _BadPrimitiveProps = PagePathsLoader<string, ArticleParams>
    // @ts-expect-error primitive Frontmatter is not assignable to object
    type _BadPageContext = PageContext<number>
    // @ts-expect-error primitive Frontmatter is not assignable to object
    type _BadMdEntry = MarkdownPageEntry<boolean>

    expect(true).toBe(true)
  })
})
