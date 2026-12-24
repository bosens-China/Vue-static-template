import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'
import { markdown } from '../../../../markdown/src/index.js'
import { watchCheckSite, type WatchCheckRunEvent } from '../../../src/cli/watch/index.js'
import { isWatchRelevantPath } from '../../../src/cli/watch/watcher.js'
import { createTempTracker } from '../../helpers.js'

const execFileAsync = promisify(execFile)
const { createTempProject, cleanup } = createTempTracker()
const cliBin = path.resolve(import.meta.dirname, '../../../dist/cli.js')
const pluginEntryUrl = pathToFileURL(
  path.resolve(import.meta.dirname, '../../../dist/index.js'),
).href

afterEach(cleanup)

async function waitForEvent(
  events: WatchCheckRunEvent[],
  predicate: (e: WatchCheckRunEvent) => boolean,
  timeoutMs = 8000,
): Promise<WatchCheckRunEvent> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const found = events.find(predicate)
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error(
    `Timed out waiting for watch event. Seen: ${JSON.stringify(events.map((e) => ({ trigger: e.trigger, ok: e.ok, files: e.changedFiles })))}`,
  )
}

describe('isWatchRelevantPath', () => {
  it('watches source/config/content files and ignores generated directories', () => {
    expect(isWatchRelevantPath('src/pages/index.vue')).toBe(true)
    expect(isWatchRelevantPath('src/utils/helper.ts')).toBe(true)
    expect(isWatchRelevantPath('src/data/posts.json')).toBe(true)
    expect(isWatchRelevantPath('src/styles/main.css')).toBe(true)
    expect(isWatchRelevantPath('src/pages/guide.md')).toBe(true)
    expect(isWatchRelevantPath('vite.config.ts')).toBe(true)

    expect(isWatchRelevantPath('node_modules/pkg/index.js')).toBe(false)
    expect(isWatchRelevantPath('dist/index.html')).toBe(false)
    expect(isWatchRelevantPath('.git/HEAD')).toBe(false)
    expect(isWatchRelevantPath('.vite/deps/chunk.js')).toBe(false)
    expect(isWatchRelevantPath('.vite-temp/vite.config.ts.timestamp-123-ab.mjs')).toBe(false)
    expect(isWatchRelevantPath('vite.config.mjs.timestamp-1798037059123-a1b2c3.mjs')).toBe(false)
    expect(isWatchRelevantPath('.vue-static/routes.d.ts')).toBe(false)
    expect(isWatchRelevantPath('.cache/md/entry.json')).toBe(false)
    expect(isWatchRelevantPath('coverage/index.html')).toBe(false)
    expect(isWatchRelevantPath('custom-out/index.html', new Set(['custom-out']))).toBe(false)
    expect(isWatchRelevantPath('tmp/md-cache/hash.json', new Set(['tmp/md-cache']))).toBe(false)
    expect(isWatchRelevantPath('public/hero.png')).toBe(false)
  })
})

