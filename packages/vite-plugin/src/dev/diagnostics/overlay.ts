import path from 'node:path'
import {
  checkSfc,
  enrichCompileDiagnostic,
  formatCompileDiagnostic,
  type CheckSfcResult,
  type CompileDiagnostic,
} from '@vue-static-template/core'
import type { ResolvedConfig, ViteDevServer } from 'vite'
import { viteCompilerRuntime } from '../../assets/helpers/site-session.js'
import { resolveDiagnosticSeverity } from '../../diagnostics/index.js'
import { normalizeFsPath } from '../../path-utils.js'
import type { VueStaticPluginOptions } from '../../types.js'

export interface ViteErrorOverlayPayload {
  message: string
  stack: string
  id?: string
  frame?: string
  plugin?: string
  loc?: {
    file?: string
    line: number
    column: number
  }
}

// Key on `server.ws` (shared across Vite 8's `configureServer`, `transformIndexHtml`, and `handleHotUpdate` server wrappers).
const activeOverlayFilesByServer = new WeakMap<object, Set<string>>()
const handledDevOverlayErrors = new WeakSet<Error>()

function getOverlayKey(server: ViteDevServer): object {
  return (server.ws as object | undefined) ?? server
}

export function attachViteErrorOverlayFields(error: Error, payload: ViteErrorOverlayPayload): void {
  const target = error as Error & {
    plugin?: string
    id?: string
    frame?: string
    loc?: ViteErrorOverlayPayload['loc']
  }
  target.message = payload.message
  if (payload.plugin) target.plugin = payload.plugin
  if (payload.id) target.id = payload.id
  if (payload.frame) target.frame = payload.frame
  if (payload.loc) target.loc = payload.loc
}

function getOverlaySet(server: ViteDevServer): Set<string> {
  const key = getOverlayKey(server)
  let set = activeOverlayFilesByServer.get(key)
  if (!set) {
    set = new Set<string>()
    activeOverlayFilesByServer.set(key, set)
  }
  return set
}

export function hasDevOverlayError(server: ViteDevServer, file: string): boolean {
  const set = activeOverlayFilesByServer.get(getOverlayKey(server))
  if (!set) return false
  return set.has(normalizeFsPath(path.resolve(file)))
}

export function clearDevOverlayError(server: ViteDevServer, file: string): boolean {
  const set = activeOverlayFilesByServer.get(getOverlayKey(server))
  if (!set) return false
  return set.delete(normalizeFsPath(path.resolve(file)))
}

function toDisplayFile(file: string, root: string): string {
  const normFile = normalizeFsPath(path.resolve(file))
  const normRoot = normalizeFsPath(path.resolve(root))
  const rel = normalizeFsPath(path.relative(normRoot, normFile))
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : normFile
}

export function resolveDevDiagnostics(
  diagnostics: readonly CompileDiagnostic[],
  defaultSeverity: 'error' | 'warn',
  source: string | undefined,
  pluginOptions?: VueStaticPluginOptions,
): { errors: CompileDiagnostic[]; warnings: CompileDiagnostic[] } {
  const errors: CompileDiagnostic[] = []
  const warnings: CompileDiagnostic[] = []
  for (const diag of diagnostics) {
    const severity = resolveDiagnosticSeverity(diag.code, defaultSeverity, pluginOptions)
    if (severity === 'off') continue
    const enriched = enrichCompileDiagnostic({ ...diag, severity }, source)
    if (severity === 'error') errors.push(enriched)
    else warnings.push(enriched)
  }
  return { errors, warnings }
}

/**
 * Formats one or more enriched diagnostics into a Vite WebSocket error overlay payload.
 * Includes `[CODE]`, actionable `hint` (and `docsUrl` when present), `loc`, and `frame`.
 */
export function buildErrorOverlayPayload(
  diagnostics: readonly CompileDiagnostic[],
  root: string,
  fallbackFile?: string,
): ViteErrorOverlayPayload {
  const primary = diagnostics[0]!
  const file = primary.file || fallbackFile || ''
  const displayFile = file ? toDisplayFile(file, root) : ''
  const locText =
    primary.line !== undefined
      ? `:${primary.line}${primary.column !== undefined ? `:${primary.column}` : ''}`
      : ''

  const lines = [`[${primary.code}] ${displayFile}${locText}\n${primary.message}`]
  if (primary.hint) lines.push(`Hint: ${primary.hint}`)
  if (primary.docsUrl) lines.push(`Docs: ${primary.docsUrl}`)
  if (diagnostics.length > 1) {
    lines.push('', `(+${diagnostics.length - 1} more error(s) in this file)`)
    for (const extra of diagnostics.slice(1, 5)) {
      const extraLoc =
        extra.line !== undefined
          ? `:${extra.line}${extra.column !== undefined ? `:${extra.column}` : ''}`
          : ''
      lines.push(
        `- [${extra.code}] ${toDisplayFile(extra.file || file, root)}${extraLoc}: ${extra.message}`,
      )
    }
  }

  const payload: ViteErrorOverlayPayload = {
    plugin: 'vite-plugin-vue-static',
    message: lines.join('\n'),
    stack: diagnostics.map((d) => formatCompileDiagnostic(d)).join('\n\n'),
  }
  if (file) payload.id = normalizeFsPath(path.resolve(file))
  if (primary.frame) payload.frame = primary.frame
  if (primary.line !== undefined) {
    payload.loc = {
      ...(payload.id ? { file: payload.id } : {}),
      line: primary.line,
      column: primary.column ?? 1,
    }
  }
  return payload
}

