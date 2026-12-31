import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { getPages, runWithMarkdownContext } from '../../src/content.js'
import { markdown } from '../../src/index.js'
import { rewriteMarkdownHtmlAndExcerpt } from '../../src/rewrite.js'
import type { MarkdownFrontmatterContext, MarkdownI18nConfig } from '../../src/types.js'

const tempDirs: string[] = []

function makeTempDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-md-i18n-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

const ZH_EN: MarkdownI18nConfig = {
  defaultLocale: 'zh',
  locales: ['zh', 'en'],
  prefixDefaultLocale: false,
}

const ZH_EN_PREFIXED: MarkdownI18nConfig = {
  defaultLocale: 'zh',
  locales: ['zh', 'en'],
  prefixDefaultLocale: true,
}

describe('@vue-static-template/markdown i18n routing', () => {
  it('preserves exact legacy behavior when i18n is not configured', async () => {
    const root = makeTempDir({
      'src/pages/blog/hello.md': '# Hello ZH\n\nBody.',
      'src/pages/en/blog/hello.md': '# Hello EN\n\nBody.',
      'src/pages/en/index.md': '# EN Index\n\nBody.',
    })

    const pages = await runWithMarkdownContext(
      { root, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null },
      () => getPages('**/*.md'),
    )
    const byRoute = new Map(pages.map((p) => [p.route, p]))
    expect(byRoute.has('/blog/hello')).toBe(true)
    expect(byRoute.has('/en/blog/hello')).toBe(true)
    expect(byRoute.has('/en/')).toBe(true)
    expect(byRoute.get('/en/blog/hello')?.path).toBe('/en/blog/hello.html')
    for (const entry of pages) {
      expect('locale' in entry).toBe(false)
    }
  })

  it('derives logical route, locale, and physical path in getPages() when i18n is active', async () => {
    const root = makeTempDir({
      'src/pages/index.md': '# Home ZH\n\nHome.',
      'src/pages/blog/hello.md': '# Hello ZH\n\nZH post.',
      'src/pages/en/index.md': '# Home EN\n\nHome.',
      'src/pages/en/blog/index.md': '# Blog EN\n\nIndex.',
      'src/pages/en/blog/hello.md': '# Hello EN\n\nEN post.',
      'src/pages/blog/en/nested.md': '# Nested\n\nNot a leading locale dir.',
      'src/pages/en.md': '# File named en\n\nNot a directory.',
      'src/pages/zh/guide/intro.md': '# Intro ZH\n\nExplicit default dir.',
    })

    const htmlPages = await runWithMarkdownContext(
      { root, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null, i18n: ZH_EN },
      () => getPages('**/*.md'),
    )
    const pick = (locale: string, route: string) =>
      htmlPages.find((p) => p.locale === locale && p.route === route)

    expect(pick('zh', '/')).toMatchObject({ path: '/index.html', slug: 'index', locale: 'zh' })
    expect(pick('zh', '/blog/hello')).toMatchObject({
      path: '/blog/hello.html',
      slug: 'hello',
      locale: 'zh',
    })
    expect(pick('en', '/')).toMatchObject({ path: '/en/index.html', slug: 'index', locale: 'en' })
    expect(pick('en', '/blog/')).toMatchObject({
      path: '/en/blog/index.html',
      slug: 'index',
      locale: 'en',
    })
    expect(pick('en', '/blog/hello')).toMatchObject({
      path: '/en/blog/hello.html',
      slug: 'hello',
      locale: 'en',
    })
    expect(pick('zh', '/blog/en/nested')).toMatchObject({
      path: '/blog/en/nested.html',
      locale: 'zh',
    })
    expect(pick('zh', '/en')).toMatchObject({ path: '/en.html', slug: 'en', locale: 'zh' })
    expect(pick('zh', '/guide/intro')).toMatchObject({
      path: '/guide/intro.html',
      slug: 'intro',
      locale: 'zh',
    })

    const cleanPages = await runWithMarkdownContext(
      { root, pagesDir: 'src/pages', cleanUrls: true, explicitBase: '/docs/', i18n: ZH_EN },
      () => getPages('**/*.md'),
    )
    const enHello = cleanPages.find((p) => p.locale === 'en' && p.route === '/blog/hello')
    const zhHome = cleanPages.find((p) => p.locale === 'zh' && p.route === '/')
    const enHome = cleanPages.find((p) => p.locale === 'en' && p.route === '/')
    expect(enHello?.path).toBe('/docs/en/blog/hello/')
    expect(zhHome?.path).toBe('/docs/')
    expect(enHome?.path).toBe('/docs/en/')
  })

  it('prefixes defaultLocale physical paths when prefixDefaultLocale is true', async () => {
    const root = makeTempDir({
      'src/pages/index.md': '# Home ZH\n\nBody.',
      'src/pages/blog/hello.md': '# Hello ZH\n\nBody.',
      'src/pages/en/blog/hello.md': '# Hello EN\n\nBody.',
    })

    const pages = await getPages('**/*.md', {
      root,
      pagesDir: 'src/pages',
      cleanUrls: true,
      base: '/app/',
      i18n: ZH_EN_PREFIXED,
    })

    expect(pages.find((p) => p.locale === 'zh' && p.route === '/')?.path).toBe('/app/zh/')
    expect(pages.find((p) => p.locale === 'zh' && p.route === '/blog/hello')?.path).toBe(
      '/app/zh/blog/hello/',
    )
    expect(pages.find((p) => p.locale === 'en' && p.route === '/blog/hello')?.path).toBe(
      '/app/en/blog/hello/',
    )
  })

  it('supports locale-scoped globs and strips (group) segments cleanly', async () => {
    const root = makeTempDir({
      'src/pages/blog/a.md': '# A\n\nBody.',
      'src/pages/en/blog/b.md': '# B\n\nBody.',
      'src/pages/en/(marketing)/blog/c.md': '# C\n\nBody.',
      'src/pages/(marketing)/en/blog/d.md': '# D\n\nBody.',
      'src/pages/(en)/blog/e.md': '# E\n\nBody.',
    })

    await runWithMarkdownContext(
      { root, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null, i18n: ZH_EN },
      async () => {
        const enBlog = await getPages('en/blog/**/*.md')
        expect(enBlog.map((p) => ({ slug: p.slug, route: p.route, locale: p.locale }))).toEqual([
          { slug: 'b', route: '/blog/b', locale: 'en' },
        ])

        const zhBlog = await getPages('blog/**/*.md')
        expect(zhBlog.map((p) => ({ slug: p.slug, route: p.route, locale: p.locale }))).toEqual([
          { slug: 'a', route: '/blog/a', locale: 'zh' },
        ])

        const all = await getPages('**/*.md')
        const bySlug = new Map(all.map((p) => [p.slug, p]))
        expect(bySlug.get('c')).toMatchObject({
          locale: 'en',
          route: '/blog/c',
          path: '/en/blog/c.html',
        })
        expect(bySlug.get('d')).toMatchObject({
          locale: 'zh',
          route: '/en/blog/d',
          path: '/en/blog/d.html',
        })
        expect(bySlug.get('e')).toMatchObject({
          locale: 'zh',
          route: '/blog/e',
          path: '/blog/e.html',
        })
      },
    )
  })

  it('rewrites internal .md links under <locale>/ without double-prefixing or breaking non-.md links', () => {
    const root = makeTempDir({
      'src/pages/blog/a.md': '# ZH A',
      'src/pages/en/index.md': '# EN Home',
      'src/pages/en/blog/index.md': '# EN Blog',
      'src/pages/en/blog/a.md': '# EN A',
      'src/pages/en/blog/b.md': '# EN B',
    })
    const pagesRoot = path.join(root, 'src/pages')
    const filePath = path.join(pagesRoot, 'en/blog/a.md')
    const html = [
      '<a href="./b.md">next</a>',
      '<a href="./b.md#sec">hash</a>',
      '<a href="./index.md">dir</a>',
      '<a href="../index.md">en-home</a>',
      '<a href="../../blog/a.md">zh-a</a>',
      '<a href="/en/blog/b.md">abs</a>',
      '<a href="../../playground/">playground</a>',
      '<a href="../">parent</a>',
    ].join('')

    const standard = rewriteMarkdownHtmlAndExcerpt({
      html,
      frontmatter: {},
      i18n: ZH_EN,
      ctx: { root, filePath, pagesRoot, rootPrefix: '../../', cleanUrls: false },
    })
    expect(standard.html).toContain('href="../../en/blog/b.html"')
    expect(standard.html).toContain('href="../../en/blog/b.html#sec"')
    expect(standard.html).toContain('href="../../en/blog/index.html"')
    expect(standard.html).toContain('href="../../en/index.html"')
    expect(standard.html).toContain('href="../../blog/a.html"')
    expect(standard.html).not.toContain('/en/en/')
    expect(standard.html).toContain('href="../../playground/"')
    expect(standard.html).toContain('href="../"')

    const clean = rewriteMarkdownHtmlAndExcerpt({
      html,
      frontmatter: {},
      i18n: ZH_EN,
      ctx: { root, filePath, pagesRoot, rootPrefix: '../../../', cleanUrls: true },
    })
    expect(clean.html).toContain('href="../../../en/blog/b/"')
    expect(clean.html).toContain('href="../../../en/blog/b/#sec"')
    expect(clean.html).toContain('href="../../../en/blog/"')
    expect(clean.html).toContain('href="../../../en/"')
    expect(clean.html).toContain('href="../../../blog/a/"')
    expect(clean.html).toContain('href="../../playground/"')
    expect(clean.html).toContain('href="../"')

    const withBase = rewriteMarkdownHtmlAndExcerpt({
      html,
      frontmatter: {},
      i18n: ZH_EN,
      ctx: { root, filePath, pagesRoot, rootPrefix: '/site/', cleanUrls: true },
    })
    expect(withBase.html).toContain('href="/site/en/blog/b/"')
    expect(withBase.html).toContain('href="/site/blog/a/"')
    expect(withBase.html).not.toContain('/site/en/en/')
  })

  it('prefixes root-side internal .md links when prefixDefaultLocale is true and preserves i18n in transformPage', async () => {
    const root = makeTempDir({
      'src/pages/blog/a.md': `---\ntitle: ZH A\n---\n\n[Next](./b.md) and [EN](../en/blog/b.md)\n`,
      'src/pages/blog/b.md': `---\ntitle: ZH B\n---\n\nBody.\n`,
      'src/pages/en/blog/b.md': `---\ntitle: EN B\n---\n\nBody.\n`,
    })
    const seen: MarkdownFrontmatterContext[] = []
    const ext = markdown({
      validateFrontmatter(data, ctx) {
        seen.push(ctx)
        return data
      },
    })
    const pagesRoot = path.join(root, 'src/pages')
    const zhFile = path.join(pagesRoot, 'blog/a.md')
    const enFile = path.join(pagesRoot, 'en/blog/b.md')

    const configCtx = {
      root,
      pagesDir: 'src/pages',
      cleanUrls: false,
      explicitBase: null,
      i18n: ZH_EN_PREFIXED,
    }
    ext.configure?.(configCtx)

    const zhTransformed = await ext.transformPage({
      filePath: zhFile,
      source: fs.readFileSync(zhFile, 'utf-8'),
      root,
      pagesRoot,
      routePath: '/zh/blog/a',
      htmlFileName: 'zh/blog/a.html',
      rootPrefix: '../../',
      cleanUrls: false,
      explicitBase: null,
    })
    expect(zhTransformed.html).toContain('href="../../zh/blog/b.html"')
    expect(zhTransformed.html).toContain('href="../../en/blog/b.html"')

    const enInspected = ext.inspectPage?.({
      filePath: enFile,
      source: fs.readFileSync(enFile, 'utf-8'),
      root,
      pagesRoot,
    })
    expect(enInspected?.frontmatter?.title).toBe('EN B')

    const pages = await getPages('en/blog/**/*.md')
    expect(pages).toHaveLength(1)
    expect(pages[0]).toMatchObject({ locale: 'en', route: '/blog/b', path: '/en/blog/b.html' })
    expect(seen.some((c) => c.filePath === enFile && c.route === '/blog/b')).toBe(true)
    expect(seen.filter((c) => c.filePath === enFile)).toHaveLength(1)
  })

  it('isolates i18n context across runWithContext and components cache keys', async () => {
    const root = makeTempDir({
      'src/pages/blog/a.md': '[Next](./b.md)\n',
      'src/pages/blog/b.md': '# B\n',
      'src/pages/en/blog/a.md': '[Next](./b.md)\n',
      'src/pages/en/blog/b.md': '# EN B\n',
    })
    const ext = markdown({
      components: {
        a: {
          component: './Link.vue',
          props: (ctx) => ({ to: ctx.href }),
        },
      },
    })
    const pagesRoot = path.join(root, 'src/pages')
    const zhFile = path.join(pagesRoot, 'blog/a.md')
    const source = fs.readFileSync(zhFile, 'utf-8')
    const baseTransform = {
      filePath: zhFile,
      source,
      root,
      pagesRoot,
      routePath: '/blog/a',
      htmlFileName: 'blog/a.html',
      rootPrefix: '../../',
      cleanUrls: false,
      explicitBase: null,
    }

    const unprefixedCtx = {
      root,
      pagesDir: 'src/pages',
      cleanUrls: false,
      explicitBase: null,
      i18n: ZH_EN,
    }
    const prefixedCtx = {
      root,
      pagesDir: 'src/pages',
      cleanUrls: false,
      explicitBase: null,
      i18n: ZH_EN_PREFIXED,
    }
    const unprefixed = await ext.runWithContext!(unprefixedCtx, () =>
      ext.transformPage(baseTransform),
    )
    const prefixed = await ext.runWithContext!(prefixedCtx, () => ext.transformPage(baseTransform))
    const disabled = await ext.runWithContext!(
      { root, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null },
      () => getPages('en/blog/**/*.md'),
    )

    expect(unprefixed.html).toContain('href="../../blog/b.html"')
    expect(prefixed.html).toContain('href="../../zh/blog/b.html"')
    expect(unprefixed.sfc).toContain('../../blog/b.html')
    expect(prefixed.sfc).toContain('../../zh/blog/b.html')
    expect(disabled.map((p) => p.route)).toEqual(['/en/blog/a', '/en/blog/b'])
    expect(disabled.every((p) => !('locale' in p))).toBe(true)
  })

  it('ignores stale lastContext from an unrelated root when getPages() receives an explicit root', async () => {
    const rootA = makeTempDir({ 'src/pages/a.md': '---\ntitle: A\n---\n\nA.' })
    const rootB = makeTempDir({ 'src/pages/blog/hello.md': '# Hello\n\nNo frontmatter.' })
    const extA = markdown({
      validateFrontmatter() {
        throw new Error('must not leak across roots')
      },
    })
    extA.configure?.({
      root: rootA,
      pagesDir: 'src/pages',
      cleanUrls: true,
      explicitBase: '/a/',
      i18n: ZH_EN_PREFIXED,
    })

    const pages = await getPages('**/*.md', { root: rootB, pagesDir: 'src/pages' })
    expect(pages).toHaveLength(1)
    expect(pages[0]).toMatchObject({ route: '/blog/hello', path: '/blog/hello.html' })
    expect('locale' in pages[0]!).toBe(false)
  })
})
