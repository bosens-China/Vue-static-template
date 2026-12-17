import fs from 'node:fs'
import type { PageMeta } from '@vue-static-template/core'
import type { Alias } from 'vite'
import { importEsmModule } from '../resolver.js'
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

function parseOptionalMeta(value: unknown, pathsFile: string, index: number): PageMeta | undefined {
  if (value === undefined) {
    return undefined
  }
  if (!isRecord(value)) {
    throw new Error(`路径文件 "${pathsFile}" 第 ${index + 1} 项的 meta 必须是普通对象。`)
  }
  const meta: PageMeta = {}
  if (value.title !== undefined) {
    if (typeof value.title !== 'string') {
      throw new Error(`路径文件 "${pathsFile}" 第 ${index + 1} 项的 meta.title 必须是字符串。`)
    }
    meta.title = value.title
  }
  if (value.description !== undefined) {
    if (typeof value.description !== 'string') {
      throw new Error(
        `路径文件 "${pathsFile}" 第 ${index + 1} 项的 meta.description 必须是字符串。`,
      )
    }
    meta.description = value.description
  }
  if (value.lang !== undefined) {
    if (typeof value.lang !== 'string') {
      throw new Error(`路径文件 "${pathsFile}" 第 ${index + 1} 项的 meta.lang 必须是字符串。`)
    }
    meta.lang = value.lang
  }
  if (value.meta !== undefined) {
    if (!isStringRecord(value.meta)) {
      throw new Error(
        `路径文件 "${pathsFile}" 第 ${index + 1} 项的 meta.meta 必须是字符串键值对象。`,
      )
    }
    meta.meta = value.meta
  }
  return meta
}

export function hasDynamicParam(segment: string): boolean {
  return DYNAMIC_PARAM_TEST_RE.test(segment)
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

export async function loadPathsEntries(
  pathsFile: string,
  root?: string,
  aliases?: readonly Alias[],
): Promise<DynamicPagePathEntry[]> {
  let rawValue: unknown

  if (pathsFile.endsWith('.json')) {
    rawValue = JSON.parse(fs.readFileSync(pathsFile, 'utf-8'))
  } else {
    const mod = await importEsmModule(pathsFile, root, aliases)
    const exported = mod.default ?? mod.paths
    rawValue = typeof exported === 'function' ? await (exported as () => unknown)() : exported
  }

  if (!Array.isArray(rawValue)) {
    throw new Error(
      `路径文件 "${pathsFile}" 必须默认导出一个数组或返回数组的函数（每项形如 { params, props?, meta? }）。`,
    )
  }

  return rawValue.map((item: unknown, index: number): DynamicPagePathEntry => {
    if (!isRecord(item) || !isStringRecord(item.params)) {
      throw new Error(
        `路径文件 "${pathsFile}" 第 ${index + 1} 项缺少有效的 params 字符串键值对象。`,
      )
    }
    if (item.props !== undefined && !isRecord(item.props)) {
      throw new Error(`路径文件 "${pathsFile}" 第 ${index + 1} 项的 props 必须是普通对象。`)
    }
    const meta = parseOptionalMeta(item.meta, pathsFile, index)
    return {
      params: item.params,
      ...(item.props ? { props: item.props } : {}),
      ...(meta ? { meta } : {}),
    }
  })
}

export function substituteRouteParams(
  segments: string[],
  params: Record<string, string>,
  vueFilePath: string,
): string[] {
  return segments.map((segment) =>
    segment.replace(DYNAMIC_PARAM_REPLACE_RE, (_match, key: string) => {
      const value = params[key]
      if (typeof value !== 'string' || value.trim().length === 0) {
        throw new Error(`动态页面 "${vueFilePath}" 的路径项缺少必需参数 "${key}"。`)
      }
      if (
        value === '.' ||
        value.includes('..') ||
        value.includes('\\') ||
        value.includes('\0') ||
        value.startsWith('/') ||
        value.endsWith('/')
      ) {
        throw new Error(
          `动态页面 "${vueFilePath}" 的参数 "${key}" 值 "${value}" 不合法（禁止使用 "."、".."、反斜杠、空字符或首尾斜杠）。`,
        )
      }
      return value
    }),
  )
}