export function reportDevCheckDiagnostics(params: {
  server: ViteDevServer
  resolvedConfig: ResolvedConfig
  pluginOptions?: VueStaticPluginOptions
  file: string
  source: string
  checked: CheckSfcResult
}): { hasErrors: boolean; errors: CompileDiagnostic[]; warnings: CompileDiagnostic[] } {
  const { server, resolvedConfig, pluginOptions, file, source, checked } = params
  const normFile = normalizeFsPath(path.resolve(file))
  const errRes = resolveDevDiagnostics(checked.errors, 'error', source, pluginOptions)
  const warnRes = resolveDevDiagnostics(checked.warnings, 'warn', source, pluginOptions)
  const errors = [...errRes.errors, ...warnRes.errors]
  const warnings = [...errRes.warnings, ...warnRes.warnings]

  for (const w of warnings) {
    pluginOptions?.onDiagnostic?.(w)
    resolvedConfig.logger?.warn?.(`[vite-plugin-vue-static] ${formatCompileDiagnostic(w)}`)
  }
  if (errors.length === 0) {
    return { hasErrors: false, errors: [], warnings }
  }

  for (const e of errors) {
    pluginOptions?.onDiagnostic?.(e)
    resolvedConfig.logger?.error?.(`[vite-plugin-vue-static] ${formatCompileDiagnostic(e)}`)
  }
  getOverlaySet(server).add(normFile)
  server.ws.send({
    type: 'error',
    err: buildErrorOverlayPayload(errors, resolvedConfig.root, normFile),
  })
  return { hasErrors: true, errors, warnings }
}

export function emitDevCompileErrorOverlay(params: {
  server: ViteDevServer
  resolvedConfig: ResolvedConfig
  pluginOptions?: VueStaticPluginOptions
  diagnostic: CompileDiagnostic
  file?: string
  source?: string
  notifyOnDiagnostic?: boolean
  error?: Error
  skipLogger?: boolean
}): CompileDiagnostic | null {
  const { server, resolvedConfig, pluginOptions, diagnostic, file, source } = params
  if (params.error) {
    if (handledDevOverlayErrors.has(params.error)) return null
    handledDevOverlayErrors.add(params.error)
  }
  const severity = resolveDiagnosticSeverity(diagnostic.code, 'error', pluginOptions)
  if (severity === 'off') return null
  const enriched = enrichCompileDiagnostic({ ...diagnostic, severity }, source)
  if (params.notifyOnDiagnostic) {
    pluginOptions?.onDiagnostic?.(enriched)
  }
  if (severity === 'warn') {
    resolvedConfig.logger?.warn?.(`[vite-plugin-vue-static] ${formatCompileDiagnostic(enriched)}`)
    return enriched
  }
  const targetFile = enriched.file || file
  const normFile = targetFile ? normalizeFsPath(path.resolve(targetFile)) : undefined
  if (normFile) getOverlaySet(server).add(normFile)
  const payload = buildErrorOverlayPayload([enriched], resolvedConfig.root, normFile)
  if (params.error) {
    attachViteErrorOverlayFields(params.error, payload)
  }
  if (!params.skipLogger) {
    resolvedConfig.logger?.error?.(`[vite-plugin-vue-static] ${formatCompileDiagnostic(enriched)}`)
  }
  server.ws.send({
    type: 'error',
    err: payload,
  })
  return enriched
}

/**
 * Runs `checkSfc()` on an edited `.vue` file during `vite dev` HMR.
 * Returns `{ hasErrors, recovered }`:
 * - When `hasErrors` is true, logs diagnostics, sends a structured WS error overlay, and records the file.
 * - When `hasErrors` is false, clears any prior overlay state and sets `recovered: true` if this file was broken.
 */
export function checkVueEditForOverlay(params: {
  server: ViteDevServer
  resolvedConfig: ResolvedConfig
  pluginOptions?: VueStaticPluginOptions
  file: string
  source: string
}): { hasErrors: boolean; recovered: boolean } {
  const checked = checkSfc(params.source, {
    filename: params.file,
    runtime: viteCompilerRuntime,
  })
  const result = reportDevCheckDiagnostics({ ...params, checked })
  if (result.hasErrors) {
    return { hasErrors: true, recovered: false }
  }
  const recovered = clearDevOverlayError(params.server, params.file)
  return { hasErrors: false, recovered }
}
