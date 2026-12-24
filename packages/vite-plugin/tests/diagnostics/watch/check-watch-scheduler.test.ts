import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markdown } from '../../../../markdown/src/index.js'
import {
  watchCheckSite,
  type CheckWithOptionalTypecheckResult,
  type WatchCheckRunEvent,
} from '../../../src/cli/watch/index.js'
import {
  isWatchRelevantPath,
  type ProjectWatcherFactory,
  type WatchRelevanceOptions,
} from '../../../src/cli/watch/watcher.js'
import { normalizeFsPath } from '../../../src/path-utils.js'
import { createTempTracker } from '../../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const pluginEntryUrl = pathToFileURL(
  path.resolve(import.meta.dirname, '../../../dist/index.js'),
).href

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

function makeOkResult(): CheckWithOptionalTypecheckResult {
  return {
    res: {
      ok: true,
      mode: 'fast',
      filesChecked: 1,
      routesChecked: 1,
      errorCount: 0,
      warningCount: 0,
      durationMs: 1,
      diagnostics: [],
    },
    tcRes: null,
  }
}

function createFakeWatcher() {
  let emitFn: ((relPath: string) => void) | undefined
  let capturedIgnored: ReadonlySet<string> | undefined
  let capturedOptions: WatchRelevanceOptions | undefined
  let closed = false

  const factory: ProjectWatcherFactory = (_root, onRelevantChange, extraIgnoredDirs, options) => {
    emitFn = onRelevantChange
    capturedIgnored = extraIgnoredDirs
    capturedOptions = options
    return {
      close() {
        closed = true
      },
    }
  }

  return {
    factory,
    emit(relPath: string) {
      if (!closed && isWatchRelevantPath(relPath, capturedIgnored, capturedOptions)) {
        emitFn?.(relPath)
      }
    },
    get ignoredDirs() {
      return capturedIgnored
    },
    get options() {
      return capturedOptions
    },
    get closed() {
      return closed
    },
  }
}

