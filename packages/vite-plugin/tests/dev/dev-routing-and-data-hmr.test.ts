import fs from 'node:fs'
import path from 'node:path'
import UnoCSS from 'unocss/vite'
import { presetWind3 } from 'unocss'
import { createServer, type ResolvedConfig } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DEV_CSS_HMR_EVENT,
  handleDevHotUpdate,
  injectDevCssHmrClient,
  tryServeDevCss,
} from '../../src/assets/helpers/dev-css.js'
import { createSiteCompileSession } from '../../src/assets/helpers/site-session.js'
import { tryServeStaticFile } from '../../src/assets/static-files.js'
import vueStatic from '../../src/index.js'
import { matchDevRoute, stripDevBase } from '../../src/pages.js'
import type { CachedPageCompilation, PageRoute } from '../../src/types.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()

afterEach(cleanup)

describe('vite dev transitive src/data/** HMR, Unicode/%20 URLs, HEAD, 404, and concurrency', () => {
  it('triggers invalidateDev + full-reload when editing transitive src/data/** .ts modules outside pagesDir', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Data HMR</title></head><body></body></html>`,
      'src/data/docs/content.ts': `export const DOC_TITLE = 'Initial Data Title'\nexport const FEED_VERSION = 'v1'\n`,
      'src/data/index.ts': `export { DOC_TITLE, FEED_VERSION } from './docs/content'\n`,
      'src/pages/index.vue': `<script setup lang="ts">
import { DOC_TITLE } from '@/data/index'
</script>
<template><main>{{ DOC_TITLE }}</main></template>
`,
      'src/pages/docs/[slug].paths.ts': `import { DOC_TITLE } from '@/data/index'
export default () => [{ params: { slug: 'intro' }, props: { heading: DOC_TITLE } }]
`,
      'src/pages/docs/[slug].vue': `<script setup lang="ts">
const { heading } = defineProps<{ heading: string }>()
</script>
<template><article>{{ heading }}</article></template>
`,
      'src/pages/feed.json.ts': `import { FEED_VERSION } from '@/data/index'
export default () => JSON.stringify({ version: FEED_VERSION })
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
      const origin = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`

      expect(await (await fetch(`${origin}/docs/intro`)).text()).toContain('Initial Data Title')
      expect(await (await fetch(`${origin}/feed.json`)).json()).toEqual({ version: 'v1' })

      const dataFile = path.join(root, 'src/data/docs/content.ts')
      fs.writeFileSync(
        dataFile,
        `export const DOC_TITLE = 'Hot Reloaded Data Title'\nexport const FEED_VERSION = 'v2'\n`,
        'utf-8',
      )
      sentEvents.length = 0
      const hook = plugin.handleHotUpdate
      const fn = typeof hook === 'function' ? hook : hook?.handler
      await fn!.call({} as never, {
        file: dataFile.replace(/\\/g, '/'),
        timestamp: Date.now(),
        modules: [],
        read: () => fs.readFileSync(dataFile, 'utf-8'),
        server,
      })

      expect(sentEvents).toEqual([{ type: 'full-reload' }])
      expect(await (await fetch(`${origin}/docs/intro`)).text()).toContain(
        'Hot Reloaded Data Title',
      )
      expect(await (await fetch(`${origin}/`)).text()).toContain('Hot Reloaded Data Title')
      expect(await (await fetch(`${origin}/feed.json`)).json()).toEqual({ version: 'v2' })
    } finally {
      await server.close()
    }
  }, 30_000)

  it('serves percent-encoded CJK & space routes/CSS/JS(?query)/endpoints, handles HEAD, renders 404.vue with status 404, and rejects null bytes', async () => {
    expect(stripDevBase('/foo%00bar', '/')).toBe('')
    expect(
      matchDevRoute('/%00', [
        {
          entryFile: 'i.vue',
          htmlFileName: 'index.html',
          pagePrefix: 'index',
          routePath: '/',
          layouts: [],
        },
      ]),
    ).toBeNull()
    expect(
      tryServeStaticFile('/a%00.txt', 'GET', new Map(), {
        statusCode: 200,
        setHeader: () => undefined,
        end: () => undefined,
      }),
    ).toBe(false)

    const hmrClientHtml = injectDevCssHmrClient('<html><body></body></html>', '/')
    expect(hmrClientHtml).toContain('decodeURIComponent')

    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Dev Routing</title></head><body></body></html>`,
      'public/favicon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
      'src/pages/index.vue': `<template><main>Home Page</main></template>`,
      'src/pages/404.vue': `<template><main>Custom Not Found 404</main></template>`,
      'src/pages/文档/快速上手.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(1)
function inc() { count.value++ }
</script>
<template><button class="cjk-btn" @click="inc">中文页 {{ count }}</button></template>
<style scoped>.cjk-btn { color: #123456; }</style>
`,
      'src/pages/hello world.vue': `<template><section class="space-page">Space Route</section></template>
<style scoped>.space-page { padding: 8px; }</style>
`,
      'src/pages/文档/数据.json.ts': `export default () => JSON.stringify({ ok: '中文接口' })\n`,
    })

    const plugin = vueStatic({
      format: false,
      files: { 'hello world.txt': 'Space static file' },
    })
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [UnoCSS({ presets: [presetWind3()] }), plugin],
      server: { port: 0, host: '127.0.0.1', hmr: false },
    })

    const sentEvents: Array<{ type?: string; event?: string; data?: { paths?: string[] } }> = []
    const origSend = server.ws.send.bind(server.ws)
    server.ws.send = ((payload: unknown) => {
      sentEvents.push(payload as { type?: string; event?: string; data?: { paths?: string[] } })
      return origSend(payload as never)
    }) as typeof server.ws.send

    try {
      await server.listen()
      const addr = server.httpServer?.address()
      const origin = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`

      // 1. CJK route HTML, CSS, virtual JS with ?query, and CJK/space static files
      const cjkUrl = `${origin}/${encodeURIComponent('文档')}/${encodeURIComponent('快速上手')}`
      const cjkRes = await fetch(cjkUrl)
      expect(cjkRes.status).toBe(200)
      const cjkHtml = await cjkRes.text()
      expect(cjkHtml).toContain('中文页 ')
      expect(cjkHtml).toContain('cjk-btn')

      const cjkCssRes = await fetch(
        `${origin}/__vue-static/assets/css/pages/${encodeURIComponent('文档')}/${encodeURIComponent('快速上手')}.css`,
      )
      expect(cjkCssRes.status).toBe(200)
      expect(await cjkCssRes.text()).toContain('#123456')

      const cjkJsRes = await fetch(
        `${origin}/__vue-static/assets/js/pages/${encodeURIComponent('文档')}/${encodeURIComponent('快速上手')}.js?v=123`,
      )
      expect(cjkJsRes.status).toBe(200)
      expect(await cjkJsRes.text()).toContain('inc')

      const spaceRes = await fetch(`${origin}/hello%20world`)
      expect(spaceRes.status).toBe(200)
      expect(await spaceRes.text()).toContain('Space Route')

      expect(
        await (
          await fetch(`${origin}/${encodeURIComponent('文档')}/${encodeURIComponent('数据')}.json`)
        ).json(),
      ).toEqual({ ok: '中文接口' })
      expect(await (await fetch(`${origin}/hello%20world.txt`)).text()).toBe('Space static file')

      // 2. HEAD requests on matched routes and static files
      const headCjk = await fetch(cjkUrl, { method: 'HEAD' })
      expect(headCjk.status).toBe(200)
      expect(headCjk.headers.get('content-type')).toContain('text/html')
      expect(await headCjk.text()).toBe('')

      const headHome = await fetch(`${origin}/`, { method: 'HEAD' })
      expect(headHome.status).toBe(200)
      expect(await headHome.text()).toBe('')

      // 3. Unmatched non-internal URL renders 404.vue with status 404 (GET & HEAD), while public/favicon.svg stays 200
      const favRes = await fetch(`${origin}/favicon.svg`)
      expect(favRes.status).toBe(200)

      const missGet = await fetch(`${origin}/no-such-route`)
      expect(missGet.status).toBe(404)
      const missHtml = await missGet.text()
      expect(missHtml).toContain('Custom Not Found 404')
      expect(missHtml).not.toContain('Home Page')

      const missHead = await fetch(`${origin}/no-such-route`, { method: 'HEAD' })
      expect(missHead.status).toBe(404)
      expect(await missHead.text()).toBe('')

      // 4. Null-byte URL rejected with 400
      const nullByteRes = await fetch(`${origin}/bad%00path`)
      expect(nullByteRes.status).toBe(400)

      // 5. Pure-CSS HMR with UnoCSS active refreshes uno.css alongside page CSS
      const cjkFile = path.join(root, 'src/pages/文档/快速上手.vue')
      fs.writeFileSync(
        cjkFile,
        fs.readFileSync(cjkFile, 'utf-8').replace('#123456', '#654321'),
        'utf-8',
      )
      sentEvents.length = 0
      const hook = plugin.handleHotUpdate
      const fn = typeof hook === 'function' ? hook : hook?.handler
      await fn!.call({} as never, {
        file: cjkFile,
        timestamp: Date.now(),
        modules: [],
        read: () => fs.readFileSync(cjkFile, 'utf-8'),
        server,
      })
      expect(sentEvents).toHaveLength(1)
      expect(sentEvents[0]?.event).toBe(DEV_CSS_HMR_EVENT)
      expect(sentEvents[0]?.data?.paths).toContain(
        '/__vue-static/assets/css/pages/文档/快速上手.css',
      )
      expect(sentEvents[0]?.data?.paths).toContain('/__vue-static/assets/css/uno.css')
    } finally {
      await server.close()
    }
  }, 30_000)

  it('memoizes concurrent in-flight routesPromise/staticFilesPromise and stages HMR recompilation without mid-flight 404s', async () => {
    const session = createSiteCompileSession({
      virtualPrefix: '\0vue-static:',
      devPrefix: '/__vue-static/',
      vendorPrefix: 'assets/js/vendor/',
    })
    const root = '/workspace/app'
    session.configure(root)

    const route: PageRoute = {
      entryFile: `${root}/src/pages/index.vue`,
      htmlFileName: 'index.html',
      pagePrefix: 'index',
      routePath: '/',
      layouts: [],
    }
    let routeRuns = 0
    let staticRuns = 0
    const [r1, r2, r3] = await Promise.all([
      session.getRoutes(async () => {
        routeRuns++
        await new Promise((r) => setTimeout(r, 15))
        return [route]
      }),
      session.getRoutes(async () => {
        routeRuns++
        return []
      }),
      session.getRoutes(async () => {
        routeRuns++
        return []
      }),
    ])
    expect(routeRuns).toBe(1)
    expect(r1).toBe(r2)
    expect(r2).toBe(r3)

    const [s1, s2] = await Promise.all([
      session.getStaticFiles(async () => {
        staticRuns++
        await new Promise((r) => setTimeout(r, 15))
        return new Map([['a.txt', { fileName: 'a.txt', content: 'ok' }]])
      }),
      session.getStaticFiles(async () => {
        staticRuns++
        return new Map()
      }),
    ])
    expect(staticRuns).toBe(1)
    expect(s1).toBe(s2)

    // Seed an active compiled page and verify session.cachedPages stays populated mid-compileRoute
    const mockConfig = {
      command: 'serve',
      root,
      base: '/',
      plugins: [],
      css: { postcss: {} },
      dev: { sourcemap: { css: false } },
      logger: { warn: () => undefined },
    } as unknown as ResolvedConfig

    const initialPage: CachedPageCompilation = {
      route,
      result: {
        html: '<main>Hi</main>',
        styles: [{ fileName: 'assets/css/pages/index.css', code: '.a { color: red; }' }],
        scripts: [{ fileName: 'assets/js/pages/index.js', code: 'console.log(1)' }],
        npmImports: [],
        usedFiles: [route.entryFile],
      },
    }
    session.recordCompiledPage({ compiled: initialPage, resolvedConfig: mockConfig })

    let midFlightJs: unknown = null
    let midFlightCssSize = 0
    await handleDevHotUpdate({
      ctx: {
        file: route.entryFile,
        timestamp: Date.now(),
        modules: [],
        read: () => '',
        server: {
          environments: {},
          ws: { send: () => undefined },
          moduleGraph: { idToModuleMap: new Map(), invalidateModule: () => undefined },
        } as never,
      },
      resolvedConfig: mockConfig,
      pagesRoot: `${root}/src/pages`,
      devPrefix: '/__vue-static/',
      session,
      compileRoute: async (r, staging) => {
        await new Promise((resolve) => setTimeout(resolve, 10))
        midFlightCssSize = session.cachedPages.size
        midFlightJs = session.loadVirtualScript('assets/js/pages/index.js', 'serve')
        const next: CachedPageCompilation = {
          route: r,
          result: {
            ...initialPage.result,
            styles: [{ fileName: 'assets/css/pages/index.css', code: '.a { color: blue; }' }],
          },
        }
        return session.recordCompiledPage({
          compiled: next,
          resolvedConfig: mockConfig,
          targetPages: staging?.pages,
        })
      },
    })

    expect(midFlightCssSize).toBe(1)
    expect(midFlightJs).toBe('console.log(1)')
    expect(session.cachedPages.get('index.html')?.result.styles[0]?.code).toContain('blue')
    expect(
      await tryServeDevCss({
        url: '/__vue-static/assets/css/pages/index.css%00',
        devPrefix: '/__vue-static/',
        devUnoPath: '/__vue-static/assets/css/uno.css',
        devTransitionsPath: '/__vue-static/assets/css/transitions.css',
        cachedPages: session.cachedPages,
        resolvedConfig: mockConfig,
      }),
    ).toBeNull()
  })
})
