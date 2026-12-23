import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearMarkdownCache, getMarkdownCacheStats } from '../../src/cache/index.js'
import { resolveDiskCacheDir } from '../../src/cache/disk.js'
import { getPages } from '../../src/content.js'
import { markdown } from '../../src/index.js'

const tempDirs: string[] = []

function makeTempDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-md-disk-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

function makeCtx(dir: string, rel: string) {
  const filePath = path.join(dir, 'src/pages', rel)
  return {
    filePath,
    source: fs.readFileSync(filePath, 'utf-8'),
    root: dir,
    pagesRoot: path.join(dir, 'src/pages'),
    routePath: '/post',
    htmlFileName: 'post.html',
    rootPrefix: './',
    cleanUrls: false,
    explicitBase: null,
  }
}

function cacheFiles(dir: string): string[] {
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : []
}

const POST = '# Disk\n\nIntro.\n\n## Part\n\n```ts\nconst a = 1\n```\n'

beforeEach(() => clearMarkdownCache())

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

describe('persistent markdown disk cache', () => {
  it('is off by default and resolves `true` / custom directories against the root', async () => {
    expect(resolveDiskCacheDir(undefined, '/p')).toBeUndefined()
    expect(resolveDiskCacheDir(false, '/p')).toBeUndefined()
    expect(resolveDiskCacheDir('  ', '/p')).toBeUndefined()
    expect(resolveDiskCacheDir(true, '/p')).toBe(
      path.resolve('/p', 'node_modules/.cache/vue-static/markdown'),
    )
    expect(resolveDiskCacheDir('.cache/md', '/p')).toBe(path.resolve('/p', '.cache/md'))

    const dir = makeTempDir({ 'src/pages/post.md': POST })
    await markdown().transformPage(makeCtx(dir, 'post.md'))
    expect(fs.existsSync(path.join(dir, 'node_modules'))).toBe(false)
    expect(getMarkdownCacheStats()).toMatchObject({ diskHits: 0, diskMisses: 0, diskWrites: 0 })
  })

  it('round-trips through disk after the in-memory cache is cleared', async () => {
    const dir = makeTempDir({ 'src/pages/post.md': POST })
    const cacheDir = path.join(dir, 'node_modules/.cache/vue-static/markdown')
    const ext = markdown({ cache: true })

    const first = await ext.transformPage(makeCtx(dir, 'post.md'))
    expect(getMarkdownCacheStats()).toMatchObject({ renderMisses: 1, diskMisses: 1, diskWrites: 1 })
    expect(cacheFiles(cacheDir)).toHaveLength(1)

    clearMarkdownCache()
    const second = await ext.transformPage(makeCtx(dir, 'post.md'))
    expect(getMarkdownCacheStats()).toMatchObject({
      renderHits: 1,
      renderMisses: 0,
      diskHits: 1,
      diskWrites: 0,
    })
    expect(second).toEqual(first)
    expect(second.html).toContain('<h2 id="part">Part</h2>')

    // getPages() reads the same persisted entry (new process simulated by another clear).
    clearMarkdownCache()
    ext.configure!({ root: dir, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null })
    const pages = await getPages('**/*.md', { root: dir })
    expect(pages[0]!.headings.map((h) => h.id)).toEqual(['disk', 'part'])
    expect(pages[0]!.excerpt).toBe('Intro.')
    expect(getMarkdownCacheStats()).toMatchObject({ renderMisses: 0, diskHits: 1 })
  })

  it('supports a custom directory and keeps highlight output out of the persisted entry', async () => {
    const dir = makeTempDir({ 'src/pages/post.md': POST })
    const highlight = vi.fn((code: string) => `<pre class="SHIKI">${code}</pre>`)
    const ext = markdown({ cache: 'custom-cache', highlight })
    const cacheDir = path.join(dir, 'custom-cache')

    const first = await ext.transformPage(makeCtx(dir, 'post.md'))
    expect(first.html).toContain('class="SHIKI"')
    const files = cacheFiles(cacheDir)
    expect(files).toHaveLength(1)
    expect(fs.readFileSync(path.join(cacheDir, files[0]!), 'utf-8')).not.toContain('SHIKI')

    clearMarkdownCache()
    const second = await ext.transformPage(makeCtx(dir, 'post.md'))
    expect(second.html).toBe(first.html)
    expect(getMarkdownCacheStats().diskHits).toBe(1)
    expect(highlight).toHaveBeenCalledTimes(2)
  })

  it('invalidates on content and render-option changes', async () => {
    const dir = makeTempDir({ 'src/pages/post.md': POST })
    const cacheDir = path.join(dir, 'node_modules/.cache/vue-static/markdown')
    await markdown({ cache: true }).transformPage(makeCtx(dir, 'post.md'))

    // Different render option -> disk miss, separate entry, different output.
    clearMarkdownCache()
    const noIds = await markdown({ cache: true, headingIds: false }).transformPage(
      makeCtx(dir, 'post.md'),
    )
    expect(noIds.html).toContain('<h2>Part</h2>')
    expect(getMarkdownCacheStats()).toMatchObject({ diskHits: 0, diskMisses: 1, diskWrites: 1 })
    expect(cacheFiles(cacheDir)).toHaveLength(2)

    // Edited content -> miss with fresh output.
    fs.writeFileSync(path.join(dir, 'src/pages/post.md'), `${POST}\n## Added\n`, 'utf-8')
    clearMarkdownCache()
    const edited = await markdown({ cache: true }).transformPage(makeCtx(dir, 'post.md'))
    expect(edited.html).toContain('<h2 id="added">Added</h2>')
    expect(getMarkdownCacheStats()).toMatchObject({ diskHits: 0, diskMisses: 1, diskWrites: 1 })
    expect(cacheFiles(cacheDir)).toHaveLength(3)

    // Original content still hits its own entry.
    fs.writeFileSync(path.join(dir, 'src/pages/post.md'), POST, 'utf-8')
    clearMarkdownCache()
    await markdown({ cache: true }).transformPage(makeCtx(dir, 'post.md'))
    expect(getMarkdownCacheStats()).toMatchObject({ diskHits: 1, diskWrites: 0 })
  })

  it('silently falls back on corrupted, tampered, or unwritable caches', async () => {
    const dir = makeTempDir({ 'src/pages/post.md': POST })
    const cacheDir = path.join(dir, 'node_modules/.cache/vue-static/markdown')
    const ext = markdown({ cache: true })
    const expected = await ext.transformPage(makeCtx(dir, 'post.md'))
    const file = path.join(cacheDir, cacheFiles(cacheDir)[0]!)
    const good = fs.readFileSync(file, 'utf-8')

    const variants = [
      '{not json',
      '[]',
      JSON.stringify({ ...JSON.parse(good), bodyHash: 'deadbeef' }),
      JSON.stringify({ ...JSON.parse(good), schema: 999 }),
      JSON.stringify({ ...JSON.parse(good), entry: { html: 1 } }),
    ]
    for (const bad of variants) {
      fs.writeFileSync(file, bad, 'utf-8')
      clearMarkdownCache()
      const res = await ext.transformPage(makeCtx(dir, 'post.md'))
      expect(res).toEqual(expected)
      expect(getMarkdownCacheStats()).toMatchObject({ diskHits: 0, renderMisses: 1, diskWrites: 1 })
      // The bad entry was replaced by a valid one.
      expect(fs.readFileSync(file, 'utf-8')).toBe(good)
    }

    // Cache location is a regular file -> mkdir fails -> still renders, nothing written.
    const blocked = path.join(dir, 'blocked')
    fs.writeFileSync(blocked, 'not a directory', 'utf-8')
    clearMarkdownCache()
    const res = await markdown({ cache: 'blocked' }).transformPage(makeCtx(dir, 'post.md'))
    expect(res).toEqual(expected)
    expect(getMarkdownCacheStats()).toMatchObject({ renderMisses: 1, diskWrites: 0 })
    expect(fs.readFileSync(blocked, 'utf-8')).toBe('not a directory')
  })
})
