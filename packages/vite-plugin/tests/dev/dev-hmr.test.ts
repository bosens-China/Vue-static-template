import fs from 'node:fs'
import path from 'node:path'
import { build, createServer } from 'vite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEV_CSS_HMR_EVENT } from '../../src/assets/helpers/dev-css.js'
import vueStatic from '../../src/index.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()

afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
})

describe('vite dev graded cache invalidation and pure-CSS HMR', () => {
  it('hot-updates pure CSS changes without full-reload or .paths.ts re-execution, and keeps production HTML free of HMR scripts', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>HMR</title></head><body></body></html>`,
      'src/tokens.css': `:root { --accent: #ef4444; }\n`,
      'src/pages/items/[slug].paths.ts': [
        `const g = globalThis as { __vstHmrPathsRuns?: number }`,
        `export default function () {`,
        `  g.__vstHmrPathsRuns = (g.__vstHmrPathsRuns ?? 0) + 1`,
        `  return [{ params: { slug: 'alpha' }, props: { title: 'Alpha' } }]`,
        `}`,
      ].join('\n'),
      'src/pages/items/[slug].vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template>
  <main class="box">{{ title }}</main>
</template>
<style scoped>
@import '../../tokens.css';
.box { color: var(--accent); background: #111111; }
</style>
`,
    })

    const g = globalThis as { __vstHmrPathsRuns?: number }
    g.__vstHmrPathsRuns = 0

    // Production build must NOT include any dev CSS HMR script
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic()],
    })
    const prodHtml = fs.readFileSync(path.join(root, 'dist/items/alpha.html'), 'utf-8')
    expect(prodHtml).not.toContain(DEV_CSS_HMR_EVENT)
    expect(prodHtml).not.toContain('@vite/client')

    g.__vstHmrPathsRuns = 0
    const plugin = vueStatic({ format: false })
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [plugin],
      server: { port: 0, host: '127.0.0.1', hmr: false },
    })

    const sentEvents: unknown[] = []
    const origSend = server.ws.send.bind(server.ws)
    server.ws.send = ((payload: unknown) => {
      sentEvents.push(payload)
      return origSend(payload as never)
    }) as typeof server.ws.send

    try {
      await server.listen()
      const addr = server.httpServer?.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const origin = `http://127.0.0.1:${port}`

      const initialHtml = await (await fetch(`${origin}/items/alpha`)).text()
      expect(initialHtml).toContain(DEV_CSS_HMR_EVENT)
      expect(initialHtml).toContain('@vite/client')
      expect(g.__vstHmrPathsRuns).toBe(1)

      const cssHrefMatch = /href="(\/__vue-static\/assets\/css\/[^"]+\.css)"/.exec(initialHtml)
      expect(cssHrefMatch?.[1]).toBeTruthy()
      const cssHref = cssHrefMatch![1]!
      const css1 = await (await fetch(`${origin}${cssHref}`)).text()
      expect(css1).toContain('#111111')
      expect(css1).toContain('#ef4444')

      const triggerHmr = async (file: string) => {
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

      // 1. Pure <style> edit in .vue -> custom CSS HMR event, NO full-reload, NO .paths.ts rerun
      const pageFile = path.join(root, 'src/pages/items/[slug].vue')
      fs.writeFileSync(
        pageFile,
        fs.readFileSync(pageFile, 'utf-8').replace('#111111', '#222222'),
        'utf-8',
      )
      sentEvents.length = 0
      await triggerHmr(pageFile)

      expect(sentEvents).toHaveLength(1)
      expect(sentEvents[0]).toMatchObject({
        type: 'custom',
        event: DEV_CSS_HMR_EVENT,
        data: { paths: [cssHref] },
      })
      expect(g.__vstHmrPathsRuns).toBe(1)
      const css2 = await (await fetch(`${origin}${cssHref}?t=123`)).text()
      expect(css2).toContain('#222222')

      // 2. Imported CSS dependency edit -> custom CSS HMR event, NO full-reload, NO .paths.ts rerun
      const tokensFile = path.join(root, 'src/tokens.css')
      fs.writeFileSync(tokensFile, `:root { --accent: #3b82f6; }\n`, 'utf-8')
      sentEvents.length = 0
      await triggerHmr(tokensFile)

      expect(sentEvents).toHaveLength(1)
      expect(sentEvents[0]).toMatchObject({
        type: 'custom',
        event: DEV_CSS_HMR_EVENT,
        data: { paths: [cssHref] },
      })
      expect(g.__vstHmrPathsRuns).toBe(1)
      const css3 = await (await fetch(`${origin}${cssHref}?t=456`)).text()
      expect(css3).toContain('#3b82f6')

      // 3. Template HTML change -> falls back to full-reload, STILL preserves cachedRoutes (.paths.ts not re-run)
      fs.writeFileSync(
        pageFile,
        fs.readFileSync(pageFile, 'utf-8').replace('{{ title }}', 'Updated: {{ title }}'),
        'utf-8',
      )
      sentEvents.length = 0
      await triggerHmr(pageFile)

      expect(sentEvents).toEqual([{ type: 'full-reload' }])
      const reloadedHtml = await (await fetch(`${origin}/items/alpha`)).text()
      expect(reloadedHtml).toContain('Updated: Alpha')
      expect(g.__vstHmrPathsRuns).toBe(1)

      // 4. Editing .paths.ts triggers full invalidation and re-executes .paths.ts on next request
      const pathsFile = path.join(root, 'src/pages/items/[slug].paths.ts')
      fs.writeFileSync(
        pathsFile,
        fs.readFileSync(pathsFile, 'utf-8').replace("'Alpha'", "'Alpha v2'"),
        'utf-8',
      )
      sentEvents.length = 0
      await triggerHmr(pathsFile)

      expect(sentEvents).toEqual([{ type: 'full-reload' }])
      const pathsReloadedHtml = await (await fetch(`${origin}/items/alpha`)).text()
      expect(pathsReloadedHtml).toContain('Alpha v2')
      expect(g.__vstHmrPathsRuns).toBe(2)
    } finally {
      await server.close()
    }
  }, 30_000)

  it('clears cachedResolver negative hits when a missing component file is added without re-running .paths.ts', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Resolver Reset</title></head><body></body></html>`,
      'src/pages/items/[slug].paths.ts': [
        `const g = globalThis as { __vstResolverPathsRuns?: number }`,
        `export default function () {`,
        `  g.__vstResolverPathsRuns = (g.__vstResolverPathsRuns ?? 0) + 1`,
        `  return [{ params: { slug: 'demo' }, props: { label: 'Demo' } }]`,
        `}`,
      ].join('\n'),
      'src/pages/items/[slug].vue': `<script setup lang="ts">
import LateBadge from '../../components/LateBadge.vue'
const { label } = defineProps<{ label: string }>()
</script>
<template>
  <main>{{ label }}<LateBadge /></main>
</template>
`,
    })

    const g = globalThis as { __vstResolverPathsRuns?: number }
    g.__vstResolverPathsRuns = 0

    const plugin = vueStatic({ format: false })
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [plugin],
      server: { port: 0, host: '127.0.0.1', hmr: false },
    })

    try {
      await server.listen()
      const addr = server.httpServer?.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const origin = `http://127.0.0.1:${port}`

      // 1. Initial request fails because LateBadge.vue does not exist yet (caches null in resolveImportCache)
      const failRes = await fetch(`${origin}/items/demo`)
      expect(failRes.status).toBe(500)
      expect(g.__vstResolverPathsRuns).toBe(1)

      // 2. Create LateBadge.vue and emit non-page watcher 'add' + handleHotUpdate on page
      const badgeFile = path.join(root, 'src/components/LateBadge.vue')
      fs.mkdirSync(path.dirname(badgeFile), { recursive: true })
      fs.writeFileSync(badgeFile, `<template><span class="late-badge">Arrived</span></template>\n`)
      server.watcher.emit('add', badgeFile)

      const pageFile = path.join(root, 'src/pages/items/[slug].vue')
      const hook = plugin.handleHotUpdate
      const fn = typeof hook === 'function' ? hook : hook?.handler
      await fn!.call({} as never, {
        file: pageFile,
        timestamp: Date.now(),
        modules: [],
        read: () => fs.readFileSync(pageFile, 'utf-8'),
        server,
      })

      // 3. Subsequent request compiles cleanly with the newly added component and does NOT re-run .paths.ts
      const okRes = await fetch(`${origin}/items/demo`)
      expect(okRes.status).toBe(200)
      const okHtml = await okRes.text()
      expect(okHtml).toContain('Demo')
      expect(okHtml).toContain('late-badge')
      expect(okHtml).toContain('Arrived')
      expect(g.__vstResolverPathsRuns).toBe(1)
    } finally {
      await server.close()
    }
  }, 30_000)

  it('recompiles only affected routes on <style> edits and skips speculative recompiles on <template>/<script> edits (M3)', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Targeted HMR</title></head><body></body></html>`,
      'src/pages/alpha.vue': `<script setup lang="ts">
const label = 'Alpha'
</script>
<template><main class="alpha">{{ label }}</main></template>
<style scoped>.alpha { color: #111111; }</style>
`,
      'src/pages/beta.vue': `<script setup lang="ts">
const label = 'Beta'
</script>
<template><main class="beta">{{ label }}</main></template>
<style scoped>.beta { color: #999999; }</style>
`,
    })

    const plugin = vueStatic({ format: false })
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [plugin],
      server: { port: 0, host: '127.0.0.1', hmr: false },
    })

    const sentEvents: unknown[] = []
    const origSend = server.ws.send.bind(server.ws)
    server.ws.send = ((payload: unknown) => {
      sentEvents.push(payload)
      return origSend(payload as never)
    }) as typeof server.ws.send

    try {
      await server.listen()
      const addr = server.httpServer?.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const origin = `http://127.0.0.1:${port}`

      const alphaHtml = await (await fetch(`${origin}/alpha`)).text()
      const betaHtml = await (await fetch(`${origin}/beta`)).text()
      expect(alphaHtml).toContain('Alpha')
      expect(betaHtml).toContain('Beta')

      const alphaFile = path.join(root, 'src/pages/alpha.vue')
      const origReadFileSync = fs.readFileSync.bind(fs)
      let alphaCompiles = 0
      let betaCompiles = 0
      vi.spyOn(fs, 'readFileSync').mockImplementation(((
        file: fs.PathOrFileDescriptor,
        ...rest: unknown[]
      ) => {
        const str = typeof file === 'string' ? file.replace(/\\/g, '/') : ''
        if (str.endsWith('/src/pages/alpha.vue')) alphaCompiles++
        if (str.endsWith('/src/pages/beta.vue')) betaCompiles++
        return (origReadFileSync as (...args: unknown[]) => unknown)(file, ...rest)
      }) as typeof fs.readFileSync)

      const triggerHmr = async (file: string, nextContent: string) => {
        const hook = plugin.handleHotUpdate
        const fn = typeof hook === 'function' ? hook : hook?.handler
        await fn!.call({} as never, {
          file,
          timestamp: Date.now(),
          modules: [],
          read: () => nextContent,
          server,
        })
      }

      // 1. Pure <style> edit on alpha.vue recompiles alpha.vue ONLY (0 reads/compiles of beta.vue)
      const nextStyleAlpha = origReadFileSync(alphaFile, 'utf-8').replace('#111111', '#224466')
      fs.writeFileSync(alphaFile, nextStyleAlpha, 'utf-8')
      alphaCompiles = 0
      betaCompiles = 0
      sentEvents.length = 0
      await triggerHmr(alphaFile, nextStyleAlpha)
      expect(sentEvents).toHaveLength(1)
      expect(sentEvents[0]).toMatchObject({ type: 'custom', event: DEV_CSS_HMR_EVENT })
      expect(alphaCompiles).toBeGreaterThan(0)
      expect(betaCompiles).toBe(0)

      // 2. <template> edit on alpha.vue triggers O(1) full-reload with 0 speculative recompiles
      const nextTplAlpha = origReadFileSync(alphaFile, 'utf-8').replace(
        '{{ label }}',
        'Next {{ label }}',
      )
      fs.writeFileSync(alphaFile, nextTplAlpha, 'utf-8')
      alphaCompiles = 0
      betaCompiles = 0
      sentEvents.length = 0
      await triggerHmr(alphaFile, nextTplAlpha)
      expect(sentEvents).toEqual([{ type: 'full-reload' }])
      expect(alphaCompiles).toBe(0)
      expect(betaCompiles).toBe(0)

      // Beta remains cached on subsequent visit without recompiling; alpha recompiles on demand
      const betaCached = await (await fetch(`${origin}/beta`)).text()
      expect(betaCached).toContain('Beta')
      expect(betaCompiles).toBe(0)
      const alphaReloaded = await (await fetch(`${origin}/alpha`)).text()
      expect(alphaReloaded).toContain('Next Alpha')
      expect(alphaCompiles).toBeGreaterThan(0)
    } finally {
      await server.close()
    }
  }, 30_000)
})
