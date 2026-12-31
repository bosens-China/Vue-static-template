import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  assertAllAssembledLinksValid,
  assertMinifiedHtmlAndHashedJs,
  assertSiteDistAssetsAndBackticks,
  listFilesRecursive,
} from './site-dist-assertions.js'

const REPO_ROOT = path.resolve(import.meta.dirname, '../..')
const SITES_DIST = path.join(REPO_ROOT, 'sites/dist')
const SITE_BASE = '/Vue-static-template/'
const SITE_ORIGIN = 'https://bosens-china.github.io/Vue-static-template'

const CODEMIRROR_ASSET_RE = /(?:href|src)="[^"]*(?:codemirror|@lezer|compiler-sfc|sucrase)[^"]*"/i
const REACTIVITY_RE = /vendor\/reactivity-[\w-]+\.js/

describe('assembled 4-site sites/dist/ integration & isolation', () => {
  it('assembles all 4 standalone sites with isolated assets, zero bloat, valid hreflang, and zero broken links', () => {
    execFileSync(process.execPath, [path.join(REPO_ROOT, 'scripts/build-sites.mjs')], {
      cwd: REPO_ROOT,
      env: { ...process.env, SITE_BASE },
      stdio: 'pipe',
    })

    const files = listFilesRecursive(SITES_DIST)
    const read = (rel: string) => fs.readFileSync(path.join(SITES_DIST, rel), 'utf8')

    // 1. All 4 sites (zh + en), .nojekyll, root llms*, and per-module llms* + .md
    const requiredFiles = [
      '.nojekyll',
      'favicon.svg',
      'index.html',
      'en/index.html',
      '404.html',
      'en/404.html',
      'llms.txt',
      'llms-full.txt',
      'framework/index.html',
      'en/framework/index.html',
      'framework/docs/introduction.html',
      'en/framework/docs/introduction.html',
      'framework/docs/quick-start.html',
      'en/framework/docs/quick-start.html',
      'framework/api/index.html',
      'en/framework/api/index.html',
      'framework/api/sfc-macros.html',
      'en/framework/api/sfc-macros.html',
      'framework/playground/index.html',
      'en/framework/playground/index.html',
      'framework/llms.txt',
      'framework/llms-full.txt',
      'framework/docs/introduction.md',
      'framework/api/vite-plugin.md',
      'framework/assets/search-index-zh.json',
      'framework/assets/search-index-en.json',
      'lulu/index.html',
      'en/lulu/index.html',
      'lulu/getting-started.html',
      'en/lulu/getting-started.html',
      'lulu/lu-button.html',
      'en/lulu/lu-button.html',
      'lulu/llms.txt',
      'lulu/llms-full.txt',
      'lulu/lu-button.md',
      'en/lulu/lu-button.md',
      'lulu/assets/search-index-zh.json',
      'lulu/assets/search-index-en.json',
      'hooks/index.html',
      'en/hooks/index.html',
      'hooks/overview.html',
      'en/hooks/overview.html',
      'hooks/store.html',
      'en/hooks/store.html',
      'hooks/define-store.html',
      'en/hooks/define-store.html',
      'hooks/llms.txt',
      'hooks/llms-full.txt',
      'hooks/overview.md',
      'en/hooks/define-store.md',
      'hooks/assets/search-index-zh.json',
      'hooks/assets/search-index-en.json',
    ]
    for (const rel of requiredFiles) {
      expect(files, `missing ${rel}`).toContain(rel)
    }

    // Legacy top-level /docs/, /api/, /playground/, /components/, /use/ routes are gone
    for (const legacyPrefix of ['docs/', 'api/', 'playground/', 'components/', 'use/']) {
      expect(
        files.some((f) => f.startsWith(legacyPrefix) || f.startsWith(`en/${legacyPrefix}`)),
        `unexpected legacy prefix ${legacyPrefix}`,
      ).toBe(false)
    }

    // 2. Root llms.txt & merged llms-full.txt cover all 3 sub-sites
    const rootLlms = read('llms.txt')
    for (const token of [
      `${SITE_ORIGIN}/llms-full.txt`,
      `${SITE_ORIGIN}/framework/llms.txt`,
      `${SITE_ORIGIN}/lulu/llms.txt`,
      `${SITE_ORIGIN}/hooks/llms.txt`,
    ]) {
      expect(rootLlms).toContain(token)
    }
    const rootFull = read('llms-full.txt')
    expect(rootFull).toContain('# Vue Static Template · 核心框架完整文档')
    expect(rootFull).toContain('# LuLu UI（@vue-static-template/lulu）完整文档')
    expect(rootFull).toContain('# @vue-static-template/use')

    // 3. Strict per-site assetsDir isolation
    const homeAssets = files.filter((f) => f.startsWith('assets/'))
    expect(homeAssets.some((f) => f.startsWith('assets/css/'))).toBe(true)
    expect(homeAssets.some((f) => f.startsWith('assets/js/'))).toBe(true)
    expect(homeAssets.some((f) => f.includes('vendor/'))).toBe(false)
    expect(homeAssets.some((f) => f.includes('reactivity'))).toBe(false)
    expect(homeAssets.some((f) => f.includes('search-index'))).toBe(false)
    expect(files.some((f) => f.startsWith('framework/assets/css/'))).toBe(true)
    expect(files.some((f) => f.startsWith('lulu/assets/css/'))).toBe(true)
    expect(files.some((f) => f.startsWith('hooks/assets/css/'))).toBe(true)

    // 4. Zero reactivity chunk on Portal home & static guide/overview pages
    for (const zeroReactivityPage of [
      'index.html',
      'en/index.html',
      '404.html',
      'en/404.html',
      'framework/index.html',
      'en/framework/index.html',
      'lulu/getting-started.html',
      'hooks/overview.html',
    ]) {
      expect(
        read(zeroReactivityPage),
        `${zeroReactivityPage} must not load reactivity`,
      ).not.toMatch(REACTIVITY_RE)
    }

    // 5. CodeMirror / browser compiler strictly isolated to framework/playground/
    const htmlFiles = files.filter((f) => f.endsWith('.html'))
    const playgroundPages = new Set([
      'framework/playground/index.html',
      'en/framework/playground/index.html',
    ])
    for (const pg of playgroundPages) {
      expect(read(pg), `${pg} should load CodeMirror`).toMatch(CODEMIRROR_ASSET_RE)
    }
    const leakedCodeMirror = htmlFiles.filter(
      (rel) => !playgroundPages.has(rel) && CODEMIRROR_ASSET_RE.test(read(rel)),
    )
    expect(leakedCodeMirror).toEqual([])

    // 6. Minified HTML & hashed business JS across all 4 sites; zero shiki/marked leaks
    const sampleHtml = [
      'index.html',
      'en/index.html',
      'framework/index.html',
      'framework/docs/introduction.html',
      'lulu/index.html',
      'lulu/lu-button.html',
      'hooks/index.html',
      'hooks/define-store.html',
    ]
    const sampleBusinessJs = files.filter(
      (f) =>
        f.endsWith('.js') &&
        !f.includes('/vendor/') &&
        (f.startsWith('assets/js/pages/') ||
          f.startsWith('framework/assets/js/pages/') ||
          f.startsWith('lulu/assets/js/pages/') ||
          f.startsWith('hooks/assets/js/pages/')),
    )
    assertMinifiedHtmlAndHashedJs(sampleHtml, sampleBusinessJs, read)

    expect(files.some((f) => f.includes('shiki') || f.includes('marked'))).toBe(false)
    for (const vf of files.filter((f) => f.includes('/vendor/') && f.endsWith('.js'))) {
      const code = read(vf)
      expect(code, `Node/plugin leak in ${vf}`).not.toMatch(
        /\b(?:from|import)\s*['"](?:node:|vite-plugin-vue-static['"])/,
      )
    }

    // 7. Valid <html lang>, hreflang & alternates across all 4 sites (omitted on 404)
    const bilingualPairs: Array<[string, string, string]> = [
      ['index.html', 'en/index.html', ''],
      ['framework/index.html', 'en/framework/index.html', 'framework/'],
      [
        'framework/docs/introduction.html',
        'en/framework/docs/introduction.html',
        'framework/docs/introduction.html',
      ],
      [
        'framework/playground/index.html',
        'en/framework/playground/index.html',
        'framework/playground/',
      ],
      ['lulu/index.html', 'en/lulu/index.html', 'lulu/'],
      ['lulu/lu-button.html', 'en/lulu/lu-button.html', 'lulu/lu-button.html'],
      ['hooks/index.html', 'en/hooks/index.html', 'hooks/'],
      ['hooks/define-store.html', 'en/hooks/define-store.html', 'hooks/define-store.html'],
    ]
    for (const [zhRel, enRel, suffix] of bilingualPairs) {
      const zhHtml = read(zhRel)
      const enHtml = read(enRel)
      expect(zhHtml, `${zhRel} lang`).toContain('<html lang="zh-CN">')
      expect(enHtml, `${enRel} lang`).toContain('<html lang="en-US">')
      const expectedZhUrl = `${SITE_ORIGIN}/${suffix}`
      const expectedEnUrl = `${SITE_ORIGIN}/en/${suffix}`
      for (const html of [zhHtml, enHtml]) {
        expect(html).toContain(`<link rel="alternate" hreflang="zh-CN" href="${expectedZhUrl}"/>`)
        expect(html).toContain(`<link rel="alternate" hreflang="en-US" href="${expectedEnUrl}"/>`)
        expect(html).toContain(
          `<link rel="alternate" hreflang="x-default" href="${expectedZhUrl}"/>`,
        )
      }
    }
    for (const notFound of ['404.html', 'en/404.html']) {
      expect(read(notFound), `${notFound} should omit hreflang`).not.toContain('hreflang=')
    }

    // 8. Validate all autonomous search index targets & anchors across framework, lulu, hooks
    const searchFiles: Array<{ file: string; key: 'id' | 'path' }> = [
      { file: 'framework/assets/search-index-zh.json', key: 'id' },
      { file: 'framework/assets/search-index-en.json', key: 'id' },
      { file: 'lulu/assets/search-index-zh.json', key: 'path' },
      { file: 'lulu/assets/search-index-en.json', key: 'path' },
      { file: 'hooks/assets/search-index-zh.json', key: 'id' },
      { file: 'hooks/assets/search-index-en.json', key: 'id' },
    ]
    const badSearchTargets: string[] = []
    for (const { file, key } of searchFiles) {
      const entries = JSON.parse(read(file)) as Array<Record<string, string>>
      expect(entries.length, `${file} should have entries`).toBeGreaterThan(10)
      for (const entry of entries) {
        const target = entry[key] ?? ''
        const [filePart, hashPart] = target.split('#')
        if (!filePart || !fs.existsSync(path.join(SITES_DIST, filePart))) {
          badSearchTargets.push(`${file}: missing file ${target}`)
          continue
        }
        if (hashPart && !read(filePart).includes(`id="${hashPart}"`)) {
          badSearchTargets.push(`${file}: missing anchor ${target}`)
        }
      }
    }
    expect(badSearchTargets).toEqual([])

    // 9. Zero broken internal links, broken images, or raw backticks across ALL assembled pages
    assertAllAssembledLinksValid(SITES_DIST, files, read, SITE_BASE)
    assertSiteDistAssetsAndBackticks(SITES_DIST, files, read, SITE_BASE)
  }, 120_000)
})
