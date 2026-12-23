import type { ImportDeclaration } from 'oxc-parser'
import { VueStaticCompileError, type StaticAssetResolveMode } from '../../types.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { StaticDataImportInfo } from '../../sfc/script-props.js'
import { offsetToLineCol } from '../../utils/ast.js'
import type { CompilePageContext } from '../context.js'

export type ImportAssetMode = StaticAssetResolveMode | 'raw'

export interface ParsedImportSpecifier {
  cleanSpec: string
  query: string | null
}

const STATIC_ASSET_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jfif': 'image/jpeg',
  '.pjpeg': 'image/jpeg',
  '.pjp': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.apng': 'image/apng',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.opus': 'audio/opus',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.eot': 'application/vnd.ms-fontobject',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.webmanifest': 'application/manifest+json',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.css': 'text/css',
  '.json': 'application/json',
  '.html': 'text/html',
  '.xml': 'application/xml',
  '.wasm': 'application/wasm',
}

const NON_STATIC_DEFAULT_EXTS = new Set(['.css', '.json', '.html', '.xml', '.wasm'])

const UNSUPPORTED_VITE_QUERY_KEYS = new Set(['worker', 'sharedworker', 'init'])

export function parseImportSpecifier(specifier: string): ParsedImportSpecifier {
  const qIdx = specifier.indexOf('?')
  if (qIdx === -1) return { cleanSpec: specifier, query: null }
  return {
    cleanSpec: specifier.slice(0, qIdx),
    query: specifier.slice(qIdx + 1),
  }
}

function getLowerExt(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/')
  const base = normalized.slice(normalized.lastIndexOf('/') + 1)
  const dot = base.lastIndexOf('.')
  return dot > 0 ? base.slice(dot).toLowerCase() : ''
}

export function isStaticAssetPath(filePath: string): boolean {
  const ext = getLowerExt(filePath)
  return ext in STATIC_ASSET_MIME_BY_EXT && !NON_STATIC_DEFAULT_EXTS.has(ext)
}

export function getAssetMimeType(filePath: string): string {
  const ext = getLowerExt(filePath)
  return STATIC_ASSET_MIME_BY_EXT[ext] ?? 'application/octet-stream'
}

export function classifyViteImportQuery(
  query: string | null,
): { mode: ImportAssetMode } | { unsupportedKey: string } | null {
  if (!query) return null
  const keys = query
    .split('&')
    .map((part) => part.split('=')[0]?.trim().toLowerCase() ?? '')
    .filter(Boolean)

  for (const key of keys) {
    if (UNSUPPORTED_VITE_QUERY_KEYS.has(key)) {
      return { unsupportedKey: key }
    }
  }
  if (keys.includes('raw')) return { mode: 'raw' }
  if (keys.includes('inline')) return { mode: 'inline' }
  if (keys.includes('url')) return { mode: 'url' }
  return null
}

