import { VueStaticCompileError, enrichCompileDiagnostic } from '@vue-static-template/core'
import { parseSync, type ResolvedConfig } from 'vite'
import { resolveDiagnosticSeverity } from '../../diagnostics/index.js'
import type { CachedPageCompilation, VueStaticPluginOptions } from '../../types.js'
import {
  createLayoutAssetPaths,
  DEFAULT_LAYOUT_PATHS,
  type LayoutAssetPaths,
} from '../build/layout-paths.js'
import { reportSideEffectVendorWarnings } from './side-effect-vendor.js'

export {
  analyzeSideEffectVendorImports,
  formatSideEffectVendorWarningMessage,
  reportSideEffectVendorWarnings,
  type SideEffectVendorImportHit,
} from './side-effect-vendor.js'

export const DEFAULT_INLINE_DATA_WARN_BYTES = 16 * 1024

export interface InlineDataSourceHit {
  kind: 'const' | 'prop'
  label: string
  bytes: number
}

export interface LargeInlineDataChunkReport {
  fileName: string
  totalBytes: number
  sources: InlineDataSourceHit[]
}

export interface DuplicateVariantReport {
  baseFileName: string
  variants: Array<{ fileName: string; bytes: number }>
  totalBytes: number
}

export interface BuildInlineDataAnalysis {
  largeChunks: LargeInlineDataChunkReport[]
  duplicateVariants: DuplicateVariantReport[]
}

interface AstLikeNode {
  type: string
  start?: number
  end?: number
  [key: string]: unknown
}

const LITERAL_DATA_NODE_TYPES = new Set([
  'ArrayExpression',
  'ObjectExpression',
  'Literal',
  'TemplateLiteral',
])

function isBusinessDataChunk(fileName: string, layout: LayoutAssetPaths): boolean {
  return layout.isBusinessJsChunk(fileName)
}

function byteLengthOfSlice(code: string, node: AstLikeNode): number {
  if (typeof node.start !== 'number' || typeof node.end !== 'number') return 0
  return Buffer.byteLength(code.slice(node.start, node.end), 'utf-8')
}

function unwrapParens(node: AstLikeNode): AstLikeNode {
  let cur = node
  while (cur.type === 'ParenthesizedExpression' && cur.expression) {
    cur = cur.expression as AstLikeNode
  }
  return cur
}

function isInlineDataExpr(node: AstLikeNode): boolean {
  const unwrapped = unwrapParens(node)
  if (LITERAL_DATA_NODE_TYPES.has(unwrapped.type)) return true
  if (unwrapped.type === 'CallExpression' && unwrapped.callee) {
    const callee = unwrapped.callee as AstLikeNode
    if (callee.type === 'MemberExpression' && callee.object) {
      return isInlineDataExpr(callee.object as AstLikeNode)
    }
  }
  return false
}

function readPropertyKey(key: AstLikeNode | undefined): string | null {
  if (!key) return null
  if (key.type === 'Identifier' && typeof key.name === 'string') return key.name
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value
  return null
}

function collectCallExprPropHits(
  call: AstLikeNode,
  code: string,
  thresholdBytes: number,
  hits: InlineDataSourceHit[],
): void {
  const args = Array.isArray(call.arguments) ? (call.arguments as AstLikeNode[]) : []
  if (args.length < 2) return
  const secondArg = unwrapParens(args[1]!)
  if (secondArg.type !== 'ObjectExpression' || !Array.isArray(secondArg.properties)) return

  const callee = call.callee as AstLikeNode | undefined
  const calleeName =
    callee?.type === 'Identifier' && typeof callee.name === 'string' ? callee.name : 'init'

  for (const prop of secondArg.properties as AstLikeNode[]) {
    if (prop.type !== 'Property' || !prop.value) continue
    const valNode = prop.value as AstLikeNode
    if (!isInlineDataExpr(valNode)) continue
    const bytes = byteLengthOfSlice(code, valNode)
    if (bytes >= thresholdBytes) {
      const keyName = readPropertyKey(prop.key as AstLikeNode | undefined) ?? 'prop'
      hits.push({ kind: 'prop', label: `${calleeName}({ ${keyName} })`, bytes })
    }
  }
}