describe('watchCheckSite', () => {
  it('runs initial check, re-checks on .vue edits (error -> ok), ignores dist/.vue-static, and closes cleanly', async () => {
    const root = createTempProject({
      'src/pages/index.vue': `<template><main><h1>Clean</h1></main></template>\n`,
    })
    const events: WatchCheckRunEvent[] = []
    let stdout = ''
    let stderr = ''

    const handle = watchCheckSite({
      root,
      configFile: false,
      debounceMs: 60,
      stdout: { write: (s) => (stdout += s) },
      stderr: { write: (s) => (stderr += s) },
      onRun: (e) => events.push(e),
    })

    try {
      const initial = await handle.ready
      expect(initial.trigger).toBe('initial')
      expect(initial.ok).toBe(true)
      expect(stdout).toContain('[vue-static watch] Watching')
      expect(stdout).toContain('[vue-static check:fast]')

      // Writes in ignored directories should not trigger re-checks
      fs.mkdirSync(path.join(root, 'dist'), { recursive: true })
      fs.writeFileSync(path.join(root, 'dist/index.html'), '<html></html>')
      fs.mkdirSync(path.join(root, '.vue-static'), { recursive: true })
      fs.writeFileSync(path.join(root, '.vue-static/routes.d.ts'), 'export {}\n')
      await new Promise((resolve) => setTimeout(resolve, 220))
      expect(events).toHaveLength(1)

      // Introduce an SFC error
      const pageFile = path.join(root, 'src/pages/index.vue')
      fs.writeFileSync(
        pageFile,
        `<script setup lang="ts">\nonMounted(() => {})\n</script>\n<template><main>Broken</main></template>\n`,
      )
      const failEvent = await waitForEvent(events, (e) => e.trigger === 'change' && e.ok === false)
      expect(failEvent.check?.diagnostics.some((d) => d.code === 'NO_LIFECYCLE_HOOK')).toBe(true)
      expect(stderr).toContain('NO_LIFECYCLE_HOOK')

      // Fix the error
      fs.writeFileSync(pageFile, `<template><main><h1>Fixed</h1></main></template>\n`)
      const okEvent = await waitForEvent(
        events,
        (e) =>
          e.trigger === 'change' && e.ok === true && events.indexOf(e) > events.indexOf(failEvent),
      )
      expect(okEvent.check?.errorCount).toBe(0)
    } finally {
      await handle.close()
    }

    const countAfterClose = events.length
    handle.trigger('src/pages/index.vue')
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(events).toHaveLength(countAfterClose)
  })

  it('emits NDJSON lines in json mode and coalesces overlapping triggers', async () => {
    const root = createTempProject({
      'src/pages/index.vue': `<template><main>OK</main></template>\n`,
    })
    const lines: string[] = []
    const events: WatchCheckRunEvent[] = []
    const controller = new AbortController()

    const handle = watchCheckSite({
      root,
      configFile: false,
      format: 'json',
      debounceMs: 40,
      signal: controller.signal,
      stdout: { write: (s) => lines.push(s) },
      stderr: { write: () => {} },
      onRun: (e) => events.push(e),
    })

    try {
      await handle.ready
      // Rapid overlapping triggers coalesce into one follow-up change run
      handle.trigger('src/pages/a.vue')
      handle.trigger('src/pages/b.vue')
      const changeEvent = await waitForEvent(events, (e) => e.trigger === 'change')
      expect(changeEvent.changedFiles).toEqual(['src/pages/a.vue', 'src/pages/b.vue'])

      const parsed = lines.map(
        (l) => JSON.parse(l) as { type: string; trigger: string; ok: boolean },
      )
      expect(parsed.length).toBeGreaterThanOrEqual(2)
      expect(parsed[0]).toMatchObject({ type: 'check', trigger: 'initial', ok: true })
      expect(parsed[1]).toMatchObject({ type: 'check', trigger: 'change', ok: true })
    } finally {
      controller.abort()
      await handle.close()
    }
  })

  it('ignores custom markdown({ cache }) dir and custom build.outDir / extraIgnoredDirs without spurious reruns', async () => {
    const root = createTempProject({
      'src/pages/post.md': `---\ntitle: Hello\n---\n\n# Hello Watch\n`,
    })
    const events: WatchCheckRunEvent[] = []
    const handle = watchCheckSite({
      root,
      configFile: false,
      full: true,
      debounceMs: 50,
      extraIgnoredDirs: ['custom-out'],
      pluginOptions: {
        extensions: [markdown({ cache: 'custom-md-cache' })],
      },
      stdout: { write: () => {} },
      stderr: { write: () => {} },
      onRun: (e) => events.push(e),
    })

    try {
      const initial = await handle.ready
      expect(initial.ok).toBe(true)
      // Verify markdown disk cache was actually written inside root/custom-md-cache
      const cacheDir = path.join(root, 'custom-md-cache')
      expect(fs.existsSync(cacheDir)).toBe(true)
      expect(fs.readdirSync(cacheDir).some((f) => f.endsWith('.json'))).toBe(true)

      // Writes into custom outDir and custom cache dir must not trigger follow-up runs
      fs.mkdirSync(path.join(root, 'custom-out'), { recursive: true })
      fs.writeFileSync(path.join(root, 'custom-out/index.html'), '<html></html>')
      fs.writeFileSync(path.join(cacheDir, 'extra.json'), '{}')
      await new Promise((resolve) => setTimeout(resolve, 220))
      expect(events).toHaveLength(1)
    } finally {
      await handle.close()
    }
  })

  it('automatically ignores custom build.outDir resolved from vite.config.mjs', async () => {
    const root = createTempProject({
      'vite.config.mjs': `import { vueStatic } from ${JSON.stringify(pluginEntryUrl)}\nexport default { build: { outDir: 'site-output' }, plugins: [vueStatic()] }\n`,
      'src/pages/index.vue': `<template><main>OK</main></template>\n`,
    })
    const events: WatchCheckRunEvent[] = []
    const handle = watchCheckSite({
      root,
      debounceMs: 50,
      stdout: { write: () => {} },
      stderr: { write: () => {} },
      onRun: (e) => events.push(e),
    })

    try {
      const initial = await handle.ready
      expect(initial.ok).toBe(true)
      fs.mkdirSync(path.join(root, 'site-output'), { recursive: true })
      fs.writeFileSync(path.join(root, 'site-output/index.html'), '<html></html>')
      await new Promise((resolve) => setTimeout(resolve, 220))
      expect(events).toHaveLength(1)
    } finally {
      await handle.close()
    }
  })
})

describe('vue-static CLI --watch flags', () => {
  it('documents --watch / -w in --help', async () => {
    expect(fs.existsSync(cliBin)).toBe(true)
    const { stdout } = await execFileAsync(process.execPath, [cliBin, '--help'])
    expect(stdout).toContain('-w, --watch')
  })

  it('rejects --watch on unsupported commands cleanly', async () => {
    let failed = false
    let stderr = ''
    try {
      await execFileAsync(process.execPath, [cliBin, 'inspect', '--watch'])
    } catch (err) {
      failed = true
      stderr = (err as { stderr?: string }).stderr ?? ''
    }
    expect(failed).toBe(true)
    expect(stderr).toContain('--watch is only supported with the "check" command.')
  })
})
