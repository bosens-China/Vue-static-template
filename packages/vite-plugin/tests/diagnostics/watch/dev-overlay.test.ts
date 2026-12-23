import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createLogger, createServer, type ViteDevServer } from 'vite'
import {
  buildErrorOverlayPayload,
  hasDevOverlayError,
  reportDevCheckDiagnostics,
  type ViteErrorOverlayPayload,
} from '../../../src/dev/diagnostics/index.js'
import { vueStatic } from '../../../src/index.js'
import { normalizeFsPath } from '../../../src/path-utils.js'
import type { CompileDiagnostic } from '@vue-static-template/core'
import { markdown } from '../../../../markdown/src/index.js'
import { createTempTracker, listFilesRecursive } from '../../helpers.js'

const { createTempProject, createTempDir, cleanup } = createTempTracker()

afterEach(cleanup)

interface WsEvent {
  type: string
  err?: ViteErrorOverlayPayload
}

function captureWs(server: ViteDevServer): WsEvent[] {
  const events: WsEvent[] = []
  const origSend = server.ws.send.bind(server.ws)
  server.ws.send = ((payload: unknown) => {
    if (payload && typeof payload === 'object' && 'type' in payload) {
      events.push(payload as WsEvent)
    }
    return origSend(payload as never)
  }) as typeof server.ws.send
  return events
}

async function callHotUpdate(
  plugin: ReturnType<typeof vueStatic>,
  server: ViteDevServer,
  file: string,
): Promise<void> {
  const hook = plugin.handleHotUpdate
  const fn = typeof hook === 'function' ? hook : hook?.handler
  await fn!.call({} as never, {
    file,
    timestamp: Date.now(),
    modules: [],
    read: () => fs.readFileSync(file, 'utf-8'),
    server,
  })
}

