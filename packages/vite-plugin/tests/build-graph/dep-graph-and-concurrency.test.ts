import fs from 'node:fs'
import path from 'node:path'
import {
  VueStaticCompileError,
  createComponentIdentityRegistry,
  type CompileDiagnostic,
} from '@vue-static-template/core'
import { build, createServer, type Plugin, type ResolvedConfig, type ViteDevServer } from 'vite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markdown } from '../../../markdown/dist/index.js'
import { prepareBuildState } from '../../src/assets/build-bundle.js'
import { mapWithConcurrency } from '../../src/assets/dep-graph/concurrency.js'
import { BuildDependencyGraph } from '../../src/assets/dep-graph/index.js'
import { createSiteCompileSession } from '../../src/assets/helpers/site-session.js'
import { compileViteRoute } from '../../src/extensions/compile-route.js'
import vueStatic from '../../src/index.js'
import { createStaticDataResolver } from '../../src/resolver.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const testAliases = {
  'vite-plugin-vue-static': path.resolve(import.meta.dirname, '../../dist/index.js'),
  '@vue-static-template/markdown': path.resolve(
    import.meta.dirname,
    '../../../markdown/dist/index.js',
  ),
}

async function triggerHotUpdate(plugin: Plugin, server: ViteDevServer, file: string) {
  const hook = plugin.handleHotUpdate
  const fn = typeof hook === 'function' ? hook : hook?.handler
  expect(fn).toBeTypeOf('function')
  await fn!.call({} as never, {
    file,
    timestamp: Date.now(),
    modules: [],
    read: () => fs.readFileSync(file, 'utf-8'),
    server,
  })
}

async function startTestDevServer(
  root: string,
  plugin: Plugin,
  alias?: Record<string, string>,
): Promise<{ server: ViteDevServer; origin: string }> {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    ...(alias ? { resolve: { alias } } : {}),
    plugins: [plugin],
    server: { port: 0, host: '127.0.0.1', hmr: false },
  })
  await server.listen()
  const addr = server.httpServer?.address()
  return { server, origin: `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}` }
}

function spyFileReads(suffixes: Record<string, string>) {
  const orig = fs.readFileSync.bind(fs)
  const counts: Record<string, number> = Object.fromEntries(
    Object.keys(suffixes).map((k) => [k, 0]),
  )
  vi.spyOn(fs, 'readFileSync').mockImplementation(((
    file: fs.PathOrFileDescriptor,
    ...rest: unknown[]
  ) => {
    const str = typeof file === 'string' ? file.replace(/\\/g, '/') : ''
    for (const [key, suffix] of Object.entries(suffixes)) {
      if (str.endsWith(suffix)) counts[key] = (counts[key] ?? 0) + 1
    }
    return (orig as (...args: unknown[]) => unknown)(file, ...rest)
  }) as typeof fs.readFileSync)
  const reset = () => {
    for (const key of Object.keys(counts)) counts[key] = 0
  }
  return { counts, reset }
}

afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
})

describe('BuildDependencyGraph unit behavior', () => {
  it('records, updates, removes, and reverse-looks up layouts, components, content, data, and type deps', () => {
    const graph = new BuildDependencyGraph()
    const root = path.resolve('/workspace/site')
    const layout = path.join(root, 'src/pages/layout.vue')
    const card = path.join(root, 'src/components/Card.vue')
    const dataFile = path.join(root, 'src/data/articles.ts')
    const typeDep = path.join(root, 'src/types/article.ts')
    const alphaEntry = path.join(root, 'src/pages/alpha.vue')
    const postMd = path.join(root, 'src/pages/blog/post-a.md')

    graph.recordPage('alpha.html', {
      entryFile: alphaEntry,
      layouts: [layout],
      usedFiles: [alphaEntry, card, dataFile],
      typeDependencyFiles: [typeDep],
    })
    graph.recordPage('blog/post-a.html', {
      entryFile: postMd,
      layouts: [layout],
      usedFiles: [postMd, card],
    })

    expect(graph.size).toBe(2)
    expect([...graph.getAffectedRoutes(layout)].sort()).toEqual(['alpha.html', 'blog/post-a.html'])
    expect([...graph.getAffectedRoutes(card)].sort()).toEqual(['alpha.html', 'blog/post-a.html'])
    expect([...graph.getAffectedRoutes(dataFile)]).toEqual(['alpha.html'])
    expect([...graph.getAffectedRoutes(typeDep)]).toEqual(['alpha.html'])
    expect([...graph.getAffectedRoutes(postMd)]).toEqual(['blog/post-a.html'])

    const affected = graph.getAffectedRoutes(path.join(root, 'src/pages/../components/Card.vue'))
    expect([...affected].sort()).toEqual(['alpha.html', 'blog/post-a.html'])
    affected.clear()
    expect(graph.getAffectedRoutes(card).size).toBe(2)

    graph.recordPage('alpha.html', {
      entryFile: alphaEntry,
      layouts: [layout],
      usedFiles: [alphaEntry],
    })
    expect(graph.getAffectedRoutes(dataFile).size).toBe(0)
    expect(graph.hasFile(dataFile)).toBe(false)
    expect(graph.hasFile(typeDep)).toBe(false)
    expect([...graph.getAffectedRoutes(card)]).toEqual(['blog/post-a.html'])

    graph.removePage('blog/post-a.html')
    expect(graph.size).toBe(1)
    expect(graph.hasFile(card)).toBe(false)
    expect([...graph.getAffectedRoutes(layout)]).toEqual(['alpha.html'])

    graph.clear()
    expect(graph.size).toBe(0)
    expect(graph.getAffectedRoutes(layout).size).toBe(0)
  })
})

