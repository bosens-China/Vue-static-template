import path from 'node:path'
import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  formatCompileDiagnostic,
} from '@vue-static-template/core'
import { resolveConfig } from 'vite'
import { formatTimings } from '../../assets/timings/index.js'
import { normalizeFsPath } from '../../path-utils.js'
import type { CheckSiteOptions, CheckSiteResult, VueStaticPluginOptions } from '../../types.js'
import { checkSite } from '../check.js'
import {
  createProjectWatcher,
  type ProjectWatcherFactory,
  type ProjectWatcherHandle,
} from './watcher.js'

export interface WatchCheckRunEvent {
  trigger: 'initial' | 'change'
  changedFiles: string[]
  check?: CheckSiteResult
  error?: string
  ok: boolean
}

export interface WatchCheckSiteOptions {
  root?: string
  configFile?: string | false
  full?: boolean
  timings?: boolean
  format?: 'text' | 'json'
  debounceMs?: number
  pluginOptions?: VueStaticPluginOptions
  extraIgnoredDirs?: readonly string[]
  signal?: AbortSignal
  stdout?: { write: (chunk: string) => unknown }
  stderr?: { write: (chunk: string) => unknown }
  onRun?: (event: WatchCheckRunEvent) => void
  createWatcher?: ProjectWatcherFactory
  runCheck?: (options: CheckSiteOptions) => Promise<CheckSiteResult>
}

export interface WatchCheckSiteHandle {
  readonly ready: Promise<WatchCheckRunEvent>
  trigger: (changedFile?: string) => void
  close: () => Promise<void>
}

export function writeCheckOutput(params: {
  res: CheckSiteResult
  format: 'text' | 'json'
  stdout: { write: (chunk: string) => unknown }
  stderr: { write: (chunk: string) => unknown }
}): boolean {
  const { res, format, stdout, stderr } = params

  if (format === 'json') {
    stdout.write(`${JSON.stringify(res, null, 2)}\n`)
    return res.ok
  }

  for (const diag of res.diagnostics) {
    const out = diag.severity === 'error' ? stderr : stdout
    out.write(`${formatCompileDiagnostic(diag)}\n\n`)
  }
  const summary = `[vue-static check:${res.mode}] ${res.filesChecked} files, ${res.routesChecked} routes, ${res.errorCount} error(s), ${res.warningCount} warning(s) in ${res.durationMs}ms\n`
  if (res.ok) stdout.write(summary)
  else stderr.write(summary)
  if (res.timings) {
    stdout.write(`${formatTimings(res.timings, `check:${res.mode} timings`)}\n`)
  }
  return res.ok
}

/**
 * Starts a debounced, serialized `vue-static check --watch` loop using Node's native `fs.watch`.
 * Overlapping file saves never race: edits arriving during an active check coalesce into one follow-up run.
 */
