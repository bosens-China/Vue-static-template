import fs from 'node:fs'
import type { PageMeta } from '@vue-static-template/core'
import type { Alias } from 'vite'
import { withEsmModule, type ModuleLoader } from '../resolver.js'
import type { DynamicPagePathEntry } from '../types.js'

const DYNAMIC_PARAM_TEST_RE = /\[[A-Za-z0-9_-]+\]/
const DYNAMIC_PARAM_REPLACE_RE = /\[([A-Za-z0-9_-]+)\]/g
const COMPANION_SUFFIXES = ['.paths.ts', '.paths.js', '.paths.json'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringRecord(value: unknown): value is Record<string, string> {
  if (!isRecord(value)) {
    return false
  }
  return Object.values(value).every((v) => typeof v === 'string')
}

function isNonEmptyStringRecord(value: unknown): value is Record<string, string> {
  return isStringRecord(value) && Object.keys(value).length > 0
}

function parseOptionalMeta(value: unknown, pathsFile: string, index: number): PageMeta | undefined {
  if (value === undefined) {
    return undefined
  }
  if (!isRecord(value)) {
    throw new Error(`Entry #${index + 1} in "${pathsFile}" must have a plain object for \`meta\`.`)
  }
  const meta: PageMeta = {}
  if (value.title !== undefined) {
    if (typeof value.title !== 'string') {
      throw new Error(
        `Entry #${index + 1} in "${pathsFile}" must have a string for \`meta.title\`.`,
      )
    }
    meta.title = value.title
  }
  if (value.description !== undefined) {
    if (typeof value.description !== 'string') {
      throw new Error(
        `Entry #${index + 1} in "${pathsFile}" must have a string for \`meta.description\`.`,
      )
    }
    meta.description = value.description
  }
  if (value.lang !== undefined) {
    if (typeof value.lang !== 'string') {
      throw new Error(`Entry #${index + 1} in "${pathsFile}" must have a string for \`meta.lang\`.`)
    }
    meta.lang = value.lang
  }
  if (value.canonical !== undefined) {
    if (typeof value.canonical !== 'string') {
      throw new Error(
        `Entry #${index + 1} in "${pathsFile}" must have a string for \`meta.canonical\`.`,
      )
    }
    meta.canonical = value.canonical
  }
  if (value.links !== undefined) {
    if (!Array.isArray(value.links) || !value.links.every(isNonEmptyStringRecord)) {
      throw new Error(
        `Entry #${index + 1} in "${pathsFile}" must have an array of non-empty string key-value maps for \`meta.links\`.`,
      )
    }
    meta.links = value.links
  }
  if (value.meta !== undefined) {
    if (!isStringRecord(value.meta)) {
      throw new Error(
        `Entry #${index + 1} in "${pathsFile}" must have a string key-value map for \`meta.meta\`.`,
      )
    }
    meta.meta = value.meta
  }
  return meta
}

export function hasDynamicParam(segment: string): boolean {
  return DYNAMIC_PARAM_TEST_RE.test(segment)
}

export function assertValidRouteSegmentBrackets(segment: string, vueFilePath: string): void {
  if (!segment.includes('[') && !segment.includes(']')) return
  const stripped = segment.replace(DYNAMIC_PARAM_REPLACE_RE, '')
  if (stripped.includes('[') || stripped.includes(']')) {
    throw new Error(
      `Unsupported route bracket syntax in segment "${segment}" for page "${vueFilePath}". Catch-all routes (such as "[...slug].vue") and unreplaced "[" or "]" segments are not supported; use explicit "[param]" segments with a companion .paths.ts file.`,
    )
  }
}

export function findCompanionPathsFile(vueFilePath: string): string | null {
  const basePath = vueFilePath.slice(0, -4)
  for (const suffix of COMPANION_SUFFIXES) {
    const candidate = `${basePath}${suffix}`
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate
    }
  }
  return null
}