describe('Surgical dev invalidation via BuildDependencyGraph', () => {
  it('invalidates only affected cached routes when editing a .vue component or .ts data module', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Surgical Dev</title></head><body></body></html>`,
      'src/components/Badge.vue': `<template><span class="badge">Badge v1</span></template>\n`,
      'src/data/feed.ts': `export const FEED_LABEL = 'Feed v1'\n`,
      'src/pages/alpha.vue': `<script setup lang="ts">\nimport Badge from '@/components/Badge.vue'\n</script>\n<template><main>Alpha <Badge /></main></template>\n`,
      'src/pages/beta.vue': `<script setup lang="ts">\nimport { FEED_LABEL } from '@/data/feed'\n</script>\n<template><main>Beta {{ FEED_LABEL }}</main></template>\n`,
      'src/pages/gamma.vue': `<template><main>Gamma static</main></template>\n`,
    })

    const plugin = vueStatic({ format: false })
    const { server, origin } = await startTestDevServer(root, plugin)
    try {
      expect(await (await fetch(`${origin}/alpha`)).text()).toContain('Badge v1')
      expect(await (await fetch(`${origin}/beta`)).text()).toContain('Feed v1')
      expect(await (await fetch(`${origin}/gamma`)).text()).toContain('Gamma static')

      const { counts, reset } = spyFileReads({
        alpha: '/src/pages/alpha.vue',
        beta: '/src/pages/beta.vue',
        gamma: '/src/pages/gamma.vue',
      })

      const badgeFile = path.join(root, 'src/components/Badge.vue')
      fs.writeFileSync(badgeFile, `<template><span class="badge">Badge v2</span></template>\n`)
      reset()
      await triggerHotUpdate(plugin, server, badgeFile)

      expect(await (await fetch(`${origin}/beta`)).text()).toContain('Feed v1')
      expect(await (await fetch(`${origin}/gamma`)).text()).toContain('Gamma static')
      expect(counts.beta).toBe(0)
      expect(counts.gamma).toBe(0)
      expect(await (await fetch(`${origin}/alpha`)).text()).toContain('Badge v2')
      expect(counts.alpha).toBeGreaterThan(0)

      const feedFile = path.join(root, 'src/data/feed.ts')
      fs.writeFileSync(feedFile, `export const FEED_LABEL = 'Feed v2'\n`)
      reset()
      await triggerHotUpdate(plugin, server, feedFile)

      expect(await (await fetch(`${origin}/alpha`)).text()).toContain('Badge v2')
      expect(await (await fetch(`${origin}/gamma`)).text()).toContain('Gamma static')
      expect(counts.alpha).toBe(0)
      expect(counts.gamma).toBe(0)
      expect(await (await fetch(`${origin}/beta`)).text()).toContain('Feed v2')
      expect(counts.beta).toBeGreaterThan(0)
    } finally {
      await server.close()
    }
  }, 30_000)

  it('invalidates only the edited .md route while keeping unrelated .md and .vue routes cached', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>MD Surgical</title></head><body></body></html>`,
      'src/pages/blog/post-a.md': `---\ntitle: Post A\n---\n\nAlpha markdown v1.\n`,
      'src/pages/blog/post-b.md': `---\ntitle: Post B\n---\n\nBeta markdown v1.\n`,
      'src/pages/about.vue': `<template><main>About Page</main></template>\n`,
    })

    const plugin = vueStatic({ extensions: [markdown()], format: false })
    const { server, origin } = await startTestDevServer(root, plugin, {
      ...testAliases,
      '@': path.join(root, 'src'),
    })
    try {
      expect(await (await fetch(`${origin}/blog/post-a`)).text()).toContain('Alpha markdown v1.')
      expect(await (await fetch(`${origin}/blog/post-b`)).text()).toContain('Beta markdown v1.')
      expect(await (await fetch(`${origin}/about`)).text()).toContain('About Page')

      const { counts, reset } = spyFileReads({
        postA: '/src/pages/blog/post-a.md',
        postB: '/src/pages/blog/post-b.md',
        about: '/src/pages/about.vue',
      })

      const postAFile = path.join(root, 'src/pages/blog/post-a.md')
      fs.writeFileSync(postAFile, `---\ntitle: Post A\n---\n\nAlpha markdown v2.\n`)
      reset()
      await triggerHotUpdate(plugin, server, postAFile)

      expect(await (await fetch(`${origin}/blog/post-b`)).text()).toContain('Beta markdown v1.')
      expect(await (await fetch(`${origin}/about`)).text()).toContain('About Page')
      expect(counts.postB).toBe(0)
      expect(counts.about).toBe(0)
      expect(await (await fetch(`${origin}/blog/post-a`)).text()).toContain('Alpha markdown v2.')
      expect(counts.postA).toBeGreaterThan(0)
    } finally {
      await server.close()
    }
  }, 30_000)
})

