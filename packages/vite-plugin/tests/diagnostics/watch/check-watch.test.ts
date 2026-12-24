import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'
import { markdown } from '../../../../markdown/src/index.js'
import { watchCheckSite, type WatchCheckRunEvent } from '../../../src/cli/watch/index.js'
import { isWatchRelevantPath } from '../../../src/cli/watch/watcher.js'
import { normalizeFsPath } from '../../../src/path-utils.js'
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
  timeoutMs = 10_000,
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
    expect(isWatchRelevantPath('public/hero.png', undefined, { includeImages: true })).toBe(true)
    expect(isWatchRelevantPath('dist/hero.png', undefined, { includeImages: true })).toBe(false)
  })
})

describe('watchCheckSite real filesystem integration', () => {
  it('re-checks real .vue edits (error -> ok), never reports dist/.vue-static, and closes cleanly', async () => {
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

      // Write to ignored directories before making a real watched edit (causal fence)
      fs.mkdirSync(path.join(root, 'dist'), { recursive: true })
      fs.writeFileSync(path.join(root, 'dist/index.html'), '<html></html>')
      fs.mkdirSync(path.join(root, '.vue-static'), { recursive: true })
      fs.writeFileSync(path.join(root, '.vue-static/routes.d.ts'), 'export {}\n')

      // Introduce an SFC error
      const pageFile = path.join(root, 'src/pages/index.vue')
      fs.writeFileSync(
        pageFile,
        `<script setup lang="ts">\nonMounted(() => {})\n</script>\n<template><main>Broken</main></template>\n`,
      )
      const failEvent = await waitForEvent(
        events,
        (e) =>
          e.trigger === 'change' &&
          e.ok === false &&
          Boolean(e.check?.diagnostics.some((d) => d.code === 'NO_LIFECYCLE_HOOK')),
      )
      expect(stderr).toContain('NO_LIFECYCLE_HOOK')

      // Fix the error
      fs.writeFileSync(pageFile, `<template><main><h1>Fixed</h1></main></template>\n`)
      const okEvent = await waitForEvent(
        events,
        (e) =>
          e.trigger === 'change' &&
          e.ok === true &&
          e.check?.errorCount === 0 &&
          events.indexOf(e) > events.indexOf(failEvent),
      )
      expect(okEvent.check?.errorCount).toBe(0)

      // None of the recorded watcher events may include ignored directories
      for (const ev of events) {
        for (const f of ev.changedFiles) {
          expect(f.startsWith('dist/')).toBe(false)
          expect(f.startsWith('.vue-static/')).toBe(false)
        }
      }
    } finally {
      await handle.close()
    }

    const countAfterClose = events.length
    handle.trigger('src/pages/index.vue')
    fs.writeFileSync(
      path.join(root, 'src/pages/index.vue'),
      `<template><main><h1>AfterClose</h1></main></template>\n`,
    )
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(events).toHaveLength(countAfterClose)
  }, 15_000)

  it('ignores custom markdown({ cache }) dir, extraIgnoredDirs, and vite.config.mjs build.outDir during real filesystem writes', async () => {
    const root = createTempProject({
      'vite.config.mjs': `import { vueStatic } from ${JSON.stringify(pluginEntryUrl)}\nexport default { build: { outDir: 'site-output' }, plugins: [vueStatic()] }\n`,
      'src/pages/post.md': `---\ntitle: Hello\n---\n\n# Hello Watch\n`,
    })
    const events: WatchCheckRunEvent[] = []
    const mdExt = markdown({ cache: 'custom-md-cache' })
    const handle = watchCheckSite({
      root,
      full: true,
      debounceMs: 50,
      extraIgnoredDirs: ['custom-out'],
      pluginOptions: {
        extensions: [mdExt],
      },
      stdout: { write: () => {} },
      stderr: { write: () => {} },
      onRun: (e) => events.push(e),
    })

    try {
      const initial = await handle.ready
      expect(initial.ok).toBe(true)

      const cacheDir = mdExt.getCacheDirs!(root)[0]!
      const relCacheDir = normalizeFsPath(path.relative(root, cacheDir))
      const relCachePrefix = `${relCacheDir}/`
      expect(relCacheDir).toBe('custom-md-cache/.vue-static-markdown')
      expect(isWatchRelevantPath('custom-md-cache/articles.json', new Set([relCacheDir]))).toBe(
        true,
      )
      expect(fs.existsSync(cacheDir)).toBe(true)
      expect(fs.readdirSync(cacheDir).some((f) => f.endsWith('.json'))).toBe(true)

      // Write into all three ignored directories, then trigger a real watched edit as a causal fence
      fs.mkdirSync(path.join(root, 'site-output'), { recursive: true })
      fs.writeFileSync(path.join(root, 'site-output/index.html'), '<html></html>')
      fs.mkdirSync(path.join(root, 'custom-out'), { recursive: true })
      fs.writeFileSync(path.join(root, 'custom-out/index.html'), '<html></html>')
      fs.writeFileSync(path.join(cacheDir, 'extra.json'), '{}')

      fs.writeFileSync(
        path.join(root, 'src/pages/sentinel.vue'),
        `<script setup lang="ts">\nonMounted(() => {})\n</script>\n<template><p>Sentinel</p></template>\n`,
      )
      const sentinelEvent = await waitForEvent(
        events,
        (e) =>
          e.trigger === 'change' &&
          e.ok === false &&
          Boolean(e.check?.diagnostics.some((d) => d.code === 'NO_LIFECYCLE_HOOK')),
      )
      expect(sentinelEvent.changedFiles).toContain('src/pages/sentinel.vue')

      for (const ev of events) {
        for (const f of ev.changedFiles) {
          expect(f.startsWith('site-output/')).toBe(false)
          expect(f.startsWith('custom-out/')).toBe(false)
          expect(f.startsWith(relCachePrefix)).toBe(false)
        }
      }
    } finally {
      await handle.close()
    }
  }, 15_000)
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
