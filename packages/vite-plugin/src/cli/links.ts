import fs from 'node:fs'
import path from 'node:path'
import type { CompileDiagnostic } from '@vue-static-template/core'
import { Parser } from 'htmlparser2'
import { createLayoutAssetPaths } from '../assets/build/layout-paths.js'
import { normalizeFsPath } from '../path-utils.js'
import { isPathOnlyBase } from '../routing/seo.js'

const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/
const SKIP_LINK_RELS = new Set(['canonical', 'preconnect', 'dns-prefetch'])

export function collectPublicDirFiles(publicDir: string | false | undefined): Set<string> {
  const out = new Set<string>()
  if (!publicDir || !fs.existsSync(publicDir)) return out
  const walk = (dir: string, prefix: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name
      if (entry.isDirectory()) walk(full, rel)
      else if (entry.isFile()) out.add(normalizeFsPath(rel))
    }
  }
  walk(publicDir, '')
  return out
}

function normalizeTargetPath(
  rawUrl: string,
  pageHtmlFileName: string,
  explicitBase: string | null,
): string | null {
  const trimmed = rawUrl.trim()
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/__vue-static/') ||
    SCHEME_RE.test(trimmed)
  ) {
    return null
  }
  const clean = trimmed.split(/[?#]/)[0] ?? ''
  if (!clean) return null

  let decoded = clean
  try {
    decoded = decodeURIComponent(clean)
  } catch {
    decoded = clean
  }

  if (isPathOnlyBase(explicitBase) && explicitBase !== '/') {
    const baseNoTrail = explicitBase.replace(/\/+$/, '')
    if (decoded === baseNoTrail || decoded === explicitBase) {
      return ''
    }
    if (decoded.startsWith(explicitBase)) {
      return decoded.slice(explicitBase.length).replace(/^\/+/, '')
    }
    if (decoded.startsWith('/')) {
      // Missing configured subpath base prefix (e.g. "/about.html" when base is "/sub/")
      return decoded
    }
  } else if (decoded.startsWith('/')) {
    return decoded.replace(/^\/+/, '')
  }
  const pageDir = path.posix.dirname(pageHtmlFileName.replace(/\\/g, '/'))
  return path.posix.normalize(path.posix.join(pageDir === '.' ? '' : pageDir, decoded))
}

function existsInOutputs(normalized: string, knownOutputs: ReadonlySet<string>): boolean {
  if (!normalized || normalized === '.' || normalized === './') {
    return knownOutputs.has('index.html')
  }
  const clean = normalized.replace(/^\.\//, '')
  if (knownOutputs.has(clean)) return true
  if (clean.endsWith('/')) {
    return knownOutputs.has(`${clean}index.html`)
  }
  return knownOutputs.has(`${clean}/index.html`) || knownOutputs.has(`${clean}.html`)
}

export function checkPageStaticLinks(params: {
  html: string
  htmlFileName: string
  entryFile: string
  explicitBase: string | null
  knownOutputs: ReadonlySet<string>
  assetsDir?: string
}): CompileDiagnostic[] {
  const { html, htmlFileName, entryFile, explicitBase, knownOutputs } = params
  const assetsPrefix = createLayoutAssetPaths(params.assetsDir).assetsPrefix
  const diagnostics: CompileDiagnostic[] = []
  const seen = new Set<string>()

  const checkRef = (
    rawUrl: string | undefined,
    code: 'BROKEN_STATIC_LINK' | 'MISSING_STATIC_ASSET',
    tagName: string,
    attrName: string,
  ): void => {
    if (!rawUrl) return
    const normalized = normalizeTargetPath(rawUrl, htmlFileName, explicitBase)
    if (normalized === null) return
    if (normalized.startsWith(assetsPrefix)) {
      if (knownOutputs.has(normalized)) return
      const key = `${code}:${rawUrl}`
      if (seen.has(key)) return
      seen.add(key)
      diagnostics.push({
        code,
        file: entryFile,
        message:
          code === 'BROKEN_STATIC_LINK'
            ? `Broken static link "${rawUrl}" in "${htmlFileName}" (resolved target "${normalized}" does not match any route or static file).`
            : `Missing static asset "${rawUrl}" referenced by <${tagName} ${attrName}> in "${htmlFileName}".`,
      })
      return
    }
    if (existsInOutputs(normalized, knownOutputs)) return
    const key = `${code}:${rawUrl}`
    if (seen.has(key)) return
    seen.add(key)
    diagnostics.push({
      code,
      file: entryFile,
      message:
        code === 'BROKEN_STATIC_LINK'
          ? `Broken static link "${rawUrl}" in "${htmlFileName}" (resolved target "${normalized}" does not match any route or static file).`
          : `Missing static asset "${rawUrl}" referenced by <${tagName} ${attrName}> in "${htmlFileName}".`,
    })
  }

  const parser = new Parser(
    {
      onopentag(name, attribs) {
        if (name === 'a') {
          checkRef(attribs.href, 'BROKEN_STATIC_LINK', name, 'href')
        } else if (name === 'link') {
          const rel = (attribs.rel ?? '').toLowerCase()
          if (rel && SKIP_LINK_RELS.has(rel)) return
          if (rel === 'alternate') return
          checkRef(attribs.href, 'MISSING_STATIC_ASSET', name, 'href')
        } else if (name === 'img' || name === 'source' || name === 'video' || name === 'audio') {
          checkRef(attribs.src, 'MISSING_STATIC_ASSET', name, 'src')
        }
      },
    },
    { lowerCaseTags: true, recognizeSelfClosing: true },
  )
  parser.end(html)
  return diagnostics
}
