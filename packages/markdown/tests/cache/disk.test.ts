import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearMarkdownCache, getMarkdownCacheStats } from '../../src/cache/index.js'
import {
  readDiskEntry,
  resolveDiskCacheDir,
  trimDiskCache,
  writeDiskEntry,
} from '../../src/cache/disk.js'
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

const CACHE_FILE_RE = /^vst-md-v1-[a-f0-9]{64}\.json$/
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
    expect(resolveDiskCacheDir('.cache/md', '/p')).toBe(
      path.resolve('/p', '.cache/md', '.vue-static-markdown'),
    )
    expect(resolveDiskCacheDir('./data', '/p')).toBe(
      path.resolve('/p', 'data', '.vue-static-markdown'),
    )
    expect(resolveDiskCacheDir('./data/.vue-static-markdown', '/p')).toBe(
      path.resolve('/p', 'data', '.vue-static-markdown'),
    )
    expect(resolveDiskCacheDir('./data/.vue-static-markdown/', '/p')).toBe(
      path.resolve('/p', 'data', '.vue-static-markdown'),
    )
    expect(markdown({ cache: './data' }).getCacheDirs!('/p')).toEqual([
      path.resolve('/p', 'data', '.vue-static-markdown'),
    ])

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
    const customParent = path.join(dir, 'custom-cache')
    const cacheDir = path.join(customParent, '.vue-static-markdown')

    const first = await ext.transformPage(makeCtx(dir, 'post.md'))
    expect(first.html).toContain('class="SHIKI"')
    expect(cacheFiles(customParent)).toEqual([])
    const files = cacheFiles(cacheDir)
    expect(files).toHaveLength(1)
    expect(files[0]).toMatch(CACHE_FILE_RE)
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

  it('uses framework-prefixed filenames and never trims unrelated or non-owned JSON files', () => {
    const dir = makeTempDir({})
    const cacheDir = path.join(dir, 'cache')

    // Seed 6 owned entries with deterministic ascending mtimes.
    const ownedNames: string[] = []
    for (let i = 0; i < 6; i++) {
      const before = new Set(cacheFiles(cacheDir))
      const written = writeDiskEntry(
        cacheDir,
        { gfm: true, headingIds: true, html: 'sanitize', body: `entry-${i}` },
        { marker: '', html: `<p>entry-${i}</p>`, blocks: [], headings: [] },
      )
      expect(written).toBe(true)
      const created = cacheFiles(cacheDir).find((f) => !before.has(f))!
      expect(created).toMatch(CACHE_FILE_RE)
      ownedNames.push(created)
      const ts = 1_700_000_000 + i * 10
      fs.utimesSync(path.join(cacheDir, created), ts, ts)
    }

    // Seed unrelated JSON files (including raw 64-hex and colliding-prefix foreign/corrupt files)
    // with older mtimes so any unsafe trim would pick them first.
    const unrelated: Record<string, string> = {
      'articles.json': '[{"id":1}]',
      'authors.json': '[{"name":"Ada"}]',
      [`${'a'.repeat(64)}.json`]: '{"legacy":true}',
      [`vst-md-v1-${'b'.repeat(64)}.json`]: '{"userOwned":true}',
      [`vst-md-v1-${'c'.repeat(64)}.json`]: '{not-valid-json',
    }
    for (const [name, content] of Object.entries(unrelated)) {
      const fullPath = path.join(cacheDir, name)
      fs.writeFileSync(fullPath, content, 'utf-8')
      fs.utimesSync(fullPath, 1_600_000_000, 1_600_000_000)
    }

    trimDiskCache(cacheDir, 4, 2)

    // Every unrelated / foreign file must remain intact.
    for (const [name, content] of Object.entries(unrelated)) {
      expect(fs.readFileSync(path.join(cacheDir, name), 'utf-8')).toBe(content)
    }

    // Only the oldest framework-owned entries are trimmed; the newest remain readable.
    expect(fs.existsSync(path.join(cacheDir, ownedNames[0]!))).toBe(false)
    expect(fs.existsSync(path.join(cacheDir, ownedNames[1]!))).toBe(false)
    expect(fs.existsSync(path.join(cacheDir, ownedNames[4]!))).toBe(true)
    expect(fs.existsSync(path.join(cacheDir, ownedNames[5]!))).toBe(true)
    expect(
      readDiskEntry(cacheDir, { gfm: true, headingIds: true, html: 'sanitize', body: 'entry-5' }),
    ).toEqual({ marker: '', html: '<p>entry-5</p>', blocks: [], headings: [] })
  })

  it('enforces MAX_ENTRY_BYTES using UTF-8 byte length rather than UTF-16 code units', () => {
    const dir = makeTempDir({})
    const cacheDir = path.join(dir, 'utf8-cache')

    // 800,000 CJK chars: ~800k UTF-16 code units (< 2 MiB), but ~2.4 MB in UTF-8 (> 2 MiB).
    const cjkHtml = `<p>${'中'.repeat(800_000)}</p>`
    expect(cjkHtml.length).toBeLessThan(2_097_152)
    expect(Buffer.byteLength(cjkHtml, 'utf8')).toBeGreaterThan(2_097_152)

    const largeInput = { gfm: true, headingIds: true, html: 'sanitize', body: 'large-cjk' }
    const largeEntry = { marker: '', html: cjkHtml, blocks: [], headings: [] }
    expect(writeDiskEntry(cacheDir, largeInput, largeEntry)).toBe(false)
    expect(cacheFiles(cacheDir)).toEqual([])

    // Smaller CJK entry well under 2 MiB UTF-8 succeeds and round-trips cleanly.
    const smallInput = { gfm: true, headingIds: true, html: 'sanitize', body: 'small-cjk' }
    const smallEntry = { marker: '', html: '<p>你好世界</p>', blocks: [], headings: [] }
    expect(writeDiskEntry(cacheDir, smallInput, smallEntry)).toBe(true)
    expect(cacheFiles(cacheDir)).toHaveLength(1)
    expect(readDiskEntry(cacheDir, smallInput)).toEqual(smallEntry)
  })
})