describe('Bounded concurrent page compilation and module deduplication', () => {
  it('enforces bounded concurrency limit and preserves exact output ordering', async () => {
    let active = 0
    let peak = 0
    const inputs = Array.from({ length: 24 }, (_, i) => i)
    const results = await mapWithConcurrency(inputs, 4, async (n) => {
      active++
      peak = Math.max(peak, active)
      await new Promise((resolve) => setTimeout(resolve, (24 - n) % 7))
      active--
      return n * 10
    })

    expect(peak).toBeLessThanOrEqual(4)
    expect(peak).toBeGreaterThan(1)
    expect(results).toEqual(inputs.map((n) => n * 10))
  })

  it('deduplicates slow async data module across 32 concurrent routes and matches serial output byte-for-byte', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Concurrent Build</title></head><body></body></html>`,
      'src/data/articles.ts': [
        `const g = globalThis as { __vstConcurrentDataExecs?: number }`,
        `g.__vstConcurrentDataExecs = (g.__vstConcurrentDataExecs ?? 0) + 1`,
        `await new Promise((resolve) => setTimeout(resolve, 25))`,
        `export const SITE_TAG = 'concurrent-dedup-v1'`,
        `export const TOTAL_ITEMS = 32`,
      ].join('\n'),
      'src/components/alpha/Card.vue': `<script setup lang="ts">\nconst { label } = defineProps<{ label: string }>()\n</script>\n<template><section class="card alpha">{{ label }}</section></template>\n<style scoped>.card { color: #1d4ed8; }</style>\n`,
      'src/components/beta/Card.vue': `<script setup lang="ts">\nconst { label } = defineProps<{ label: string }>()\n</script>\n<template><section class="card beta">{{ label }}</section></template>\n<style scoped>.card { color: #047857; }</style>\n`,
      'src/pages/posts/[slug].paths.ts': `export default () => Array.from({ length: 32 }, (_, i) => ({ params: { slug: 'post-' + String(i + 1).padStart(2, '0') }, props: { index: i + 1, variant: i % 2 === 0 ? 'alpha' : 'beta' } }))\n`,
      'src/pages/posts/[slug].vue': `<script setup lang="ts">\nimport AlphaCard from '@/components/alpha/Card.vue'\nimport BetaCard from '@/components/beta/Card.vue'\nimport { SITE_TAG, TOTAL_ITEMS } from '@/data/articles'\nconst { index, variant } = defineProps<{ index: number; variant: string }>()\n</script>\n<template>\n  <main :data-tag="SITE_TAG" :data-total="TOTAL_ITEMS">\n    <AlphaCard v-if="variant === 'alpha'" :label="'Alpha #' + index" />\n    <BetaCard v-else :label="'Beta #' + index" />\n  </main>\n</template>\n`,
    })

    const g = globalThis as { __vstConcurrentDataExecs?: number }
    g.__vstConcurrentDataExecs = 0

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ format: false })],
    })
    expect(g.__vstConcurrentDataExecs).toBe(1)
    expect(fs.readFileSync(path.join(root, 'dist/posts/post-01.html'), 'utf-8')).toContain(
      'data-v-alpha-card',
    )
    expect(fs.readFileSync(path.join(root, 'dist/posts/post-32.html'), 'utf-8')).toContain(
      'data-v-beta-card',
    )

    const runPrepared = async (concurrency: number) => {
      g.__vstConcurrentDataExecs = 0
      const session = createSiteCompileSession({
        virtualPrefix: '\0vue-static:',
        devPrefix: '/__vue-static/',
        vendorPrefix: 'assets/js/vendor/',
      })
      session.configure(root)
      const mockConfig = {
        command: 'build',
        root,
        base: '/',
        resolve: { alias: [{ find: '@', replacement: path.join(root, 'src') }] },
        logger: { warn: () => undefined },
      } as unknown as ResolvedConfig
      const loadModule = (filePath: string) =>
        session.loadModule(filePath, mockConfig, () => undefined)
      const resolver = createStaticDataResolver({
        root,
        aliases: mockConfig.resolve.alias,
        moduleCache: session.moduleCache,
        loadModule,
      })
      const identityRegistry = createComponentIdentityRegistry({ rootDir: root })
      session.identityRegistry = identityRegistry
      try {
        const state = await prepareBuildState({
          root,
          pagesDirOption: 'src/pages',
          cleanUrls: false,
          aliases: mockConfig.resolve.alias,
          identityRegistry,
          loadModule,
          concurrency,
          compileRoute: (route) =>
            compileViteRoute({
              route,
              resolvedConfig: mockConfig,
              resolver,
              options: { format: false },
              pagesDirOption: 'src/pages',
              cleanUrls: false,
              explicitBase: null,
              session,
            }),
        })
        return { state, dataExecs: g.__vstConcurrentDataExecs }
      } finally {
        await session.closeModuleRunner()
      }
    }

    const serial = await runPrepared(1)
    const concurrent = await runPrepared(8)
    expect(serial.dataExecs).toBe(1)
    expect(concurrent.dataExecs).toBe(1)
    expect(concurrent.state.compiledList.map((c) => c.route.htmlFileName)).toEqual(
      serial.state.compiledList.map((c) => c.route.htmlFileName),
    )
    for (let i = 0; i < serial.state.compiledList.length; i++) {
      expect(concurrent.state.compiledList[i]!.result.html).toBe(
        serial.state.compiledList[i]!.result.html,
      )
      expect(concurrent.state.compiledList[i]!.result.styles).toEqual(
        serial.state.compiledList[i]!.result.styles,
      )
      expect(concurrent.state.compiledList[i]!.result.scripts).toEqual(
        serial.state.compiledList[i]!.result.scripts,
      )
    }
    expect([...concurrent.state.virtualScripts.entries()]).toEqual([
      ...serial.state.virtualScripts.entries(),
    ])
  }, 30_000)

  it('preserves exact per-route error and Owner Stack attribution when a page fails during concurrent compilation', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Owner Stack</title></head><body></body></html>`,
      'src/components/BadLeaf.vue': `<script setup lang="ts">\nconst { item } = defineProps<{ item?: { title: string } }>()\n</script>\n<template><span>{{ item.title }}</span></template>\n`,
      'src/components/Wrapper.vue': `<script setup lang="ts">\nimport BadLeaf from './BadLeaf.vue'\n</script>\n<template><div class="wrapper"><BadLeaf /></div></template>\n`,
      'src/pages/ok/[slug].paths.ts': `export default () => Array.from({ length: 16 }, (_, i) => ({ params: { slug: 'ok-' + i } }))\n`,
      'src/pages/ok/[slug].vue': `<template><main>OK</main></template>\n`,
      'src/pages/broken.vue': `<script setup lang="ts">\nimport Wrapper from '@/components/Wrapper.vue'\n</script>\n<template><main><Wrapper /></main></template>\n`,
    })

    const diagnostics: CompileDiagnostic[] = []
    let caught: unknown
    try {
      await build({
        root,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic({ format: false, onDiagnostic: (diag) => diagnostics.push(diag) })],
      })
    } catch (err) {
      caught = err
    }

    expect(caught).toBeDefined()
    const diag =
      caught instanceof VueStaticCompileError
        ? caught.diagnostic
        : diagnostics.find((d) => d.code === 'STATIC_EVAL_ERROR')
    expect(diag).toBeDefined()
    expect(diag!.code).toBe('STATIC_EVAL_ERROR')
    expect(diag!.file.replace(/\\/g, '/')).toContain('src/components/BadLeaf.vue')
    expect(diag!.related?.length).toBeGreaterThanOrEqual(2)
    const relatedFiles = (diag!.related ?? []).map((r) => r.file.replace(/\\/g, '/'))
    expect(relatedFiles.some((f) => f.endsWith('src/components/Wrapper.vue'))).toBe(true)
    expect(relatedFiles.some((f) => f.endsWith('src/pages/broken.vue'))).toBe(true)
    expect((diag!.related ?? []).some((r) => r.message?.includes('[route "/broken"]'))).toBe(true)
  }, 30_000)
})