describe('vite dev structured error overlay', () => {
  it('builds a structured Vite error overlay payload with code, loc, frame, hint, and docsUrl', () => {
    const root = path.resolve('project')
    const file = path.join(root, 'src/pages/index.vue')
    const normFile = normalizeFsPath(file)
    const payload = buildErrorOverlayPayload(
      [
        {
          code: 'NO_LIFECYCLE_HOOK',
          file,
          line: 2,
          column: 1,
          message: 'Lifecycle hook onMounted() is not supported.',
          frame: '1 | <script setup lang="ts">\n2 | onMounted(() => {})\n  | ^',
          hint: 'Remove lifecycle hooks.',
          docsUrl: 'https://example.com/docs/errors#NO_LIFECYCLE_HOOK',
        },
        {
          code: 'UNSUPPORTED_VUE_IMPORT',
          file,
          line: 3,
          column: 1,
          message: 'Do not import ref from vue.',
        },
      ],
      root,
    )
    expect(payload.plugin).toBe('vite-plugin-vue-static')
    expect(payload.message).toContain('[NO_LIFECYCLE_HOOK]')
    expect(payload.message).toContain('src/pages/index.vue:2:1')
    expect(payload.message).toContain('Hint: Remove lifecycle hooks.')
    expect(payload.message).toContain('Docs: https://example.com/docs/errors#NO_LIFECYCLE_HOOK')
    expect(payload.message).toContain('(+1 more error(s) in this file)')
    expect(payload.frame).toContain('onMounted(() => {})')
    expect(payload.loc).toEqual({
      file: normFile,
      line: 2,
      column: 1,
    })
    expect(payload.id).toBe(normFile)
    expect(payload.stack).toContain('[NO_LIFECYCLE_HOOK]')
    expect(payload.stack).toContain('[UNSUPPORTED_VUE_IMPORT]')
  })

  it('sends WS error overlay on checkSfc() error during HMR, keeps overlay across edits, and recovers when fixed', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head></head><body><!--app-html--></body></html>`,
      'src/pages/index.vue': `<template><main><h1>Hello OK</h1></main></template>`,
    })
    const diagnostics: CompileDiagnostic[] = []
    const logger = createLogger('silent')
    const loggedErrors: string[] = []
    logger.error = (msg) => loggedErrors.push(msg)

    const plugin = vueStatic({
      format: false,
      onDiagnostic: (d) => diagnostics.push(d),
    })
    const server = await createServer({
      root,
      configFile: false,
      customLogger: logger,
      plugins: [plugin],
      server: { port: 0, host: '127.0.0.1', hmr: false },
    })

    try {
      await server.listen()
      const addr = server.httpServer?.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const origin = `http://127.0.0.1:${port}`
      const wsEvents = captureWs(server)

      // Initial valid load
      const okRes = await fetch(`${origin}/`)
      expect(okRes.status).toBe(200)
      expect(await okRes.text()).toContain('Hello OK')

      // Edit 1: introduce lifecycle hook error
      const pageFile = path.join(root, 'src/pages/index.vue')
      fs.writeFileSync(
        pageFile,
        `<script setup lang="ts">\nonMounted(() => {})\n</script>\n<template><main>Broken</main></template>\n`,
      )
      await callHotUpdate(plugin, server, pageFile)

      expect(hasDevOverlayError(server, pageFile)).toBe(true)
      expect(wsEvents.filter((e) => e.type === 'full-reload')).toHaveLength(0)
      const firstErr = wsEvents.find((e) => e.type === 'error')?.err
      expect(firstErr).toBeDefined()
      expect(firstErr!.message).toContain('[NO_LIFECYCLE_HOOK]')
      expect(firstErr!.frame).toContain('onMounted')
      expect(firstErr!.loc?.line).toBeGreaterThan(0)
      expect(firstErr!.message).toContain('Hint:')
      expect(loggedErrors.some((m) => m.includes('NO_LIFECYCLE_HOOK'))).toBe(true)
      expect(
        diagnostics.some((d) => d.code === 'NO_LIFECYCLE_HOOK' && d.severity === 'error'),
      ).toBe(true)

      // Edit 2: change to a different SFC error while cachedPages is empty -> still emits overlay, no full-reload
      wsEvents.length = 0
      fs.writeFileSync(
        pageFile,
        `<script setup lang="ts">\nimport { ref } from 'vue'\nconst n = ref(0)\n</script>\n<template><main>{{ n }}</main></template>\n`,
      )
      await callHotUpdate(plugin, server, pageFile)

      expect(hasDevOverlayError(server, pageFile)).toBe(true)
      expect(wsEvents.filter((e) => e.type === 'full-reload')).toHaveLength(0)
      const secondErr = wsEvents.find((e) => e.type === 'error')?.err
      expect(secondErr?.message).toContain('[UNSUPPORTED_VUE_IMPORT]')

      // Edit 3: fix the error -> clears overlay and triggers full-reload
      wsEvents.length = 0
      fs.writeFileSync(pageFile, `<template><main><h1>Recovered</h1></main></template>\n`)
      await callHotUpdate(plugin, server, pageFile)

      expect(hasDevOverlayError(server, pageFile)).toBe(false)
      expect(wsEvents.some((e) => e.type === 'full-reload')).toBe(true)
      expect(wsEvents.filter((e) => e.type === 'error')).toHaveLength(0)

      const recoveredRes = await fetch(`${origin}/`)
      expect(recoveredRes.status).toBe(200)
      expect(await recoveredRes.text()).toContain('Recovered')
    } finally {
      await server.close()
    }
  })

  it('attaches structured ErrorOverlay fields to HTTP 500 responses without duplicate error logs', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head></head><body><!--app-html--></body></html>`,
      'src/pages/index.vue': `<script setup lang="ts">\nonMounted(() => {})\n</script>\n<template><p>Bad</p></template>`,
    })
    const logger = createLogger('silent')
    const loggedErrors: string[] = []
    logger.error = (msg) => loggedErrors.push(msg)
    const plugin = vueStatic({ format: false })
    const server = await createServer({
      root,
      configFile: false,
      customLogger: logger,
      plugins: [plugin],
      server: { port: 0, host: '127.0.0.1', hmr: false },
    })
    try {
      await server.listen()
      const addr = server.httpServer?.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const wsEvents = captureWs(server)

      const res = await fetch(`http://127.0.0.1:${port}/`)
      expect(res.status).toBe(500)
      const body = await res.text()
      expect(body).toContain('"plugin":"vite-plugin-vue-static"')
      expect(body).toContain('[NO_LIFECYCLE_HOOK]')
      expect(body).toContain('"frame":')
      expect(body).toContain('"loc":')
      expect(loggedErrors).toHaveLength(1)
      const errEvent = wsEvents.find((e) => e.type === 'error')?.err
      expect(errEvent).toBeDefined()
      expect(errEvent!.message).toContain('[NO_LIFECYCLE_HOOK]')
      expect(errEvent!.frame).toContain('onMounted')
    } finally {
      await server.close()
    }
  })

  it('surfaces INVALID_FRONTMATTER from getRoutes() with structured ErrorOverlay fields, onDiagnostic, and overlay tracking', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head></head><body><!--app-html--></body></html>`,
      'src/pages/index.vue': `<template><main>Home</main></template>`,
      'src/pages/bad.md': `---\ntitle: 123\n---\n\nHello\n`,
    })
    const mdFile = path.join(root, 'src/pages/bad.md')
    const diagnostics: CompileDiagnostic[] = []
    const logger = createLogger('silent')
    const loggedErrors: string[] = []
    logger.error = (msg) => loggedErrors.push(msg)
    const plugin = vueStatic({
      format: false,
      extensions: [
        markdown({
          validateFrontmatter(data) {
            if (typeof data.title !== 'string') throw new Error('title must be a string')
            return data
          },
        }),
      ],
      onDiagnostic: (d) => diagnostics.push(d),
    })
    const server = await createServer({
      root,
      configFile: false,
      customLogger: logger,
      plugins: [plugin],
      server: { port: 0, host: '127.0.0.1', hmr: false },
    })
    try {
      await server.listen()
      const addr = server.httpServer?.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0

      const res = await fetch(`http://127.0.0.1:${port}/`)
      expect(res.status).toBe(500)
      const body = await res.text()
      expect(body).toContain('"plugin":"vite-plugin-vue-static"')
      expect(body).toContain('[INVALID_FRONTMATTER]')
      expect(body).toContain('"id":')
      expect(diagnostics.filter((d) => d.code === 'INVALID_FRONTMATTER')).toHaveLength(1)
      expect(hasDevOverlayError(server, mdFile)).toBe(true)
      expect(loggedErrors).toHaveLength(1)

      // Fixing frontmatter clears overlay tracking and restores HTTP 200
      fs.writeFileSync(mdFile, `---\ntitle: Valid Title\n---\n\nHello\n`)
      await callHotUpdate(plugin, server, mdFile)
      expect(hasDevOverlayError(server, mdFile)).toBe(false)
      const okRes = await fetch(`http://127.0.0.1:${port}/bad`)
      expect(okRes.status).toBe(200)
      expect(await okRes.text()).toContain('Hello')
    } finally {
      await server.close()
    }
  })

  it('logs warnings without triggering error overlay unless escalated via diagnostics.rules', () => {
    const sent: Array<{ type: string; err?: ViteErrorOverlayPayload }> = []
    const warnings: string[] = []
    const errors: string[] = []
    const seen: CompileDiagnostic[] = []
    const fakeServer = {
      ws: {
        send: (payload: unknown) =>
          sent.push(payload as { type: string; err?: ViteErrorOverlayPayload }),
      },
    } as unknown as ViteDevServer
    const fakeConfig = {
      root: '/proj',
      logger: {
        warn: (msg: string) => warnings.push(msg),
        error: (msg: string) => errors.push(msg),
      },
    } as unknown as Parameters<typeof reportDevCheckDiagnostics>[0]['resolvedConfig']
    const warnChecked = {
      ok: true,
      errors: [],
      warnings: [
        {
          code: 'MISSING_REQUIRED_PROP',
          file: '/proj/src/pages/index.vue',
          line: 1,
          column: 1,
          severity: 'warn' as const,
          message: 'Missing required prop "title".',
        },
      ],
    }

    const asWarn = reportDevCheckDiagnostics({
      server: fakeServer,
      resolvedConfig: fakeConfig,
      pluginOptions: { onDiagnostic: (d) => seen.push(d) },
      file: '/proj/src/pages/index.vue',
      source: '<template><p>hi</p></template>',
      checked: warnChecked,
    })
    expect(asWarn.hasErrors).toBe(false)
    expect(asWarn.warnings).toHaveLength(1)
    expect(sent).toHaveLength(0)
    expect(warnings).toHaveLength(1)
    expect(errors).toHaveLength(0)
    expect(seen).toHaveLength(1)
    expect(seen[0]!.severity).toBe('warn')

    // Disabled rule produces neither warning nor overlay
    const asOff = reportDevCheckDiagnostics({
      server: fakeServer,
      resolvedConfig: fakeConfig,
      pluginOptions: { diagnostics: { rules: { MISSING_REQUIRED_PROP: 'off' } } },
      file: '/proj/src/pages/index.vue',
      source: '<template><p>hi</p></template>',
      checked: warnChecked,
    })
    expect(asOff.hasErrors).toBe(false)
    expect(asOff.warnings).toHaveLength(0)
    expect(sent).toHaveLength(0)

    // Escalated to 'error' -> triggers structured WS error overlay
    const asErr = reportDevCheckDiagnostics({
      server: fakeServer,
      resolvedConfig: fakeConfig,
      pluginOptions: { diagnostics: { rules: { MISSING_REQUIRED_PROP: 'error' } } },
      file: '/proj/src/pages/index.vue',
      source: '<template><p>hi</p></template>',
      checked: warnChecked,
    })
    expect(asErr.hasErrors).toBe(true)
    expect(sent).toHaveLength(1)
    expect(sent[0]!.type).toBe('error')
    expect(sent[0]!.err?.message).toContain('[MISSING_REQUIRED_PROP]')
    expect(errors).toHaveLength(1)
  })

  it('injects zero overlay code into production builds', async () => {
    const root = createTempProject({
      'src/pages/index.vue': `<template><main>Pure Static</main></template>`,
    })
    const outDir = createTempDir('vue-static-overlay-prod-')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic()],
    })
    const files = listFilesRecursive(outDir)
    expect(files.filter((f) => f.endsWith('.js'))).toEqual([])
    const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf-8')
    expect(html).not.toContain('vite-error-overlay')
    expect(html).not.toContain('__vue-static')
  })
})
