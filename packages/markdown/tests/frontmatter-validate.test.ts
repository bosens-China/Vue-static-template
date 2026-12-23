import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { VueStaticCompileError } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import { getPages } from '../src/content.js'
import { markdown } from '../src/index.js'
import type { MarkdownFrontmatterContext } from '../src/types.js'

const tempDirs: string[] = []

function makeTempDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-md-validate-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

function transformCtx(dir: string, rel: string) {
  const filePath = path.join(dir, 'src/pages', rel)
  return {
    filePath,
    source: fs.readFileSync(filePath, 'utf-8'),
    root: dir,
    pagesRoot: path.join(dir, 'src/pages'),
    routePath: '/x',
    htmlFileName: 'x.html',
    rootPrefix: './',
    cleanUrls: false,
    explicitBase: null,
  }
}

/** Custom schema-agnostic validator: requires `title`, defaults `draft`, normalizes tags. */
function validate(data: Record<string, unknown>, ctx: MarkdownFrontmatterContext) {
  if (typeof data.title !== 'string') {
    throw Object.assign(new Error('invalid'), {
      issues: [{ path: ['title'], message: `Required (route ${ctx.route})` }],
    })
  }
  return { ...data, draft: data.draft ?? false, tags: String(data.tags ?? '').split(',') }
}

describe('markdown({ validateFrontmatter })', () => {
  it('shares normalized frontmatter between inspectPage, transformPage and getPages with route context', async () => {
    const dir = makeTempDir({
      'src/pages/(docs)/blog/hello.md': `---\ntitle: Hello\ntags: a,b\n---\n\n## Intro\n`,
    })
    const seen: MarkdownFrontmatterContext[] = []
    const ext = markdown({
      validateFrontmatter: (data, ctx) => {
        seen.push(ctx)
        return validate(data, ctx)
      },
    })
    const ctx = transformCtx(dir, '(docs)/blog/hello.md')

    const inspected = ext.inspectPage!({
      filePath: ctx.filePath,
      source: ctx.source,
      root: dir,
      pagesRoot: ctx.pagesRoot,
    })
    expect(inspected.frontmatter).toMatchObject({ draft: false, tags: ['a', 'b'] })

    const transformed = await ext.transformPage(ctx)
    expect(transformed.frontmatter).toMatchObject({ draft: false, tags: ['a', 'b'] })
    expect(transformed.headings).toEqual([{ depth: 2, text: 'Intro', id: 'intro' }])

    ext.configure!({ root: dir, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null })
    const pages = await getPages('**/*.md', { root: dir })
    expect(pages).toHaveLength(1)
    expect(pages[0]!.frontmatter).toMatchObject({ draft: false, tags: ['a', 'b'] })
    expect(seen.every((c) => c.route === '/blog/hello' && c.slug === 'hello')).toBe(true)
    // Validation is deduplicated: one run serves inspectPage, transformPage and getPages.
    expect(seen).toHaveLength(1)
  })

  it('re-derives meta from validated frontmatter and supports async validators', async () => {
    const dir = makeTempDir({ 'src/pages/post.md': `---\nname: Typed\n---\n\nBody\n` })
    const ext = markdown({
      validateFrontmatter: async (data) => ({ ...data, title: String(data.name).toUpperCase() }),
    })
    const ctx = transformCtx(dir, 'post.md')
    // Async validators never block the sync scan: inspectPage keeps the raw data, transformPage awaits.
    expect(ext.inspectPage!({ ...ctx, source: ctx.source }).frontmatter).toEqual({ name: 'Typed' })
    const transformed = await ext.transformPage(ctx)
    expect(transformed.meta?.title).toBe('TYPED')
    expect(transformed.frontmatter?.title).toBe('TYPED')
  })

  it('turns validator failures into INVALID_FRONTMATTER diagnostics with file and route', async () => {
    const dir = makeTempDir({ 'src/pages/blog/bad.md': `---\nauthor: x\n---\n\nBody\n` })
    const ext = markdown({ validateFrontmatter: validate })
    const ctx = transformCtx(dir, 'blog/bad.md')

    expect(() =>
      ext.inspectPage!({
        filePath: ctx.filePath,
        source: ctx.source,
        root: dir,
        pagesRoot: ctx.pagesRoot,
      }),
    ).toThrow(VueStaticCompileError)
    const err = await Promise.resolve(ext.transformPage(ctx)).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(VueStaticCompileError)
    const diagnostic = (err as VueStaticCompileError).diagnostic
    expect(diagnostic.code).toBe('INVALID_FRONTMATTER')
    expect(diagnostic.file).toBe(ctx.filePath)
    expect(diagnostic.message).toContain('route "/blog/bad"')
    expect(diagnostic.message).toContain('title: Required')

    const asyncExt = markdown({
      validateFrontmatter: async () => {
        throw new Error('async boom')
      },
    })
    const asyncErr = await Promise.resolve(asyncExt.transformPage(ctx)).catch((e: unknown) => e)
    expect((asyncErr as VueStaticCompileError).diagnostic.message).toContain('async boom')
    // inspectPage must not leak an unhandled rejection for async validators.
    expect(asyncExt.inspectPage!({ ...ctx }).frontmatter).toEqual({ author: 'x' })

    const nonObject = markdown({
      validateFrontmatter: () => null as unknown as Record<string, unknown>,
    })
    const nonObjErr = await Promise.resolve(nonObject.transformPage(ctx)).catch((e: unknown) => e)
    expect((nonObjErr as VueStaticCompileError).diagnostic.message).toContain(
      'must return a key-value object',
    )

    asyncExt.configure!({ root: dir, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null })
    await expect(getPages('**/*.md', { root: dir })).rejects.toThrow(/INVALID_FRONTMATTER/)
  })

  it('lets getPages() options override the configured validator and skips it when frontmatter is disabled', async () => {
    const dir = makeTempDir({ 'src/pages/a.md': `---\ntitle: A\n---\n\nBody\n` })
    const pages = await getPages('**/*.md', {
      root: dir,
      validateFrontmatter: (data) => ({ ...data, extra: 1 }),
    })
    expect(pages[0]!.frontmatter).toEqual({ title: 'A', extra: 1 })

    const disabled = markdown({
      frontmatter: false,
      validateFrontmatter: () => {
        throw new Error('must not run')
      },
    })
    const ctx = transformCtx(dir, 'a.md')
    await expect(disabled.transformPage(ctx)).resolves.toBeDefined()
  })
})
