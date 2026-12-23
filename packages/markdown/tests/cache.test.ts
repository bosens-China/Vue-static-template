import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearMarkdownCache, getMarkdownCacheStats } from '../src/cache/index.js'
import { getPages } from '../src/content.js'
import { markdown } from '../src/index.js'

const tempDirs: string[] = []

function makeTempDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-md-cache-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

function makeTransformCtx(dir: string, rel: string) {
  const filePath = path.join(dir, 'src/pages', rel)
  return {
    filePath,
    source: fs.readFileSync(filePath, 'utf-8'),
    root: dir,
    pagesRoot: path.join(dir, 'src/pages'),
    routePath: `/${rel.replace(/\.md$/, '')}`,
    htmlFileName: `${rel.replace(/\.md$/, '')}.html`,
    rootPrefix: './',
    cleanUrls: false,
    explicitBase: null,
  }
}

beforeEach(() => {
  clearMarkdownCache()
})

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('@vue-static-template/markdown internal content cache', () => {
  it('reuses parsed frontmatter and rendered body across inspectPage, transformPage, and getPages', async () => {
    const dir = makeTempDir({
      'src/pages/blog/post.md': `---
title: Cached Post
tags:
  - vue
  - ssg
---

# Cached Post

Intro paragraph.

## Details

Body text.
`,
    })
    const ext = markdown()
    ext.configure!({ root: dir, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null })
    const ctx = makeTransformCtx(dir, 'blog/post.md')

    // 1. inspectPage: parses frontmatter once (miss)
    const inspected = ext.inspectPage!({
      filePath: ctx.filePath,
      source: ctx.source,
      root: dir,
      pagesRoot: ctx.pagesRoot,
    })
    expect(inspected.frontmatter?.title).toBe('Cached Post')
    expect(getMarkdownCacheStats()).toMatchObject({
      frontmatterHits: 0,
      frontmatterMisses: 1,
      renderHits: 0,
      renderMisses: 0,
    })

    // 2. getPages: hits frontmatter cache, parses markdown body once (render miss)
    const pages1 = await getPages('blog/**/*.md', { root: dir })
    expect(pages1).toHaveLength(1)
    expect(pages1[0]?.frontmatter.title).toBe('Cached Post')
    expect(pages1[0]?.headings).toEqual([
      { depth: 1, text: 'Cached Post', id: 'cached-post' },
      { depth: 2, text: 'Details', id: 'details' },
    ])
    expect(getMarkdownCacheStats()).toMatchObject({
      frontmatterHits: 1,
      frontmatterMisses: 1,
      renderHits: 0,
      renderMisses: 1,
    })

    // 3. transformPage: hits BOTH frontmatter cache and render cache
    const transformed = await ext.transformPage(ctx)
    expect(transformed.frontmatter?.title).toBe('Cached Post')
    expect(transformed.html).toContain('<h2 id="details">Details</h2>')
    expect(getMarkdownCacheStats()).toMatchObject({
      frontmatterHits: 2,
      frontmatterMisses: 1,
      renderHits: 1,
      renderMisses: 1,
    })

    // 4. Second getPages call: hits BOTH caches again
    const pages2 = await getPages('blog/**/*.md', { root: dir })
    expect(pages2[0]?.excerpt).toBe('Intro paragraph.')
    expect(getMarkdownCacheStats()).toMatchObject({
      frontmatterHits: 3,
      frontmatterMisses: 1,
      renderHits: 2,
      renderMisses: 1,
    })
  })

  it('misses cache immediately when file content or options change', async () => {
    const dir = makeTempDir({
      'src/pages/a.md': `---\ntitle: V1\n---\n\n# V1\n\n<kbd>A</kbd>\n`,
    })
    const extDefault = markdown()
    extDefault.configure!({
      root: dir,
      pagesDir: 'src/pages',
      cleanUrls: false,
      explicitBase: null,
    })

    const res1 = await extDefault.transformPage(makeTransformCtx(dir, 'a.md'))
    expect(res1.frontmatter?.title).toBe('V1')
    expect(res1.html).toContain('<h1 id="v1">V1</h1>')
    expect(getMarkdownCacheStats()).toMatchObject({
      frontmatterMisses: 1,
      renderMisses: 1,
    })

    // Different option (headingIds: false) -> render miss, frontmatter hit
    const extNoIds = markdown({ headingIds: false })
    const resNoIds = await extNoIds.transformPage(makeTransformCtx(dir, 'a.md'))
    expect(resNoIds.html).toContain('<h1>V1</h1>')
    expect(resNoIds.html).not.toContain('id="v1"')
    expect(getMarkdownCacheStats()).toMatchObject({
      frontmatterHits: 1,
      frontmatterMisses: 1,
      renderHits: 0,
      renderMisses: 2,
    })

    // Different html policy ('escape') -> render miss
    const extEscape = markdown({ html: 'escape' })
    const resEscape = await extEscape.transformPage(makeTransformCtx(dir, 'a.md'))
    expect(resEscape.html).toContain('&lt;kbd&gt;A&lt;/kbd&gt;')
    expect(getMarkdownCacheStats().renderMisses).toBe(3)

    // Edit file on disk -> both frontmatter and render miss immediately
    fs.writeFileSync(
      path.join(dir, 'src/pages/a.md'),
      `---\ntitle: V2\n---\n\n# V2\n\nUpdated.\n`,
      'utf-8',
    )
    const pagesAfterEdit = await getPages('**/*.md', { root: dir })
    expect(pagesAfterEdit[0]?.frontmatter.title).toBe('V2')
    expect(pagesAfterEdit[0]?.excerpt).toBe('Updated.')
    expect(getMarkdownCacheStats()).toMatchObject({
      frontmatterMisses: 2,
      renderMisses: 4,
    })
  })

  it('defensively clones cached frontmatter, meta, and headings so mutations never corrupt cache', async () => {
    const dir = makeTempDir({
      'src/pages/blog/mutate.md': `---
title: Original
tags:
  - alpha
nested:
  count: 1
meta:
  og:type: article
links:
  - rel: alternate
    href: /en
---

# Heading One
`,
    })
    const ext = markdown()
    ext.configure!({ root: dir, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null })
    const ctx = makeTransformCtx(dir, 'blog/mutate.md')

    const first = await ext.transformPage(ctx)
    ;(first.frontmatter as { title: string; tags: string[]; nested: { count: number } }).title =
      'MUTATED'
    ;(first.frontmatter as { tags: string[] }).tags.push('evil')
    ;(first.frontmatter as { nested: { count: number } }).nested.count = 999
    if (first.meta?.meta) first.meta.meta['og:type'] = 'mutated'
    const mutableHeadings = first.headings as Array<{ depth: number; text: string; id: string }>
    if (mutableHeadings[0]) mutableHeadings[0].text = 'MUTATED HEADING'
    mutableHeadings.push({ depth: 2, text: 'Injected', id: 'injected' })

    // Second read from cache must be completely untouched
    const second = await ext.transformPage(ctx)
    expect(second.frontmatter).toEqual({
      title: 'Original',
      tags: ['alpha'],
      nested: { count: 1 },
      meta: { 'og:type': 'article' },
      links: [{ rel: 'alternate', href: '/en' }],
    })
    expect(second.meta?.meta?.['og:type']).toBe('article')
    expect(second.headings).toEqual([{ depth: 1, text: 'Heading One', id: 'heading-one' }])
    expect(getMarkdownCacheStats()).toMatchObject({
      frontmatterHits: 1,
      renderHits: 1,
    })
  })

  it('isolates highlight callbacks and components/containers SFC pipeline from plain getPages() cache', async () => {
    const dir = makeTempDir({
      'src/pages/blog/code.md': `---
title: Code Post
---

# Code Post

:::tip Heads up
Inside container.
:::

\`\`\`ts
const n = 1
\`\`\`
`,
    })
    const hlSpy = vi.fn((code: string, lang: string) => `<pre class="hl-${lang}">${code}</pre>`)
    const extHighlight = markdown({ highlight: hlSpy })
    extHighlight.configure!({
      root: dir,
      pagesDir: 'src/pages',
      cleanUrls: false,
      explicitBase: null,
    })

    // getPages() populates plain metadata cache (no highlight)
    const plainPages = await getPages('blog/**/*.md', { root: dir })
    expect(plainPages[0]?.frontmatter.title).toBe('Code Post')
    expect(hlSpy).not.toHaveBeenCalled()

    // transformPage() with highlight reuses the highlight-agnostic getPages() render entry and only
    // runs the highlighter itself
    const statsBefore = getMarkdownCacheStats()
    const hlRes1 = await extHighlight.transformPage(makeTransformCtx(dir, 'blog/code.md'))
    expect(hlRes1.html).toContain('<pre class="hl-ts">const n = 1</pre>')
    expect(hlSpy).toHaveBeenCalledTimes(1)
    expect(getMarkdownCacheStats().renderMisses).toBe(statsBefore.renderMisses)

    // Second transformPage() with same highlight function hits render cache
    const hlRes2 = await extHighlight.transformPage(makeTransformCtx(dir, 'blog/code.md'))
    expect(hlRes2.html).toContain('<pre class="hl-ts">const n = 1</pre>')
    expect(hlSpy).toHaveBeenCalledTimes(1)

    // Components/containers SFC pipeline stays completely isolated from plain render cache
    const extComp = markdown({
      containers: { tip: '@/components/Callout.vue' },
    })
    extComp.configure!({ root: dir, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null })

    const beforeSfcStats = getMarkdownCacheStats()
    const compRes = await extComp.transformPage(makeTransformCtx(dir, 'blog/code.md'))
    expect(compRes.sfc).toContain('Callout')
    expect(getMarkdownCacheStats().renderMisses).toBe(beforeSfcStats.renderMisses)

    // getPages() with containerNames unwraps containers cleanly and caches under its own key
    const compPages = await getPages('blog/**/*.md', { root: dir })
    expect(compPages[0]?.excerpt).toContain('Inside container.')
  })

  it('preserves validateFrontmatter semantics with cache enabled', async () => {
    const dir = makeTempDir({
      'src/pages/blog/val.md': `---\ntitle: Valid\n---\n\nBody.\n`,
    })
    const validator = vi.fn((data: Record<string, unknown>) => ({
      ...data,
      validated: true,
    }))
    const ext = markdown({ validateFrontmatter: validator })
    ext.configure!({ root: dir, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null })
    const ctx = makeTransformCtx(dir, 'blog/val.md')

    const inspected = ext.inspectPage!({
      filePath: ctx.filePath,
      source: ctx.source,
      root: dir,
      pagesRoot: ctx.pagesRoot,
    })
    const transformed = await ext.transformPage(ctx)
    const pages = await getPages('blog/**/*.md', { root: dir })

    expect(inspected.frontmatter?.validated).toBe(true)
    expect(transformed.frontmatter?.validated).toBe(true)
    expect(pages[0]?.frontmatter.validated).toBe(true)
    // inspectPage -> transformPage -> getPages share one validator run (deduplicated by source)
    expect(validator).toHaveBeenCalledTimes(1)
    // Underlying YAML parsing still only ran once
    expect(getMarkdownCacheStats()).toMatchObject({
      frontmatterHits: 2,
      frontmatterMisses: 1,
      validationHits: 2,
      validationMisses: 1,
    })
  })

  it('normalizes Windows/POSIX path separators and skips caching oversized documents', async () => {
    const dir = makeTempDir({
      'src/pages/blog/slash.md': `---\ntitle: Slash\n---\n\nHello\n`,
    })
    const ext = markdown()
    ext.configure!({ root: dir, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null })
    const posixPath = path.join(dir, 'src/pages/blog/slash.md').replace(/\\/g, '/')
    const winPath = posixPath.replace(/\//g, '\\')
    const source = fs.readFileSync(posixPath, 'utf-8')
    const pagesRoot = path.join(dir, 'src/pages')

    ext.inspectPage!({ filePath: posixPath, source, root: dir, pagesRoot })
    ext.inspectPage!({ filePath: winPath, source, root: dir, pagesRoot })
    expect(getMarkdownCacheStats()).toMatchObject({
      frontmatterHits: 1,
      frontmatterMisses: 1,
      frontmatterSize: 1,
    })

    const huge = `---\ntitle: Huge\n---\n\n${'x'.repeat(270_000)}\n`
    const hugePath = path.join(dir, 'src/pages/blog/huge.md')
    ext.inspectPage!({ filePath: hugePath, source: huge, root: dir, pagesRoot })
    ext.inspectPage!({ filePath: hugePath, source: huge, root: dir, pagesRoot })
    expect(getMarkdownCacheStats()).toMatchObject({
      frontmatterSize: 1,
      frontmatterMisses: 3,
    })
  })
})