function bytesToBase64(bytes: Uint8Array): string {
  const maybeBuffer = (
    globalThis as { Buffer?: { from(data: Uint8Array): { toString(enc: string): string } } }
  ).Buffer
  if (maybeBuffer) {
    return maybeBuffer.from(bytes).toString('base64')
  }
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

export function encodeDataUri(data: Uint8Array | string, filePath: string): string {
  const mime = getAssetMimeType(filePath)
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
  return `data:${mime};base64,${bytesToBase64(bytes)}`
}

export function loadImportedStyles(
  ctx: CompilePageContext,
  analyzed: AnalyzedScript,
  filePath: string,
): void {
  if (analyzed.styleImports.length === 0) return

  if (!ctx.resolver) {
    const first = analyzed.styleImports[0]!
    throw new VueStaticCompileError({
      code: 'RESOLVER_REQUIRED',
      message: `CSS import \`${first.specifier}\` requires a \`resolver\` option in \`compilePage()\`.`,
      file: filePath,
    })
  }

  for (const imp of analyzed.styleImports) {
    const resolved = ctx.resolver.resolveImport(imp.specifier, filePath)
    if (!resolved) {
      const sfc = ctx.loadAndParseSfc(filePath).sfc
      const stmt = sfc.scriptAst?.body[imp.statementIndex]
      const loc =
        stmt && sfc.scriptContent
          ? (() => {
              const pos = offsetToLineCol(sfc.scriptContent, stmt.start)
              return { line: sfc.scriptLineOffset + pos.line, column: pos.column }
            })()
          : {}
      throw new VueStaticCompileError({
        code: 'STYLE_IMPORT_NOT_FOUND',
        message: `Cannot find CSS file \`${imp.specifier}\` imported from ${filePath}.`,
        file: filePath,
        ...loc,
      })
    }
    const css = ctx.resolver.readFile(resolved)
    ctx.usedFiles.add(resolved)
    if (css.trim().length > 0) {
      ctx.registerImportedStyle(resolved, css)
    }
  }
}

export function resolveStaticAssetValue(
  ctx: CompilePageContext,
  specifier: string,
  cleanSpecifier: string,
  mode: ImportAssetMode,
  filePath: string,
  statementIndex?: number,
): string {
  if (!ctx.resolver) {
    throw new VueStaticCompileError({
      code: 'RESOLVER_REQUIRED',
      message: `Static asset import \`${specifier}\` requires a \`resolver\` option in \`compilePage()\`.`,
      file: filePath,
    })
  }

  const resolved = ctx.resolver.resolveImport(cleanSpecifier, filePath)
  if (!resolved) {
    const loc =
      statementIndex !== undefined
        ? (() => {
            const sfc = ctx.loadAndParseSfc(filePath).sfc
            const stmt = sfc.scriptAst?.body[statementIndex]
            if (!stmt || !sfc.scriptContent) return {}
            const pos = offsetToLineCol(sfc.scriptContent, stmt.start)
            return { line: sfc.scriptLineOffset + pos.line, column: pos.column }
          })()
        : {}
    throw new VueStaticCompileError({
      code: 'STATIC_ASSET_NOT_FOUND',
      message: `Cannot find static asset \`${specifier}\` imported from ${filePath}.`,
      file: filePath,
      ...loc,
    })
  }

  ctx.usedFiles.add(resolved)

  if (mode === 'raw') {
    return ctx.resolver.readFile(resolved)
  }

  let result: string
  if (ctx.resolver.resolveAssetUrl) {
    result = ctx.resolver.resolveAssetUrl(resolved, {
      rootPrefix: ctx.rootPrefix,
      mode,
    })
  } else {
    const bytes = ctx.resolver.readBinaryFile
      ? ctx.resolver.readBinaryFile(resolved)
      : new TextEncoder().encode(ctx.resolver.readFile(resolved))
    result = encodeDataUri(bytes, resolved)
  }
  if (ctx.resolver.resolveImageDimensions) {
    ctx.recordResolvedAssetFile(result, resolved)
  }
  return result
}

export function tryClassifySpecialSfcImport(params: {
  stmt: ImportDeclaration
  statementIndex: number
  source: string
  filePath: string
  scriptLineOffset: number
  result: AnalyzedScript
  knownStaticNames: Set<string>
}): boolean {
  const { stmt, statementIndex, source, filePath, scriptLineOffset, result, knownStaticNames } =
    params
  const spec = stmt.source.value
  const { cleanSpec, query } = parseImportSpecifier(spec)
  const queryClass = classifyViteImportQuery(query)

  const raiseImport = (code: string, message: string): never => {
    const pos = offsetToLineCol(source, stmt.start)
    throw new VueStaticCompileError({
      code,
      message,
      file: filePath,
      line: scriptLineOffset + pos.line,
      column: pos.column,
    })
  }

  if (spec.startsWith('virtual:') || (queryClass && 'unsupportedKey' in queryClass)) {
    const hint = spec.startsWith('virtual:')
      ? `\`${spec}\``
      : `\`?${queryClass && 'unsupportedKey' in queryClass ? queryClass.unsupportedKey : ''}\``
    raiseImport(
      'UNSUPPORTED_VITE_IMPORT',
      `Vite runtime import ${hint} is not supported directly in \`<script setup lang="ts">\`. Move it into a local \`.ts\` module (e.g. \`src/utils/*.ts\`) and import the helper function so Vite/Rolldown bundles it natively.`,
    )
  }

  if (cleanSpec.toLowerCase().endsWith('.css') && !queryClass) {
    if (stmt.specifiers.length > 0) {
      raiseImport(
        'UNSUPPORTED_CSS_IMPORT',
        `Named or default CSS import \`${spec}\` is not supported (CSS Modules are disabled). Use side-effect \`import '${cleanSpec}'\` for shared CSS, or append \`?raw\`, \`?url\`, or \`?inline\`.`,
      )
    }
    result.styleImports.push({ specifier: cleanSpec, statementIndex })
    return true
  }

  const assetMode =
    queryClass && 'mode' in queryClass
      ? queryClass.mode
      : isStaticAssetPath(cleanSpec)
        ? 'asset'
        : undefined

  if (!assetMode) return false

  const bindings: StaticDataImportInfo['bindings'] = []
  for (const s of stmt.specifiers) {
    if (s.type === 'ImportSpecifier' && s.importKind === 'type') continue
    if (s.type === 'ImportSpecifier') {
      const importedName = s.imported.type === 'Identifier' ? s.imported.name : s.imported.value
      if (importedName !== 'default') {
        raiseImport(
          'UNSUPPORTED_ASSET_NAMED_IMPORT',
          `Static asset / query import \`${spec}\` only provides a default export. Use \`import ${s.local.name} from '${spec}'\` instead of named import \`{ ${importedName} }\`.`,
        )
      }
    }
    const importedName =
      s.type === 'ImportDefaultSpecifier'
        ? 'default'
        : s.type === 'ImportNamespaceSpecifier'
          ? '*'
          : s.imported.type === 'Identifier'
            ? s.imported.name
            : s.imported.value
    bindings.push({ localName: s.local.name, importedName })
    knownStaticNames.add(s.local.name)
  }
  if (bindings.length > 0) {
    result.staticDataImports.push({
      specifier: spec,
      cleanSpecifier: cleanSpec,
      assetMode,
      bindings,
      statementIndex,
    })
  }
  return true
}
