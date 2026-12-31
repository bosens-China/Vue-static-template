import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { vueStatic } from '../../packages/vite-plugin/dist/index.js'
import { createSiteLlmsFiles } from '../../site/src/data/llms.js'
import { assertSiteDistAssetsAndBackticks } from './site-dist-assertions.js'

const REPO_ROOT = path.resolve(import.meta.dirname, '../..')
const SITE_ROOT = path.join(REPO_ROOT, 'site')
const siteRequire = createRequire(path.join(SITE_ROOT, 'package.json'))

async function loadSiteViteBuild(): Promise<(config: Record<string, unknown>) => Promise<unknown>> {
  const viteEntry = siteRequire.resolve('vite')
  const mod = (await import(pathToFileURL(viteEntry).href)) as {
    build: (config: Record<string, unknown>) => Promise<unknown>
  }
  return mod.build
}

const tempDirs: string[] = []

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function listFilesRecursive(rootDir: string, base = ''): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(path.join(rootDir, entry.name), rel))
    } else if (entry.isFile()) {
      out.push(rel)
    }
  }
  return out.sort()
}

function assertAllLocalLinksExist(
  outDir: string,
  files: readonly string[],
  read: (rel: string) => string,
): void {
  const missing: string[] = []
  for (const relHtml of files.filter((file) => file.endsWith('.html'))) {
    const html = read(relHtml)
    const dir = path.dirname(path.join(outDir, relHtml))
    for (const match of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)) {
      const href = match[1] ?? ''
      if (
        !href ||
        href.startsWith('#') ||
        href.startsWith('http://') ||
        href.startsWith('https://') ||
        href.startsWith('mailto:')
      ) {
        continue
      }
      const clean = href.split(/[?#]/)[0] ?? ''
      if (!clean) continue
      const target = clean.startsWith('/')
        ? path.join(outDir, clean.slice(1))
        : path.resolve(dir, clean)
      if (!fs.existsSync(target)) {
        missing.push(`${relHtml} -> ${href}`)
      }
    }
  }
  expect(missing).toEqual([])
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('site/ i18n routing dogfooding', () => {
  it('builds bilingual Portal + 3 sub-sites with per-layout CSS, split command indexes, and zero dictionary leaks', async () => {
    const outDir = createTempDir('vue-static-site-i18n-')
    const build = await loadSiteViteBuild()

    await build({
      root: SITE_ROOT,
      configFile: false,
      logLevel: 'silent',
      resolve: {
        alias: {
          '@': path.join(SITE_ROOT, 'src'),
        },
      },
      build: { outDir, emptyOutDir: true, minify: false },
      plugins: [
        vueStatic({
          site: 'https://bosens-china.github.io/Vue-static-template',
          writeRoutesDts: false,
          i18n: {
            defaultLocale: 'zh',
            locales: ['zh', 'en'],
            htmlLangs: { zh: 'zh-CN', en: 'en-US' },
          },
          files: () => createSiteLlmsFiles(),
        }),
      ],
    })

    const files = listFilesRecursive(outDir)
    const read = (rel: string) => fs.readFileSync(path.join(outDir, rel), 'utf-8')

    // 1. Bilingual Portal + Framework + LuLu UI + Hooks routes
    for (const rel of [
      'index.html',
      'en/index.html',
      '404.html',
      'en/404.html',
      'docs/introduction.html',
      'en/docs/introduction.html',
      'docs/quick-start.html',
      'en/docs/quick-start.html',
      'api/index.html',
      'en/api/index.html',
      'api/sfc-macros.html',
      'en/api/sfc-macros.html',
      'playground/index.html',
      'en/playground/index.html',
      'lulu/index.html',
      'en/lulu/index.html',
      'lulu/getting-started.html',
      'en/lulu/getting-started.html',
      'lulu/lu-button.html',
      'en/lulu/lu-button.html',
      'hooks/overview.html',
      'en/hooks/overview.html',
      'hooks/store.html',
      'en/hooks/store.html',
    ]) {
      expect(files, `missing ${rel}`).toContain(rel)
    }

    // Untranslated framework guide stays zh-only
    expect(files).toContain('docs/reactivity.html')
    expect(files).not.toContain('en/docs/reactivity.html')

    // Old /components/ and /use/ routes are gone
    expect(files.some((f) => f.startsWith('components/') || f.startsWith('en/components/'))).toBe(
      false,
    )
    expect(files.some((f) => f.startsWith('use/') || f.startsWith('en/use/'))).toBe(false)

    // Locale-split command indexes
    expect(files).toContain('assets/command-index-zh.json')
    expect(files).toContain('assets/command-index-en.json')
    expect(files).not.toContain('assets/command-index.json')

    // 2. Auto <html lang> injection
    expect(read('index.html')).toContain('<html lang="zh-CN">')
    expect(read('en/index.html')).toContain('<html lang="en-US">')
    expect(read('en/api/index.html')).toContain('<html lang="en-US">')
    expect(read('en/lulu/index.html')).toContain('<html lang="en-US">')
    expect(read('en/hooks/overview.html')).toContain('<html lang="en-US">')
    expect(read('en/playground/index.html')).toContain('<html lang="en-US">')

    // 3. Portal links stay within locale and emit hreflang alternates
    const enHomeHtml = read('en/index.html')
    expect(enHomeHtml).toContain('href="../en/docs/introduction.html"')
    expect(enHomeHtml).toContain('href="../en/api/index.html"')
    expect(enHomeHtml).toContain('href="../en/playground/index.html"')
    expect(enHomeHtml).toContain('href="../en/lulu/index.html"')
    expect(enHomeHtml).toContain('href="../en/hooks/overview.html"')
    expect(enHomeHtml).toContain('href="../index.html"')
    expect(enHomeHtml).toContain(
      '<link rel="alternate" hreflang="zh-CN" href="https://bosens-china.github.io/Vue-static-template/" />',
    )
    expect(enHomeHtml).toContain(
      '<link rel="alternate" hreflang="en-US" href="https://bosens-china.github.io/Vue-static-template/en/" />',
    )
    expect(enHomeHtml).toContain(
      '<link rel="alternate" hreflang="x-default" href="https://bosens-china.github.io/Vue-static-template/" />',
    )

    // 404 pages must NOT emit hreflang links
    for (const rel of ['404.html', 'en/404.html']) {
      expect(read(rel), `${rel} should omit hreflang`).not.toContain('hreflang=')
    }

    // Translated docs keep links in /en/ for translated sub-sites
    const enIntroHtml = read('en/docs/introduction.html')
    expect(enIntroHtml).toContain('Design Philosophy &amp; Package Guide')
    expect(enIntroHtml).toContain('href="../../en/api/index.html"')
    expect(enIntroHtml).toContain('href="../../en/playground/index.html"')
    expect(enIntroHtml).toMatch(/aria-current="page"[^>]*>[\s\S]*?Guide/)

    // Untranslated doc falls back locale switch to /en/index.html
    const untranslatedDocHtml = read('docs/reactivity.html')
    expect(untranslatedDocHtml).not.toContain('hreflang="en-US"')
    expect(untranslatedDocHtml).toMatch(
      /<a\b[^>]*href="\.\.\/en\/index\.html"[^>]*class="ed-util-btn"/,
    )

    // Sub-site brand markers
    expect(read('lulu/index.html')).toContain('data-site-brand="lulu"')
    expect(read('hooks/overview.html')).toContain('data-site-brand="hooks"')
    expect(read('docs/introduction.html')).toContain('data-site-brand="framework"')
    expect(read('index.html')).toContain('data-site-brand="portal"')

    // 4. Per-layout CSS prefix splitting: zh and en share identical common CSS
    const commonCssFiles = files.filter((f) =>
      /^assets\/css\/common(?:-\d+)?-[a-f0-9]+\.css$/.test(f),
    )
    expect(commonCssFiles.length).toBeGreaterThanOrEqual(1)
    expect(commonCssFiles.length).toBeLessThanOrEqual(4)
    const getCssHrefs = (rel: string) =>
      [
        ...read(rel).matchAll(/href="(?:\.\.?\/)+assets\/css\/(common(?:-\d+)?-[a-f0-9]+\.css)"/g),
      ].map((m) => m[1])
    expect(getCssHrefs('index.html')).toEqual(getCssHrefs('en/index.html'))
    expect(getCssHrefs('docs/introduction.html')).toEqual(getCssHrefs('en/docs/introduction.html'))
    expect(getCssHrefs('lulu/index.html')).toEqual(getCssHrefs('en/lulu/index.html'))
    expect(getCssHrefs('hooks/overview.html')).toEqual(getCssHrefs('en/hooks/overview.html'))

    // 5. Pure zero-LuLu editorial shell across Portal, Docs, API, Playground, and Hooks
    for (const rel of [
      'index.html',
      'en/index.html',
      'docs/introduction.html',
      'en/docs/introduction.html',
      'docs/components.html',
      'api/index.html',
      'en/api/index.html',
      'playground/index.html',
      'en/playground/index.html',
      'hooks/overview.html',
      'en/hooks/overview.html',
    ]) {
      expect(read(rel), `Unexpected lu- class on ${rel}`).not.toMatch(/\bclass="[^"]*\blu-/)
    }

    expect(files).toContain('assets/js/components/editorial-search.js')
    expect(files).not.toContain('assets/js/components/editorial-search-2.js')
    expect(read('assets/js/components/editorial-search.js')).not.toContain('搜索文档')
    expect(read('assets/js/components/editorial-search.js')).not.toContain('Search docs')
    expect(read('assets/js/pages/index.js')).not.toContain('Search docs')
    expect(read('assets/js/pages/en/index.js')).not.toContain('搜索文档')

    // 6. English LuLu component demos render cleanly (raw category preserved for DemoSection dispatch)
    const enLuButtonHtml = read('en/lulu/lu-button.html')
    expect(enLuButtonHtml).not.toContain('class="demo-host"></div>')
    expect(enLuButtonHtml).toContain('lu-button')

    // 7. English command-index entries all point to existing files and valid anchors
    const enIndex = JSON.parse(read('assets/command-index-en.json')) as Array<{ id: string }>
    expect(enIndex.length).toBeGreaterThan(50)
    const badEnTargets: string[] = []
    for (const entry of enIndex) {
      const [filePart, hashPart] = entry.id.split('#')
      const targetRel = filePart ?? ''
      if (!targetRel.startsWith('en/') || !fs.existsSync(path.join(outDir, targetRel))) {
        badEnTargets.push(`missing file: ${entry.id}`)
        continue
      }
      if (hashPart && !read(targetRel).includes(`id="${hashPart}"`)) {
        badEnTargets.push(`missing anchor: ${entry.id}`)
      }
    }
    expect(badEnTargets).toEqual([])

    // 8. All local links, images, and headings across zh & en pass integrity checks
    assertAllLocalLinksExist(outDir, files, read)
    assertSiteDistAssetsAndBackticks(outDir, files, read)
  }, 60_000)
})