export function watchCheckSite(options: WatchCheckSiteOptions = {}): WatchCheckSiteHandle {
  const root = path.resolve(options.root ?? process.cwd())
  const format = options.format ?? 'text'
  const debounceMs = Math.max(0, options.debounceMs ?? 120)
  const stdout = options.stdout ?? process.stdout
  const stderr = options.stderr ?? process.stderr
  const createWatcher = options.createWatcher ?? createProjectWatcher
  const executeCheck = options.runCheck ?? checkSite

  let closed = false
  let running = false
  let rerunQueued = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let activeRun: Promise<WatchCheckRunEvent> | undefined
  let watcher: ProjectWatcherHandle | undefined
  const pendingFiles = new Set<string>()

  const clearTimer = (): void => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  const executeRun = async (
    trigger: 'initial' | 'change',
    changedFiles: string[],
  ): Promise<WatchCheckRunEvent> => {
    if (format === 'text') {
      if (trigger === 'initial') {
        stdout.write(`[vue-static watch] Watching ${root}\n`)
      } else {
        const preview = changedFiles.slice(0, 3).join(', ')
        const extra = changedFiles.length > 3 ? ` (+${changedFiles.length - 3} more)` : ''
        stdout.write(
          `\n[vue-static watch] Change detected${preview ? ` (${preview}${extra})` : ''}, re-checking...\n`,
        )
      }
    }

    try {
      const res = await executeCheck({
        root,
        configFile: options.configFile,
        full: options.full,
        timings: options.timings,
        pluginOptions: options.pluginOptions,
      })
      const ok =
        format === 'json'
          ? (() => {
              stdout.write(
                `${JSON.stringify({
                  type: 'check',
                  trigger,
                  changedFiles,
                  ...res,
                })}\n`,
              )
              return res.ok
            })()
          : writeCheckOutput({ res, format, stdout, stderr })
      const event: WatchCheckRunEvent = { trigger, changedFiles, check: res, ok }
      options.onRun?.(event)
      return event
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      if (format === 'json') {
        const diag =
          err instanceof VueStaticCompileError
            ? enrichCompileDiagnostic({ ...err.diagnostic, severity: 'error' })
            : {
                code: 'CLI_ERROR',
                severity: 'error' as const,
                file: typeof options.configFile === 'string' ? options.configFile : '',
                message,
              }
        stdout.write(
          `${JSON.stringify({
            type: 'check',
            trigger,
            changedFiles,
            ok: false,
            errorCount: 1,
            warningCount: 0,
            diagnostics: [diag],
            error: message,
          })}\n`,
        )
      } else {
        stderr.write(`[vue-static watch] Check failed: ${message}\n`)
      }
      const event: WatchCheckRunEvent = { trigger, changedFiles, ok: false, error: message }
      options.onRun?.(event)
      return event
    }
  }

  const flush = (trigger: 'initial' | 'change'): Promise<WatchCheckRunEvent> => {
    const changedFiles = Array.from(pendingFiles).sort()
    pendingFiles.clear()
    running = true
    const runPromise = executeRun(trigger, changedFiles).finally(() => {
      running = false
      if (!closed && rerunQueued) {
        rerunQueued = false
        activeRun = flush('change')
      }
    })
    activeRun = runPromise
    return runPromise
  }

  const schedule = (changedFile?: string): void => {
    if (closed) return
    if (changedFile) pendingFiles.add(changedFile)
    if (running) {
      rerunQueued = true
      return
    }
    clearTimer()
    timer = setTimeout(() => {
      timer = undefined
      if (!closed && !running) {
        void flush('change')
      }
    }, debounceMs)
  }

  const close = async (): Promise<void> => {
    if (closed) {
      if (activeRun) await activeRun
      return
    }
    closed = true
    clearTimer()
    watcher?.close()
    watcher = undefined
    if (options.signal) options.signal.removeEventListener('abort', onAbort)
    if (activeRun) await activeRun
  }

  const onAbort = (): void => {
    void close()
  }

  if (options.signal?.aborted) {
    closed = true
    const empty: WatchCheckRunEvent = { trigger: 'initial', changedFiles: [], ok: true }
    return { ready: Promise.resolve(empty), trigger: () => {}, close }
  }

  const ignoredDirs = new Set<string>()
  const addIgnoredDir = (dir: string | undefined): void => {
    if (!dir) return
    const abs = path.isAbsolute(dir) ? path.resolve(dir) : path.resolve(root, dir)
    const rel = normalizeFsPath(path.relative(root, abs)).replace(/\/+$/, '')
    if (rel && rel !== '.' && !rel.startsWith('..') && !path.isAbsolute(rel)) {
      ignoredDirs.add(rel)
    }
  }
  for (const dir of options.extraIgnoredDirs ?? []) addIgnoredDir(dir)
  for (const ext of options.pluginOptions?.extensions ?? []) {
    for (const dir of ext.getCacheDirs?.(root) ?? []) addIgnoredDir(dir)
  }

  options.signal?.addEventListener('abort', onAbort, { once: true })
  const ready = (async (): Promise<WatchCheckRunEvent> => {
    try {
      const resolvedConfig = await resolveConfig(
        { root, configFile: options.configFile, logLevel: 'silent' },
        'build',
      )
      addIgnoredDir(resolvedConfig.build.outDir)
      for (const plugin of resolvedConfig.plugins) {
        if (plugin.name !== 'vite-plugin-vue-static') continue
        const api = plugin.api as { getOptions?: () => VueStaticPluginOptions } | undefined
        for (const ext of api?.getOptions?.()?.extensions ?? []) {
          for (const dir of ext.getCacheDirs?.(resolvedConfig.root) ?? []) addIgnoredDir(dir)
        }
      }
    } catch {
      // Config errors will be reported by the initial checkSite() run.
    }
    if (closed) {
      return { trigger: 'initial', changedFiles: [], ok: true }
    }
    watcher = createWatcher(
      root,
      (rel) => schedule(rel),
      ignoredDirs,
      options.full ? { includeImages: true } : undefined,
    )
    return flush('initial')
  })()
  activeRun = ready

  return {
    ready,
    trigger: (changedFile) => schedule(changedFile),
    close,
  }
}