function scanStatements(
  stmts: AstLikeNode[],
  code: string,
  thresholdBytes: number,
  hits: InlineDataSourceHit[],
): void {
  for (const rawStmt of stmts) {
    const stmt =
      rawStmt.type === 'ExportNamedDeclaration' && rawStmt.declaration
        ? (rawStmt.declaration as AstLikeNode)
        : rawStmt

    if (stmt.type === 'FunctionDeclaration' && stmt.body) {
      const body = stmt.body as AstLikeNode
      if (Array.isArray(body.body)) {
        scanStatements(body.body as AstLikeNode[], code, thresholdBytes, hits)
      }
      continue
    }

    if (stmt.type === 'VariableDeclaration' && Array.isArray(stmt.declarations)) {
      const declKind = typeof stmt.kind === 'string' ? stmt.kind : 'const'
      for (const decl of stmt.declarations as AstLikeNode[]) {
        const init = decl.init as AstLikeNode | null | undefined
        if (!init) continue
        const unwrapped = unwrapParens(init)
        const id = decl.id as AstLikeNode | undefined
        if (unwrapped.type === 'CallExpression') {
          collectCallExprPropHits(unwrapped, code, thresholdBytes, hits)
        }
        if (id?.type === 'Identifier' && typeof id.name === 'string') {
          if (isInlineDataExpr(init)) {
            const bytes = byteLengthOfSlice(code, init)
            if (bytes >= thresholdBytes) {
              hits.push({ kind: 'const', label: `${declKind} ${id.name}`, bytes })
            }
          } else if (unwrapped.type === 'CallExpression') {
            const callArgs = Array.isArray(unwrapped.arguments)
              ? (unwrapped.arguments as AstLikeNode[])
              : []
            if (callArgs.length === 1 && isInlineDataExpr(callArgs[0]!)) {
              const bytes = byteLengthOfSlice(code, callArgs[0]!)
              if (bytes >= thresholdBytes) {
                hits.push({ kind: 'const', label: `${declKind} ${id.name}`, bytes })
              }
            }
          }
        }
      }
      continue
    }

    if (stmt.type === 'ExpressionStatement' && stmt.expression) {
      const expr = unwrapParens(stmt.expression as AstLikeNode)
      if (expr.type === 'CallExpression') {
        collectCallExprPropHits(expr, code, thresholdBytes, hits)
      } else if (expr.type === 'AssignmentExpression' && expr.right) {
        const right = unwrapParens(expr.right as AstLikeNode)
        if (right.type === 'CallExpression') {
          collectCallExprPropHits(right, code, thresholdBytes, hits)
        }
      }
    }
  }
}

