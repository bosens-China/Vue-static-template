import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createServer } from 'vite'
import { vueStatic } from '../src/index.js'
import { createFrameworkFiles } from '../../../sites/framework/src/data/llms.js'
import { createHomeLlmsFiles } from '../../../sites/home/src/data/llms.js'
import {
  assertMinifiedHtmlAndHashedJs,
  assertSiteDistAssetsAndBackticks,
} from '../../../tests/site/site-dist-assertions.js'
import { createTempTracker, listFilesRecursive, repoRoot } from './helpers.js'

const { createTempDir, cleanup } = createTempTracker()

afterEach(cleanup)

describe('vite-plugin-vue-static standalone sites integration & dev server', () => {
  it('builds sites/home and sites/framework into isolated custom assetsDir layouts without cross-site coupling', async () => {
    const homeRoot = path.join(repoRoot, 'sites/home')
    const homeOutDir = createTempDir('vue-static-home-dist-')

    await build({
      root: homeRoot,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(homeRoot, 'src') } },
      build: { outDir: homeOutDir, emptyOutDir: true, assetsDir: 'assets' },
      plugins: [
        vueStatic({
          site: 'https://bosens-china.github.io/Vue-static-template',
          i18n: {
            defaultLocale: 'zh',
            locales: ['zh', 'en'],
            htmlLangs: { zh: 'zh-CN', en: 'en-US' },
          },
          writeRoutesDts: false,
          diagnostics: { rules: { BROKEN_STATIC_LINK: 'off' } },
          files: () => createHomeLlmsFiles(),
        }),
      ],
    })

    const homeFiles = listFilesRecursive(homeOutDir)
    const readHome = (rel: string) => fs.readFileSync(path.join(homeOutDir, rel), 'utf8')
    expect(homeFiles).toContain('index.html')
    expect(homeFiles).toContain('en/index.html')
    expect(homeFiles).toContain('404.html')
    expect(homeFiles).toContain('en/404.html')
    expect(homeFiles).toContain('llms.txt')
    expect(homeFiles.some((f) => f.includes('vendor/'))).toBe(false)
    expect(homeFiles.some((f) => f.includes('reactivity'))).toBe(false)
    expect(readHome('index.html')).toContain('<script type="speculationrules">')
    expect(readHome('index.html')).not.toContain('codemirror')

    const frameworkRoot = path.join(repoRoot, 'sites/framework')
    const frameworkOutDir = createTempDir('vue-static-framework-dist-')

    await build({
      root: frameworkRoot,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(frameworkRoot, 'src') } },
      build: {
        outDir: frameworkOutDir,
        emptyOutDir: true,
        assetsDir: 'framework/assets',
      },
      plugins: [
        vueStatic({
          site: 'https://bosens-china.github.io/Vue-static-template',
          i18n: {
            defaultLocale: 'zh',
            locales: ['zh', 'en'],
            htmlLangs: { zh: 'zh-CN', en: 'en-US' },
          },
          writeRoutesDts: false,
          diagnostics: { rules: { BROKEN_STATIC_LINK: 'off' } },
          files: () => createFrameworkFiles(),
        }),
      ],
    })

    const fwFiles = listFilesRecursive(frameworkOutDir)
    const readFw = (rel: string) => fs.readFileSync(path.join(frameworkOutDir, rel), 'utf8')

    // Zero top-level assets/ leak when build.assetsDir = 'framework/assets'
    expect(fwFiles.some((f) => f.startsWith('assets/'))).toBe(false)
    expect(
      fwFiles.some((f) => /^framework\/assets\/css\/common(?:-\d+)?-[a-f0-9]+\.css$/.test(f)),
    ).toBe(true)
    expect(
      fwFiles.some((f) => /^framework\/assets\/js\/vendor\/reactivity-[\w-]+\.js$/.test(f)),
    ).toBe(true)
    expect(fwFiles).toContain('framework/index.html')
    expect(fwFiles).toContain('en/framework/index.html')
    expect(fwFiles).toContain('framework/docs/introduction.html')
    expect(fwFiles).toContain('framework/docs/quick-start.html')
    expect(fwFiles).toContain('framework/api/index.html')
    expect(fwFiles).toContain('framework/api/vite-plugin.html')
    expect(fwFiles).toContain('framework/playground/index.html')
    expect(fwFiles).toContain('en/framework/playground/index.html')
    expect(fwFiles).toContain('framework/llms.txt')
    expect(fwFiles).toContain('framework/llms-full.txt')
    expect(fwFiles).toContain('framework/assets/search-index-zh.json')
    expect(fwFiles).toContain('framework/assets/search-index-en.json')

    const playgroundHtml = readFw('framework/playground/index.html')
    expect(playgroundHtml).not.toContain('<textarea')
    expect(playgroundHtml).toContain('data-ref="editorHost"')
    expect(playgroundHtml).toContain('<iframe')
    expect(playgroundHtml).toContain('sandbox="allow-scripts"')

    const playgroundJsFile = fwFiles.find((f) =>
      /^framework\/assets\/js\/pages\/framework\/playground\/index-[\w-]+\.js$/.test(f),
    )
    expect(playgroundJsFile).toBeDefined()
    const playgroundJs = readFw(playgroundJsFile!)
    expect(playgroundJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)

    // CodeMirror isolated strictly to playground pages
    const nonPlaygroundHtml = fwFiles.filter(
      (f) =>
        f.endsWith('.html') &&
        f !== 'framework/playground/index.html' &&
        f !== 'en/framework/playground/index.html',
    )
    for (const rel of nonPlaygroundHtml) {
      expect(readFw(rel), `Unexpected CodeMirror in ${rel}`).not.toMatch(/codemirror/i)
    }

    expect(readFw('framework/docs/quick-start.html')).toContain('class="shiki')
    expect(readFw('framework/api/core.html')).toContain('compileSfcBrowser')
    expect(readFw('framework/api/node.html')).toContain('injectHtmlShell')
    expect(fwFiles.some((f) => f.includes('shiki') || f.includes('marked'))).toBe(false)

    assertMinifiedHtmlAndHashedJs(
      [
        'framework/index.html',
        'framework/docs/introduction.html',
        'framework/api/vite-plugin.html',
      ],
      fwFiles.filter((f) => f.startsWith('framework/assets/js/pages/') && f.endsWith('.js')),
      readFw,
    )
    assertSiteDistAssetsAndBackticks(frameworkOutDir, fwFiles, readFw)
  }, 60_000)

  it('serves sites/home and sites/framework routes and virtual modules in dev server mode', async () => {
    const homeRoot = path.join(repoRoot, 'sites/home')
    const homeServer = await createServer({
      root: homeRoot,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(homeRoot, 'src') } },
      plugins: [
        vueStatic({
          i18n: {
            defaultLocale: 'zh',
            locales: ['zh', 'en'],
            htmlLangs: { zh: 'zh-CN', en: 'en-US' },
          },
          writeRoutesDts: false,
        }),
      ],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })

    try {
      const rawHomeHtml = fs.readFileSync(path.join(homeRoot, 'index.html'), 'utf8')
      const homeHtml = await homeServer.transformIndexHtml('/', rawHomeHtml)
      expect(homeHtml).toContain('/__vue-static/assets/js/pages/index.js')
      expect(homeHtml).toContain('Vue Static Template')
      const enHomeHtml = await homeServer.transformIndexHtml('/en/', rawHomeHtml)
      expect(enHomeHtml).toContain('<html lang="en-US">')
    } finally {
      await homeServer.close()
    }

    const fwRoot = path.join(repoRoot, 'sites/framework')
    const fwServer = await createServer({
      root: fwRoot,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(fwRoot, 'src') } },
      build: { assetsDir: 'framework/assets' },
      plugins: [
        vueStatic({
          i18n: {
            defaultLocale: 'zh',
            locales: ['zh', 'en'],
            htmlLangs: { zh: 'zh-CN', en: 'en-US' },
          },
          writeRoutesDts: false,
        }),
      ],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })

    try {
      const rawFwHtml = fs.readFileSync(path.join(fwRoot, 'index.html'), 'utf8')
      expect(await fwServer.transformIndexHtml('/framework/', rawFwHtml)).toContain(
        'Vue Static Template',
      )
      expect(await fwServer.transformIndexHtml('/framework/docs/quick-start', rawFwHtml)).toContain(
        'class="shiki',
      )
      expect(await fwServer.transformIndexHtml('/framework/api/core', rawFwHtml)).toContain(
        'compilePage(options)',
      )
      expect(await fwServer.transformIndexHtml('/framework/api/node', rawFwHtml)).toContain(
        'injectHtmlShell',
      )
      const pgHtml = await fwServer.transformIndexHtml('/framework/playground/', rawFwHtml)
      expect(pgHtml).toContain('/__vue-static/assets/js/pages/framework/playground/index.js')

      const pgMod = await fwServer.transformRequest(
        '/__vue-static/assets/js/pages/framework/playground/index.js',
      )
      expect(pgMod?.code).toContain('compileSfcBrowser')
    } finally {
      await fwServer.close()
    }
  }, 45_000)
})
