import fs from 'node:fs'
import path from 'node:path'
import type { CompilePageResult, StaticDataResolver } from '@vue-static-template/core'
import { Parser } from 'htmlparser2'
import postcss from 'postcss'
import { parseSync } from 'vite'
import { normalizeFsPath } from '../../../path-utils.js'
import { isPathOnlyBase } from '../../../routing/seo.js'
import {
  parseCssImportParams,
  readCssQuotedString,
  readCssUrlFunction,
} from '../../css/at-rules.js'
import { isImageFileName } from './large-image.js'

const EXTERNAL_URL_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|var\()/i
const SCRIPT_EXT_RE = /\.[cm]?[jt]s$/i

export interface ReferencedImageCollector {
  readonly files: ReadonlySet<string>
  recordFile(filePath: string): void
  collectFromPage(result: CompilePageResult, entryFile: string): void
  collectFromHtmlShell(): void
}

function stripQueryAndHash(raw: string): string {
  const hashIdx = raw.indexOf('#')
  const beforeHash = hashIdx === -1 ? raw : raw.slice(0, hashIdx)
  const queryIdx = beforeHash.indexOf('?')
  return queryIdx === -1 ? beforeHash : beforeHash.slice(0, queryIdx)
}

function isExistingFile(filePath: string): boolean {
  try {
    return fs.existsSync(filePath) && fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

function parseSrcsetUrls(srcset: string): string[] {
  const urls: string[] = []
  for (const part of srcset.split(',')) {
    const token = part.trim().split(/\s+/)[0]
    if (token) urls.push(token)
  }
  return urls
}

export function createReferencedImageCollector(params: {
  root: string
  resolveImport?: StaticDataResolver['resolveImport']
  explicitBase?: string | null
}): ReferencedImageCollector {
  const { root, resolveImport, explicitBase } = params
  const absRoot = path.resolve(root)
  const files = new Set<string>()
  const visitedCssFiles = new Set<string>()
  const visitedScriptFiles = new Set<string>()

  const recordFile = (filePath: string): void => {
    const clean = stripQueryAndHash(filePath)
    if (!clean || !isImageFileName(clean)) return
    const abs = path.resolve(clean)
    if (isExistingFile(abs)) files.add(normalizeFsPath(abs))
  }

  const resolveProjectTarget = (rawUrl: string, fromFile: string): string | null => {
    const trimmed = rawUrl.trim()
    if (!trimmed || EXTERNAL_URL_RE.test(trimmed)) return null
    let clean = stripQueryAndHash(trimmed)
    if (!clean) return null
    try {
      clean = decodeURIComponent(clean)
    } catch {
      // keep raw path when percent-encoding is malformed
    }
    if (clean.startsWith('/')) {
      let rel = clean
      if (isPathOnlyBase(explicitBase) && explicitBase !== '/' && rel.startsWith(explicitBase)) {
        rel = rel.slice(explicitBase.length)
      }
      const candidate = path.resolve(absRoot, rel.replace(/^\/+/, ''))
      return isExistingFile(candidate) ? candidate : null
    }
    const viaResolver = resolveImport?.(clean, fromFile) ?? null
    if (viaResolver && isExistingFile(viaResolver)) return viaResolver
    const fallback = path.resolve(path.dirname(fromFile), clean)
    return isExistingFile(fallback) ? fallback : null
  }

  const scanCssValueUrls = (value: string, declFile: string): void => {
    if (!/url\(/i.test(value)) return
    let i = 0
    while (i < value.length) {
      const ch = value[i]!
      if (ch === '\\') {
        i = Math.min(i + 2, value.length)
        continue
      }
      if (ch === '/' && value[i + 1] === '*') {
        const end = value.indexOf('*/', i + 2)
        i = end === -1 ? value.length : end + 2
        continue
      }
      if (ch === '"' || ch === "'") {
        const skipped = readCssQuotedString(value, i)
        i = skipped ? skipped.next : value.length
        continue
      }
      if (
        (ch === 'u' || ch === 'U') &&
        value.slice(i, i + 4).toLowerCase() === 'url(' &&
        (i === 0 || !/[a-zA-Z0-9_-]/.test(value[i - 1]!))
      ) {
        const parsed = readCssUrlFunction(value, i)
        if (parsed) {
          const target = resolveProjectTarget(parsed.url, declFile)
          if (target) recordFile(target)
          i = parsed.end
          continue
        }
      }
      i++
    }
  }

  const scanCssCode = (code: string, fromFile: string): void => {
    let cssRoot: postcss.Root
    try {
      cssRoot = postcss.parse(code, { from: fromFile })
    } catch {
      return
    }
    cssRoot.walkDecls((decl) => {
      scanCssValueUrls(decl.value, decl.source?.input.file || fromFile)
    })
    cssRoot.walkAtRules('import', (atRule) => {
      const parsed = parseCssImportParams(atRule.params)
      if (!parsed?.url || EXTERNAL_URL_RE.test(parsed.url)) return
      const target = resolveProjectTarget(parsed.url, fromFile)
      if (!target) return
      const norm = normalizeFsPath(path.resolve(target))
      if (visitedCssFiles.has(norm)) return
      visitedCssFiles.add(norm)
      try {
        scanCssCode(fs.readFileSync(target, 'utf-8'), target)
      } catch {
        // ignore unreadable imported stylesheet
      }
    })
  }

  const scanHtml = (html: string, fromFile: string, followStylesheets: boolean): void => {
    const parser = new Parser(
      {
        onopentag(name, attribs) {
          if (attribs.style) scanCssValueUrls(attribs.style, fromFile)
          if (name === 'img' || name === 'source') {
            if (attribs.src) {
              const target = resolveProjectTarget(attribs.src, fromFile)
              if (target) recordFile(target)
            }
            if (attribs.srcset) {
              for (const url of parseSrcsetUrls(attribs.srcset)) {
                const target = resolveProjectTarget(url, fromFile)
                if (target) recordFile(target)
              }
            }
          } else if (name === 'video' && attribs.poster) {
            const target = resolveProjectTarget(attribs.poster, fromFile)
            if (target) recordFile(target)
          } else if (name === 'link' && attribs.href) {
            const target = resolveProjectTarget(attribs.href, fromFile)
            if (!target) return
            const rel = (attribs.rel ?? '').toLowerCase()
            if (followStylesheets && rel.split(/\s+/).includes('stylesheet')) {
              const norm = normalizeFsPath(path.resolve(target))
              if (!visitedCssFiles.has(norm)) {
                visitedCssFiles.add(norm)
                try {
                  scanCssCode(fs.readFileSync(target, 'utf-8'), target)
                } catch {
                  // ignore unreadable stylesheet
                }
              }
            } else {
              recordFile(target)
            }
          }
        },
      },
      { lowerCaseTags: true, recognizeSelfClosing: true },
    )
    parser.end(html)
  }

  const scanLocalScript = (scriptPath: string): void => {
    const abs = path.resolve(scriptPath)
    const norm = normalizeFsPath(abs)
    if (visitedScriptFiles.has(norm) || !isExistingFile(abs)) return
    visitedScriptFiles.add(norm)
    let code: string
    try {
      code = fs.readFileSync(abs, 'utf-8')
    } catch {
      return
    }
    const lang = abs.endsWith('.ts') || abs.endsWith('.mts') || abs.endsWith('.cts') ? 'ts' : 'js'
    const parsed = parseSync(abs, code, { lang, sourceType: 'module', preserveParens: false })
    if (parsed.errors.length > 0) return
    for (const imp of parsed.module.staticImports) {
      const spec = imp.moduleRequest.value
      const target = resolveProjectTarget(spec, abs)
      if (!target) continue
      if (isImageFileName(target)) {
        recordFile(target)
      } else if (
        SCRIPT_EXT_RE.test(target) &&
        !target.includes(`${path.sep}node_modules${path.sep}`)
      ) {
        scanLocalScript(target)
      }
    }
  }

  return {
    files,
    recordFile,
    collectFromPage(result: CompilePageResult, entryFile: string): void {
      for (const used of result.usedFiles) recordFile(used)
      for (const style of result.styles) {
        if (!style.code.trim()) continue
        const fromFile = style.sourceFile ?? entryFile
        const isCssFile = fromFile.toLowerCase().endsWith('.css')
        if (isCssFile) {
          const norm = normalizeFsPath(path.resolve(fromFile))
          if (visitedCssFiles.has(norm)) continue
          visitedCssFiles.add(norm)
        }
        scanCssCode(style.code, fromFile)
      }
      if (result.html) scanHtml(result.html, entryFile, false)
      for (const mod of result.localModules ?? []) scanLocalScript(mod.sourcePath)
    },
    collectFromHtmlShell(): void {
      const shellPath = path.join(absRoot, 'index.html')
      if (!isExistingFile(shellPath)) return
      try {
        scanHtml(fs.readFileSync(shellPath, 'utf-8'), shellPath, true)
      } catch {
        // ignore unreadable index.html
      }
    },
  }
}
