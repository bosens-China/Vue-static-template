import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearMarkdownCache, getMarkdownCacheStats } from '../../src/cache/index.js'
import { markdown } from '../../src/index.js'
import { rewriteMarkdownHtmlAndExcerpt } from '../../src/rewrite.js'

const tempDirs: string[] = []

function makeTempDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-md-img-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

beforeEach(() => clearMarkdownCache())

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

describe('Markdown local <img> dimension auto-fill', () => {
  it('injects width/height only when resolveImageDimensions is provided and neither attr exists', () => {
    const root = makeTempDir({
      'src/pages/pic.png': 'png',
      'src/pages/post.md': 'body',
    })
    const html = [
      '<img id="plain" src="./pic.png" alt="Plain">',
      '<img id="self" src="./pic.png"/>',
      '<img id="has-w" src="./pic.png" width="100">',
      '<img id="has-h" src="./pic.png" height="80">',
      '<img id="ext" src="https://example.com/pic.png">',
    ].join('\n')
    const baseCtx = {
      root,
      filePath: path.join(root, 'src/pages/post.md'),
      pagesRoot: path.join(root, 'src/pages'),
      rootPrefix: './',
      cleanUrls: false,
      resolveAssetUrl: (abs: string) => `./assets/${path.basename(abs)}`,
    }

    const off = rewriteMarkdownHtmlAndExcerpt({ html, frontmatter: {}, ctx: baseCtx })
    expect(off.html).not.toMatch(/id="plain"[^>]*width=/)
    expect(off.html).not.toMatch(/id="self"[^>]*width=/)

    const on = rewriteMarkdownHtmlAndExcerpt({
      html,
      frontmatter: {},
      ctx: { ...baseCtx, resolveImageDimensions: () => ({ width: 800, height: 600 }) },
    })
    expect(on.html).toContain(
      '<img id="plain" src="./assets/pic.png" alt="Plain" width="800" height="600">',
    )
    expect(on.html).toContain('<img id="self" src="./assets/pic.png" width="800" height="600"/>')
    expect(on.html).toMatch(/id="has-w"[^>]*width="100"/)
    expect(on.html).not.toMatch(/id="has-w"[^>]*height=/)
    expect(on.html).toMatch(/id="has-h"[^>]*height="80"/)
    expect(on.html).not.toMatch(/id="has-h"[^>]*width=/)
    expect(on.html).not.toMatch(/id="ext"[^>]*width=/)
  })

  it('invalidates the components pipeline cache when resolveImageDimensions is toggled', async () => {
    const root = makeTempDir({
      'src/pages/pic.png': 'png',
      'src/pages/post.md': '![Pic](./pic.png)\n',
    })
    const ext = markdown({ components: { code: '@/components/Code.vue' } })
    const makeCtx = (withDims: boolean) => ({
      filePath: path.join(root, 'src/pages/post.md'),
      source: '![Pic](./pic.png)\n',
      root,
      pagesRoot: path.join(root, 'src/pages'),
      routePath: '/post',
      htmlFileName: 'post.html',
      rootPrefix: './',
      cleanUrls: false,
      explicitBase: null,
      resolveAssetUrl: (abs: string) => `./assets/${path.basename(abs)}`,
      ...(withDims ? { resolveImageDimensions: vi.fn(() => ({ width: 320, height: 240 })) } : {}),
    })

    const off = await ext.transformPage(makeCtx(false))
    expect(off.html).not.toContain('width=')
    const on = await ext.transformPage(makeCtx(true))
    expect(on.html).toContain('width="320" height="240"')
    expect(getMarkdownCacheStats().componentsMisses).toBe(2)

    // Distinct resolveImageDimensions callbacks must not share a cache entry.
    const otherDims = await ext.transformPage({
      ...makeCtx(false),
      resolveImageDimensions: vi.fn(() => ({ width: 640, height: 480 })),
    })
    expect(otherDims.html).toContain('width="640" height="480"')
    expect(getMarkdownCacheStats().componentsMisses).toBe(3)
  })

  it('fills dimensions for public/ root-relative images, tracks usedFiles/probes, and skips resolveAssetUrl', async () => {
    const root = makeTempDir({
      'public/hero.png': 'v1',
      'src/pages/post.md': '![Hero](/hero.png)\n',
    })
    const publicHero = path.join(root, 'public/hero.png')
    const resolveAssetUrl = vi.fn((abs: string) => `./assets/${path.basename(abs)}`)
    const resolvePublicAsset = (raw: string) =>
      raw === '/hero.png' && fs.existsSync(publicHero) ? publicHero : null
    const resolveImageDimensions = (abs: string) =>
      fs.readFileSync(abs, 'utf-8') === 'v1'
        ? { width: 1200, height: 600 }
        : { width: 800, height: 400 }

    const ext = markdown({ components: { code: '@/components/Code.vue' } })
    const ctx = {
      filePath: path.join(root, 'src/pages/post.md'),
      source: '![Hero](/hero.png)\n',
      root,
      pagesRoot: path.join(root, 'src/pages'),
      routePath: '/post',
      htmlFileName: 'post.html',
      rootPrefix: './',
      cleanUrls: false,
      explicitBase: null,
      resolveAssetUrl,
      resolvePublicAsset,
      resolveImageDimensions,
    }

    const first = await ext.transformPage(ctx)
    expect(first.html).toContain('src="/hero.png"')
    expect(first.html).toContain('width="1200" height="600"')
    expect(first.usedFiles).toContain(publicHero)
    expect(resolveAssetUrl).not.toHaveBeenCalled()

    // Cached hit when public/hero.png is unchanged
    const hit = await ext.transformPage(ctx)
    expect(hit.html).toContain('width="1200" height="600"')
    expect(getMarkdownCacheStats().componentsHits).toBe(1)
    expect(resolveAssetUrl).not.toHaveBeenCalled()

    // Modifying public/hero.png invalidates the components cache via stat signature
    fs.writeFileSync(publicHero, 'v2-changed', 'utf-8')
    const updated = await ext.transformPage(ctx)
    expect(updated.html).toContain('width="800" height="400"')
    expect(getMarkdownCacheStats().componentsMisses).toBe(2)
  })
})
