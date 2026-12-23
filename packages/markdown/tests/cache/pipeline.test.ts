import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { VueStaticCompileError } from '@vue-static-template/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getCachedRenderedBody } from '../../src/cache/body.js'
import { clearMarkdownCache, getMarkdownCacheStats } from '../../src/cache/index.js'
import { getPages } from '../../src/content.js'
import { markdown } from '../../src/index.js'
import { renderMarkdownBody } from '../../src/render.js'

const tempDirs: string[] = []

function makeTempDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-md-pipe-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

function makeCtx(dir: string, rel: string, extra: { rootPrefix?: string; prefix?: string } = {}) {
  const filePath = path.join(dir, 'src/pages', rel)
  const prefix = extra.prefix ?? '/assets/'
  return {
    filePath,
    source: fs.readFileSync(filePath, 'utf-8'),
    root: dir,
    pagesRoot: path.join(dir, 'src/pages'),
    routePath: '/post',
    htmlFileName: 'post.html',
    rootPrefix: extra.rootPrefix ?? '../',
    cleanUrls: true,
    explicitBase: null,
    resolveAssetUrl: (abs: string) => `${prefix}${path.basename(abs)}`,
  }
}

function configure(ext: ReturnType<typeof markdown>, dir: string) {
  ext.configure!({ root: dir, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null })
}

beforeEach(() => clearMarkdownCache())

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

const POST = [
  '---',
  'title: Post',
  '---',
  '',
  '# Post',
  '',
  'Intro text.',
  '',
  ':::tip Heads up',
  'Inside tip.',
  ':::',
  '',
  '```ts title="a.ts"',
  'const a = 1',
  '```',
  '',
].join('\n')