describe('watchCheckSite deterministic scheduler (debounce, coalesce, queue, ignoredDirs)', () => {
  it('debounces rapid changes into one NDJSON rerun and ignores triggers after close/abort', async () => {
    vi.useFakeTimers()
    const fakeWatcher = createFakeWatcher()
    const lines: string[] = []
    const events: WatchCheckRunEvent[] = []
    const controller = new AbortController()
    let runCount = 0

    const handle = watchCheckSite({
      root: process.cwd(),
      configFile: false,
      format: 'json',
      debounceMs: 50,
      signal: controller.signal,
      createWatcher: fakeWatcher.factory,
      runCheck: async () => {
        runCount++
        return makeOkResult()
      },
      stdout: { write: (chunk) => lines.push(chunk) },
      stderr: { write: () => {} },
      onRun: (e) => events.push(e),
    })

    const initial = await handle.ready
    expect(initial.trigger).toBe('initial')
    expect(initial.ok).toBe(true)
    expect(runCount).toBe(1)

    // Emit rapid overlapping changes before debounce elapses
    fakeWatcher.emit('src/pages/b.vue')
    vi.advanceTimersByTime(20)
    fakeWatcher.emit('src/pages/a.vue')
    fakeWatcher.emit('src/pages/b.vue')
    fakeWatcher.emit('dist/index.html')
    vi.advanceTimersByTime(49)
    expect(runCount).toBe(1)

    await vi.advanceTimersByTimeAsync(1)
    expect(runCount).toBe(2)
    expect(events[1]!.trigger).toBe('change')
    expect(events[1]!.changedFiles).toEqual(['src/pages/a.vue', 'src/pages/b.vue'])

    const parsed = lines.map(
      (line) => JSON.parse(line) as { type: string; trigger: string; ok: boolean },
    )
    expect(parsed).toHaveLength(2)
    expect(parsed[0]).toMatchObject({ type: 'check', trigger: 'initial', ok: true })
    expect(parsed[1]).toMatchObject({ type: 'check', trigger: 'change', ok: true })

    controller.abort()
    await handle.close()
    expect(fakeWatcher.closed).toBe(true)

    handle.trigger('src/pages/after-close.vue')
    fakeWatcher.emit('src/pages/after-close-2.vue')
    await vi.advanceTimersByTimeAsync(200)
    expect(runCount).toBe(2)
  })

  it('serializes overlapping runs and coalesces mid-run edits into exactly one queued follow-up run', async () => {
    vi.useFakeTimers()
    const fakeWatcher = createFakeWatcher()
    const events: WatchCheckRunEvent[] = []
    let active = 0
    let maxConcurrent = 0
    const resolvers: Array<() => void> = []

    const handle = watchCheckSite({
      root: process.cwd(),
      configFile: false,
      debounceMs: 30,
      createWatcher: fakeWatcher.factory,
      runCheck: async () => {
        active++
        maxConcurrent = Math.max(maxConcurrent, active)
        await new Promise<void>((resolve) => {
          resolvers.push(resolve)
        })
        active--
        return makeOkResult()
      },
      stdout: { write: () => {} },
      stderr: { write: () => {} },
      onRun: (e) => events.push(e),
    })

    // Flush microtasks so resolveConfig finishes and initial run begins
    await vi.waitFor(() => expect(resolvers).toHaveLength(1))
    expect(maxConcurrent).toBe(1)

    // Multiple edits arriving DURING the active initial run must not start concurrently
    fakeWatcher.emit('src/pages/two.vue')
    fakeWatcher.emit('src/pages/one.vue')
    await vi.advanceTimersByTimeAsync(100)
    expect(resolvers).toHaveLength(1)
    expect(maxConcurrent).toBe(1)

    // Complete initial run -> queued follow-up run starts automatically with coalesced files
    resolvers.shift()!()
    await handle.ready
    await vi.waitFor(() => expect(resolvers).toHaveLength(1))
    expect(maxConcurrent).toBe(1)

    // Complete queued follow-up run
    resolvers.shift()!()
    await vi.waitFor(() => expect(events).toHaveLength(2))
    expect(events[0]!.trigger).toBe('initial')
    expect(events[1]!.trigger).toBe('change')
    expect(events[1]!.changedFiles).toEqual(['src/pages/one.vue', 'src/pages/two.vue'])

    await handle.close()
  })

  it('collects custom build.outDir from vite.config.mjs, extraIgnoredDirs, and markdown cache dirs', async () => {
    const root = createTempProject({
      'vite.config.mjs': `import { vueStatic } from ${JSON.stringify(pluginEntryUrl)}\nexport default { build: { outDir: 'site-output' }, plugins: [vueStatic()] }\n`,
      'src/pages/index.vue': `<template><main>OK</main></template>\n`,
    })
    const fakeWatcher = createFakeWatcher()
    const mdExt = markdown({ cache: 'custom-md-cache' })
    const relCacheDir = normalizeFsPath(path.relative(root, mdExt.getCacheDirs!(root)[0]!))

    const handle = watchCheckSite({
      root,
      extraIgnoredDirs: ['custom-out'],
      pluginOptions: {
        extensions: [mdExt],
      },
      createWatcher: fakeWatcher.factory,
      runCheck: async () => makeOkResult(),
      stdout: { write: () => {} },
      stderr: { write: () => {} },
    })

    try {
      await handle.ready
      const ignored = fakeWatcher.ignoredDirs
      expect(relCacheDir).toBe('custom-md-cache/.vue-static-markdown')
      expect(ignored?.has('site-output')).toBe(true)
      expect(ignored?.has('custom-out')).toBe(true)
      expect(ignored?.has(relCacheDir)).toBe(true)
      expect(isWatchRelevantPath('site-output/index.html', ignored)).toBe(false)
      expect(isWatchRelevantPath('custom-out/index.html', ignored)).toBe(false)
      expect(isWatchRelevantPath(`${relCacheDir}/entry.json`, ignored)).toBe(false)
      expect(isWatchRelevantPath('custom-md-cache/articles.json', ignored)).toBe(true)
      expect(isWatchRelevantPath('src/pages/index.vue', ignored)).toBe(true)
    } finally {
      await handle.close()
    }
  })

  it('triggers re-check on supported image extensions in full watch and ignores them in fast watch', async () => {
    vi.useFakeTimers()
    const imagePaths = [
      'public/hero.png',
      'public/photo.jpg',
      'public/photo.jpeg',
      'public/anim.gif',
      'public/card.webp',
      'public/banner.avif',
      'public/logo.svg',
      'public/icon.bmp',
      'public/favicon.ico',
    ]

    const fastWatcher = createFakeWatcher()
    let fastRuns = 0
    const fastHandle = watchCheckSite({
      root: process.cwd(),
      configFile: false,
      full: false,
      debounceMs: 20,
      createWatcher: fastWatcher.factory,
      runCheck: async () => {
        fastRuns++
        return makeOkResult()
      },
      stdout: { write: () => {} },
      stderr: { write: () => {} },
    })
    await fastHandle.ready
    expect(fastWatcher.options?.includeImages).toBeFalsy()
    for (const img of imagePaths) fastWatcher.emit(img)
    await vi.advanceTimersByTimeAsync(50)
    expect(fastRuns).toBe(1)
    await fastHandle.close()

    const fullWatcher = createFakeWatcher()
    const fullEvents: WatchCheckRunEvent[] = []
    let fullRuns = 0
    const fullHandle = watchCheckSite({
      root: process.cwd(),
      configFile: false,
      full: true,
      debounceMs: 20,
      createWatcher: fullWatcher.factory,
      runCheck: async () => {
        fullRuns++
        return makeOkResult()
      },
      stdout: { write: () => {} },
      stderr: { write: () => {} },
      onRun: (e) => fullEvents.push(e),
    })
    await fullHandle.ready
    expect(fullWatcher.options?.includeImages).toBe(true)
    for (const img of imagePaths) fullWatcher.emit(img)
    fullWatcher.emit('dist/hero.png')
    await vi.advanceTimersByTimeAsync(50)
    expect(fullRuns).toBe(2)
    expect(fullEvents[1]!.changedFiles).toEqual([...imagePaths].sort())
    await fullHandle.close()
  })
})