function parsePathsArray(rawValue: unknown, pathsFile: string): DynamicPagePathEntry[] {
  if (!Array.isArray(rawValue)) {
    throw new Error(
      `Paths file "${pathsFile}" must default-export an array or a function returning an array of { params, props?, meta? } entries.`,
    )
  }

  return rawValue.map((item: unknown, index: number): DynamicPagePathEntry => {
    if (!isRecord(item) || !isStringRecord(item.params)) {
      throw new Error(
        `Entry #${index + 1} in "${pathsFile}" is missing a valid string map for \`params\`.`,
      )
    }
    if (item.props !== undefined && !isRecord(item.props)) {
      throw new Error(
        `Entry #${index + 1} in "${pathsFile}" must have a plain object for \`props\`.`,
      )
    }
    const meta = parseOptionalMeta(item.meta, pathsFile, index)
    return {
      params: item.params,
      ...(item.props ? { props: item.props } : {}),
      ...(meta ? { meta } : {}),
    }
  })
}

async function evaluatePathsExportForLocales(
  exported: unknown,
  locales: readonly (string | undefined)[],
  pathsFile: string,
): Promise<Array<{ locale: string | undefined; entries: DynamicPagePathEntry[] }>> {
  if (typeof exported === 'function') {
    const loader = exported as (ctx: { locale?: string }) => unknown
    const out: Array<{ locale: string | undefined; entries: DynamicPagePathEntry[] }> = []
    for (const locale of locales) {
      const rawValue = await loader(locale !== undefined ? { locale } : {})
      out.push({ locale, entries: parsePathsArray(rawValue, pathsFile) })
    }
    return out
  }
  const sharedEntries = parsePathsArray(exported, pathsFile)
  return locales.map((locale) => ({ locale, entries: sharedEntries }))
}

export async function loadPathsEntriesForLocales(params: {
  pathsFile: string
  locales: readonly (string | undefined)[]
  root?: string
  aliases?: readonly Alias[]
  loadModule?: ModuleLoader
}): Promise<Array<{ locale: string | undefined; entries: DynamicPagePathEntry[] }>> {
  const { pathsFile, locales, root, aliases, loadModule } = params
  if (locales.length === 0) return []
  if (pathsFile.endsWith('.json')) {
    const rawValue: unknown = JSON.parse(fs.readFileSync(pathsFile, 'utf-8'))
    const sharedEntries = parsePathsArray(rawValue, pathsFile)
    return locales.map((locale) => ({ locale, entries: sharedEntries }))
  }
  if (loadModule) {
    const mod = await loadModule(pathsFile)
    return evaluatePathsExportForLocales(mod.default ?? mod.paths, locales, pathsFile)
  }
  return withEsmModule(pathsFile, root, aliases, (mod) =>
    evaluatePathsExportForLocales(mod.default ?? mod.paths, locales, pathsFile),
  )
}

export async function loadPathsEntries(
  pathsFile: string,
  root?: string,
  aliases?: readonly Alias[],
  loadModule?: ModuleLoader,
): Promise<DynamicPagePathEntry[]> {
  const results = await loadPathsEntriesForLocales({
    pathsFile,
    locales: [undefined],
    root,
    aliases,
    loadModule,
  })
  return results[0]?.entries ?? []
}

export function substituteRouteParams(
  segments: string[],
  params: Record<string, string>,
  vueFilePath: string,
): string[] {
  return segments.map((segment) => {
    assertValidRouteSegmentBrackets(segment, vueFilePath)
    const resolved = segment.replace(DYNAMIC_PARAM_REPLACE_RE, (_match, key: string) => {
      const value = params[key]
      if (typeof value !== 'string' || value.trim().length === 0) {
        throw new Error(`Dynamic page "${vueFilePath}" is missing required route param "${key}".`)
      }
      const hasInvalidSubSegment = value
        .split('/')
        .some((part) => part.trim().length === 0 || part === '.' || part === '..')
      if (
        hasInvalidSubSegment ||
        value.includes('..') ||
        value.includes('\\') ||
        value.includes('\0') ||
        /[?#[\]]/.test(value)
      ) {
        throw new Error(
          `Invalid param "${key}" value "${value}" for dynamic page "${vueFilePath}" (empty, ".", "..", "?", "#", "[", "]", backslashes, null bytes, and leading/trailing/consecutive slashes are not allowed).`,
        )
      }
      return value
    })
    if (resolved.includes('[') || resolved.includes(']')) {
      throw new Error(
        `Unreplaced "[" or "]" bracket in resolved route segment "${resolved}" for dynamic page "${vueFilePath}".`,
      )
    }
    return resolved
  })
}