describe('components / containers pipeline cache', () => {
  it('reuses rendered output and highlights across repeated transformPage calls', async () => {
    const dir = makeTempDir({ 'src/pages/post.md': POST })
    const highlight = vi.fn((code: string, lang: string) => `<pre data-l="${lang}">${code}</pre>`)
    const ext = markdown({
      highlight,
      components: { code: '@/components/Code.vue' },
      containers: { tip: '@/components/Tip.vue' },
    })

    const first = await ext.transformPage(makeCtx(dir, 'post.md'))
    expect(getMarkdownCacheStats()).toMatchObject({ componentsHits: 0, componentsMisses: 1 })
    expect(highlight).toHaveBeenCalledTimes(1)

    const second = await ext.transformPage(makeCtx(dir, 'post.md'))
    expect(getMarkdownCacheStats()).toMatchObject({ componentsHits: 1, componentsMisses: 1 })
    expect(highlight).toHaveBeenCalledTimes(1)
    expect(second).toEqual(first)
    expect(second.sfc).toContain('@/components/Tip.vue')

    // Cached results are defensive copies.
    ;(second.headings as unknown as Array<{ text: string }>)[0]!.text = 'MUTATED'
    ;(second.usedFiles as string[]).push('/evil')
    const third = await ext.transformPage(makeCtx(dir, 'post.md'))
    expect(third).toEqual(first)
    expect(getMarkdownCacheStats().componentsHits).toBe(2)
  })

  it('memoizes highlight output when only the rewritten context changes', async () => {
    const dir = makeTempDir({ 'src/pages/post.md': POST })
    const highlight = vi.fn((code: string) => `<pre>${code}</pre>`)
    const ext = markdown({ highlight, components: { code: '@/components/Code.vue' } })

    await ext.transformPage(makeCtx(dir, 'post.md', { rootPrefix: '../' }))
    await ext.transformPage(makeCtx(dir, 'post.md', { rootPrefix: './' }))
    expect(getMarkdownCacheStats()).toMatchObject({ componentsHits: 0, componentsMisses: 2 })
    expect(highlight).toHaveBeenCalledTimes(1)
    expect(getMarkdownCacheStats().highlightHits).toBe(1)
  })

  it('invalidates on content, mapping signature, props identity and URL context', async () => {
    const dir = makeTempDir({ 'src/pages/post.md': POST, 'src/pages/copy.md': POST })
    const base = { containers: { tip: '@/components/Tip.vue' } }
    const render = (ext: ReturnType<typeof markdown>, rel = 'post.md', rootPrefix = '../') =>
      ext.transformPage(makeCtx(dir, rel, { rootPrefix }))

    await render(markdown(base))
    await render(markdown(base))
    expect(getMarkdownCacheStats()).toMatchObject({ componentsHits: 1, componentsMisses: 1 })

    // Different component path -> miss, distinct output.
    const other = await render(markdown({ containers: { tip: '@/components/Other.vue' } }))
    expect(other.sfc).toContain('Other.vue')
    expect(getMarkdownCacheStats().componentsMisses).toBe(2)

    // Different `props` callback identity -> miss; same callback instance -> hit.
    const props = () => ({ tone: 'warn' })
    const withProps = markdown({
      containers: { tip: { component: '@/components/Tip.vue', props } },
    })
    await render(withProps)
    await render(withProps)
    await render(
      markdown({ containers: { tip: { component: '@/components/Tip.vue', props: () => ({}) } } }),
    )
    expect(getMarkdownCacheStats()).toMatchObject({ componentsHits: 2, componentsMisses: 4 })

    // Option and URL-context changes -> misses (headingIds, rootPrefix, another route file).
    await render(markdown({ ...base, headingIds: false }))
    await render(markdown(base), 'post.md', './')
    await render(markdown(base), 'copy.md')
    expect(getMarkdownCacheStats()).toMatchObject({ componentsHits: 2, componentsMisses: 7 })

    // Content edit -> miss.
    fs.writeFileSync(path.join(dir, 'src/pages/post.md'), `${POST}\nExtra.\n`, 'utf-8')
    await render(markdown(base))
    expect(getMarkdownCacheStats().componentsMisses).toBe(8)
  })

  it('never leaks stale asset URLs or missing-asset results between builds', async () => {
    const dir = makeTempDir({
      'src/pages/guide/post.md': '# Guide\n\n![Pic](./pic.png)\n\n![Later](./later.png)\n',
      'src/pages/guide/pic.png': 'png',
    })
    const ext = markdown({ components: { code: '@/components/Code.vue' } })
    const render = (prefix: string) => ext.transformPage(makeCtx(dir, 'guide/post.md', { prefix }))

    const a = await render('/a/')
    expect(a.html).toContain('src="/a/pic.png"')
    expect(a.html).toContain('src="./later.png"')

    // Same inputs hit; a different resolved asset URL (new build / CDN) must not reuse the entry.
    await render('/a/')
    expect(getMarkdownCacheStats().componentsHits).toBe(1)
    const b = await render('/b/')
    expect(b.html).toContain('src="/b/pic.png"')
    expect(b.html).not.toContain('/a/')

    // An asset that did not exist at cache time appears -> entry revalidates and rewrites it.
    fs.writeFileSync(path.join(dir, 'src/pages/guide/later.png'), 'png', 'utf-8')
    const c = await render('/b/')
    expect(c.html).toContain('src="/b/later.png"')
    expect(c.usedFiles).toHaveLength(2)

    // A used asset edited on disk invalidates the entry.
    const before = getMarkdownCacheStats().componentsMisses
    fs.writeFileSync(path.join(dir, 'src/pages/guide/pic.png'), 'png-updated-longer', 'utf-8')
    await render('/b/')
    expect(getMarkdownCacheStats().componentsMisses).toBe(before + 1)
  })
})