export function analyzeBuildInlineData(params: {
  emittedScriptMap: ReadonlyMap<string, string>
  actualScriptByLogical: ReadonlyMap<string, string>
  compiledList: readonly CachedPageCompilation[]
  thresholdBytes?: number
  assetsDir?: string
}): BuildInlineDataAnalysis {
  const {
    emittedScriptMap,
    actualScriptByLogical,
    compiledList,
    thresholdBytes = DEFAULT_INLINE_DATA_WARN_BYTES,
  } = params
  const layout = createLayoutAssetPaths(params.assetsDir)

  const largeChunks: LargeInlineDataChunkReport[] = []
  for (const [fileName, code] of emittedScriptMap) {
    if (!isBusinessDataChunk(fileName, layout)) continue
    const totalBytes = Buffer.byteLength(code, 'utf-8')
    if (totalBytes < thresholdBytes) continue

    const parsed = parseSync(fileName, code, {
      lang: 'ts',
      sourceType: 'module',
      preserveParens: false,
    })
    if (parsed.errors.length > 0) continue

    const sources: InlineDataSourceHit[] = []
    scanStatements(parsed.program.body as unknown as AstLikeNode[], code, thresholdBytes, sources)
    if (sources.length > 0) {
      sources.sort((a, b) => b.bytes - a.bytes)
      largeChunks.push({ fileName, totalBytes, sources })
    }
  }
  largeChunks.sort((a, b) => b.totalBytes - a.totalBytes)

  const variantsByBase = new Map<string, Set<string>>()
  for (const compiled of compiledList) {
    for (const script of compiled.result.scripts) {
      if (
        !script.fileName.startsWith(DEFAULT_LAYOUT_PATHS.jsComponentsPrefix) ||
        script.code.trim().length === 0
      ) {
        continue
      }
      const base = layout.toOutputPath(script.baseFileName ?? script.fileName)
      const emitted = actualScriptByLogical.get(script.fileName) ?? script.fileName
      if (!emittedScriptMap.has(emitted)) continue
      let set = variantsByBase.get(base)
      if (!set) {
        set = new Set()
        variantsByBase.set(base, set)
      }
      set.add(emitted)
    }
  }

  const duplicateVariants: DuplicateVariantReport[] = []
  for (const [baseFileName, fileSet] of variantsByBase) {
    if (fileSet.size < 2) continue
    const variants = [...fileSet].sort().map((fileName) => ({
      fileName,
      bytes: Buffer.byteLength(emittedScriptMap.get(fileName) ?? '', 'utf-8'),
    }))
    const totalBytes = variants.reduce((sum, item) => sum + item.bytes, 0)
    if (totalBytes >= thresholdBytes) {
      duplicateVariants.push({ baseFileName, variants, totalBytes })
    }
  }
  duplicateVariants.sort((a, b) => b.totalBytes - a.totalBytes)

  return { largeChunks, duplicateVariants }
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function formatInlineDataWarningMessage(analysis: BuildInlineDataAnalysis): string | null {
  if (analysis.largeChunks.length === 0 && analysis.duplicateVariants.length === 0) {
    return null
  }

  const lines: string[] = [
    '[vite-plugin-vue-static] Large client-side inline data detected in build output:',
  ]
  for (const chunk of analysis.largeChunks) {
    const details = chunk.sources.map((s) => `${s.label} (${formatKb(s.bytes)})`).join(', ')
    lines.push(`  - ${chunk.fileName} (${formatKb(chunk.totalBytes)}): ${details}`)
  }
  for (const dup of analysis.duplicateVariants) {
    const names = dup.variants.map((v) => `${v.fileName} (${formatKb(v.bytes)})`).join(', ')
    lines.push(
      `  - Duplicate component variants for ${dup.baseFileName} (${dup.variants.length} files, ${formatKb(dup.totalBytes)} total): ${names}`,
    )
  }
  lines.push(
    '  Tip: Move large search indexes or full datasets into a static JSON endpoint (e.g. `src/pages/search-index.json.ts` or the plugin `files` option) and load it asynchronously via `fetch()` on demand.',
  )
  return lines.join('\n')
}

export function reportBuildInlineDataWarnings(params: {
  emittedScriptMap: ReadonlyMap<string, string>
  actualScriptByLogical: ReadonlyMap<string, string>
  compiledList: readonly CachedPageCompilation[]
  resolvedConfig: ResolvedConfig
  thresholdBytes?: number
  chunkImportsByFile?: ReadonlyMap<string, readonly string[]>
  localModuleByFile?: ReadonlyMap<string, string>
  pluginOptions?: VueStaticPluginOptions
}): void {
  const severity = resolveDiagnosticSeverity('LARGE_INLINE_DATA', 'warn', params.pluginOptions)
  if (severity !== 'off') {
    const analysis = analyzeBuildInlineData({
      ...params,
      assetsDir: params.resolvedConfig.build?.assetsDir,
    })
    const message = formatInlineDataWarningMessage(analysis)
    if (message) {
      const targetFile =
        analysis.largeChunks[0]?.fileName ?? analysis.duplicateVariants[0]?.baseFileName ?? 'dist'
      const diag = enrichCompileDiagnostic({
        code: 'LARGE_INLINE_DATA',
        severity,
        file: targetFile,
        message,
      })
      params.pluginOptions?.onDiagnostic?.(diag)
      if (severity === 'error') throw new VueStaticCompileError(diag)
      params.resolvedConfig.logger.warn(message)
    }
  }
  reportSideEffectVendorWarnings({
    emittedScriptMap: params.emittedScriptMap,
    resolvedConfig: params.resolvedConfig,
    chunkImportsByFile: params.chunkImportsByFile,
    localModuleByFile: params.localModuleByFile,
    actualScriptByLogical: params.actualScriptByLogical,
    pluginOptions: params.pluginOptions,
  })
}