describe('getPages() / transformPage() cache alignment', () => {
  it('shares one highlight-agnostic render entry and never runs highlight in getPages()', async () => {
    const dir = makeTempDir({ 'src/pages/blog/code.md': POST })
    const highlight = vi.fn((code: string, lang: string) => `<pre class="hl-${lang}">${code}</pre>`)
    const ext = markdown({ highlight })
    configure(ext, dir)

    const pages = await getPages('blog/**/*.md', { root: dir })
    expect(pages[0]!.headings.map((h) => h.text)).toEqual(['Post'])
    expect(highlight).not.toHaveBeenCalled()
    expect(getMarkdownCacheStats()).toMatchObject({ renderHits: 0, renderMisses: 1 })

    const transformed = await ext.transformPage(makeCtx(dir, 'blog/code.md'))
    expect(transformed.html).toContain('<pre class="hl-ts">const a = 1</pre>')
    expect(getMarkdownCacheStats()).toMatchObject({ renderHits: 1, renderMisses: 1 })
    expect(highlight).toHaveBeenCalledTimes(1)

    // Re-running both reuses everything, including the highlighter.
    await getPages('blog/**/*.md', { root: dir })
    await ext.transformPage(makeCtx(dir, 'blog/code.md'))
    expect(getMarkdownCacheStats()).toMatchObject({ renderHits: 3, renderMisses: 1 })
    expect(highlight).toHaveBeenCalledTimes(1)
  })

  it('renders identical HTML, headings and title to renderMarkdownBody for every policy', async () => {
    const bodies = [
      '# T\n\n```ts\nconst a = "<b>"\n```\n\n> ```js x=1\n> let y\n> ```\n\n    indented <code>\n',
      '# Only text\n\nNo code here.',
      '<script>alert(1)</script>\n\n```\n<script>evil()</script>\n```\n',
      'Literal <pre data-vst-hl="0"></pre> in prose\n\n```py\nprint(1)\n```\n',
    ]
    const hl = (code: string, lang: string) => `<pre class="hl">${lang}:${code}</pre>`
    for (const body of bodies) {
      for (const html of ['sanitize', 'escape', 'allow'] as const) {
        for (const highlight of [undefined, hl] as const) {
          const expected = await renderMarkdownBody(body, {
            html,
            ...(highlight ? { highlight } : {}),
          })
          const actual = await getCachedRenderedBody(body, {
            html,
            ...(highlight ? { highlight } : {}),
          })
          expect(actual).toEqual(expected)
        }
      }
    }
  })
})

describe('frontmatter validator deduplication', () => {
  it('runs a sync validator once per source across inspectPage, transformPage and getPages', async () => {
    const dir = makeTempDir({ 'src/pages/a.md': '---\ntitle: A\n---\n\nBody\n' })
    const validator = vi.fn((data: Record<string, unknown>) => ({ ...data, ok: true }))
    const ext = markdown({ validateFrontmatter: validator })
    configure(ext, dir)
    const ctx = makeCtx(dir, 'a.md')

    const inspected = ext.inspectPage!({
      filePath: ctx.filePath,
      source: ctx.source,
      root: dir,
      pagesRoot: ctx.pagesRoot,
    })
    const transformed = await ext.transformPage(ctx)
    const pages = await getPages('**/*.md', { root: dir })
    expect(inspected.frontmatter?.ok).toBe(true)
    expect(transformed.frontmatter?.ok).toBe(true)
    expect(pages[0]!.frontmatter.ok).toBe(true)
    expect(validator).toHaveBeenCalledTimes(1)

    // Cached results are copies: mutating one consumer's data does not affect the next.
    ;(inspected.frontmatter as Record<string, unknown>).ok = 'mutated'
    const again = await ext.transformPage(ctx)
    expect(again.frontmatter?.ok).toBe(true)

    // Edited source -> validator runs again; a different validator never shares results.
    fs.writeFileSync(ctx.filePath, '---\ntitle: B\n---\n\nBody\n', 'utf-8')
    const edited = await ext.transformPage(makeCtx(dir, 'a.md'))
    expect(edited.frontmatter?.title).toBe('B')
    expect(validator).toHaveBeenCalledTimes(2)
    const otherValidator = vi.fn((data: Record<string, unknown>) => ({ ...data, other: true }))
    const other = await markdown({ validateFrontmatter: otherValidator }).transformPage(
      makeCtx(dir, 'a.md'),
    )
    expect(other.frontmatter?.other).toBe(true)
    expect(otherValidator).toHaveBeenCalledTimes(1)
  })

  it('shares one in-flight async validation and never caches failures', async () => {
    const dir = makeTempDir({ 'src/pages/a.md': '---\ntitle: A\n---\n\nBody\n' })
    const validator = vi.fn(async (data: Record<string, unknown>) => ({ ...data, async: true }))
    const ext = markdown({ validateFrontmatter: validator })
    const ctx = makeCtx(dir, 'a.md')

    const [x, y] = await Promise.all([ext.transformPage(ctx), ext.transformPage(ctx)])
    expect(x.frontmatter?.async).toBe(true)
    expect(y.frontmatter?.async).toBe(true)
    expect(validator).toHaveBeenCalledTimes(1)

    const failing = vi.fn(async () => {
      throw new Error('boom')
    })
    const failExt = markdown({ validateFrontmatter: failing })
    for (let i = 0; i < 2; i++) {
      const err = await Promise.resolve(failExt.transformPage(ctx)).catch((e: unknown) => e)
      expect(err).toBeInstanceOf(VueStaticCompileError)
    }
    expect(failing).toHaveBeenCalledTimes(2)
  })
})
