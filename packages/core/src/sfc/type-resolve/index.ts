import {
  babelParse,
  extractRuntimeEmits,
  invalidateTypeCache,
  resolveTypeElements,
  type SimpleTypeResolveContext,
  type SimpleTypeResolveOptions,
} from '@vue/compiler-sfc'
import { VueStaticCompileError, type StaticDataResolver } from '../../types.js'
import { offsetToLineCol } from '../../utils/ast.js'
import { posixDirname, posixRelative } from '../../utils/path.js'
import type { ParsedSfc } from '../parse.js'

type BabelStatement = SimpleTypeResolveContext['ast'][number]
type BabelTypeNode = Parameters<typeof resolveTypeElements>[1]
type MacroKind = 'defineProps' | 'defineEmits'

export interface ResolvedMacroTypes {
  propNames: string[]
  emitEvents: string[]
  typeDependencies: string[]
}

interface TextEdit {
  start: number
  end: number
  replacement: string
}

const TS_OR_JS_EXT_RE = /\.[cm]?[tj]sx?$/i
const WIN_DRIVE_RE = /^([A-Za-z]):\//

function toPosixPath(filePath: string): string {
  return filePath.replace(/\\/g, '/')
}

function getPathRootKind(posixPath: string): string {
  const drive = WIN_DRIVE_RE.exec(posixPath)
  if (drive) return `${drive[1]!.toLowerCase()}:/`
  return posixPath.startsWith('/') ? '/' : ''
}

function toRelativePosixSpecifier(fromPosix: string, toPosix: string): string | null {
  if (getPathRootKind(fromPosix) !== getPathRootKind(toPosix)) return null
  const rel = posixRelative(posixDirname(fromPosix), toPosix)
  if (!rel) return null
  return rel.startsWith('.') ? rel : `./${rel}`
}

function getFirstMacroTypeParam(stmt: BabelStatement): {
  macro: MacroKind
  typeNode: BabelTypeNode
  callStart: number
} | null {
  let call: Extract<BabelStatement, { type: 'ExpressionStatement' }>['expression'] | null = null
  if (stmt.type === 'ExpressionStatement' && stmt.expression.type === 'CallExpression') {
    call = stmt.expression
  } else if (
    stmt.type === 'VariableDeclaration' &&
    stmt.declarations.length === 1 &&
    stmt.declarations[0]?.init?.type === 'CallExpression'
  ) {
    call = stmt.declarations[0].init
  }

  if (!call || call.type !== 'CallExpression' || call.callee.type !== 'Identifier') return null
  const name = call.callee.name
  if (name !== 'defineProps' && name !== 'defineEmits') return null

  const typeParams = call.typeParameters
  if (!typeParams || typeParams.type !== 'TSTypeParameterInstantiation') return null
  const firstParam = typeParams.params[0]
  if (!firstParam) return null

  return {
    macro: name,
    typeNode: firstParam,
    callStart: typeof call.start === 'number' ? call.start : 0,
  }
}

function applyTextEdits(source: string, edits: TextEdit[]): string {
  if (edits.length === 0) return source
  let output = source
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    output = `${output.slice(0, edit.start)}${edit.replacement}${output.slice(edit.end)}`
  }
  return output
}

function collectModuleSourceNodes(
  body: readonly BabelStatement[],
): Array<{ value: string; start?: number | null; end?: number | null }> {
  const sources: Array<{ value: string; start?: number | null; end?: number | null }> = []
  for (const stmt of body) {
    if (stmt.type === 'ImportDeclaration' || stmt.type === 'ExportAllDeclaration') {
      sources.push(stmt.source)
    } else if (stmt.type === 'ExportNamedDeclaration' && stmt.source) {
      sources.push(stmt.source)
    }
  }
  return sources
}

function buildErrorMessage(
  macro: MacroKind,
  rawMsg: string,
  sfcFilePath: string,
  inExternalScope: boolean,
  hasResolver: boolean,
): string {
  const prefix = inExternalScope
    ? `Failed to resolve type argument for \`${macro}<...>()\` (referenced from ${sfcFilePath}): `
    : `Failed to resolve type argument for \`${macro}<...>()\`: `
  const resolverHint =
    !hasResolver && /resolve import source|No fs option|non-relative sources/i.test(rawMsg)
      ? ' Pass a `StaticDataResolver` (e.g. via `compilePage()` or `compileFile()`) to resolve imported type definitions.'
      : ''
  return `${prefix}${rawMsg}${resolverHint}`
}

export function resolveMacroTypes(
  sfc: ParsedSfc,
  resolver?: StaticDataResolver | null,
): ResolvedMacroTypes {
  const empty: ResolvedMacroTypes = { propNames: [], emitEvents: [], typeDependencies: [] }
  if (sfc.scriptContent === null) return empty

  const scriptContent = sfc.scriptContent
  const parsed = babelParse(scriptContent, {
    sourceType: 'module',
    plugins: ['typescript'],
  })
  const body = parsed.program.body

  let propsMacro: { typeNode: BabelTypeNode; callStart: number } | null = null
  let emitsMacro: { typeNode: BabelTypeNode; callStart: number } | null = null
  for (const stmt of body) {
    const found = getFirstMacroTypeParam(stmt)
    if (!found) continue
    if (found.macro === 'defineProps') {
      propsMacro = { typeNode: found.typeNode, callStart: found.callStart }
    } else {
      emitsMacro = { typeNode: found.typeNode, callStart: found.callStart }
    }
  }

  if (!propsMacro && !emitsMacro) return empty

  const normalizedFilename = toPosixPath(sfc.filePath)
  const normalizedToOriginal = new Map<string, string>([[normalizedFilename, sfc.filePath]])
  const fileContentCache = new Map<string, string | null>()

  const resolveSpecifierToRelative = (
    specifier: string,
    importerOriginal: string,
    importerPosix: string,
  ): string | null => {
    if (!resolver) return null
    const resolved = resolver.resolveImport(specifier, importerOriginal)
    if (!resolved) return null
    const resolvedPosix = toPosixPath(resolved)
    normalizedToOriginal.set(resolvedPosix, resolved)
    return toRelativePosixSpecifier(importerPosix, resolvedPosix)
  }

  for (const sourceNode of collectModuleSourceNodes(body)) {
    const rewritten = resolveSpecifierToRelative(sourceNode.value, sfc.filePath, normalizedFilename)
    if (rewritten) sourceNode.value = rewritten
  }

  const maybeRewriteTypeFileImports = (
    rawCode: string,
    fileOriginal: string,
    filePosix: string,
  ): string => {
    if (!resolver || !TS_OR_JS_EXT_RE.test(filePosix)) return rawCode
    if (!/\b(?:import|export)\b/.test(rawCode)) return rawCode
    try {
      const fileAst = babelParse(rawCode, {
        sourceType: 'module',
        plugins: ['typescript'],
      })
      const edits: TextEdit[] = []
      for (const srcNode of collectModuleSourceNodes(fileAst.program.body)) {
        const rel = resolveSpecifierToRelative(srcNode.value, fileOriginal, filePosix)
        if (
          rel &&
          rel !== srcNode.value &&
          typeof srcNode.start === 'number' &&
          typeof srcNode.end === 'number'
        ) {
          edits.push({ start: srcNode.start, end: srcNode.end, replacement: JSON.stringify(rel) })
        }
      }
      return applyTextEdits(rawCode, edits)
    } catch {
      return rawCode
    }
  }

  const useBackslashFallback = sfc.filePath.includes('\\')
  const toFallbackOriginalPath = (rawFile: string): string =>
    useBackslashFallback ? rawFile.replace(/\//g, '\\') : rawFile

  const fsAdapter: NonNullable<SimpleTypeResolveOptions['fs']> = {
    fileExists(rawFile: string): boolean {
      if (!resolver) return false
      const key = toPosixPath(rawFile)
      if (fileContentCache.has(key)) return fileContentCache.get(key) !== null
      const original = normalizedToOriginal.get(key) ?? toFallbackOriginalPath(rawFile)
      try {
        const raw = resolver.readFile(original)
        fileContentCache.set(key, maybeRewriteTypeFileImports(raw, original, key))
        normalizedToOriginal.set(key, original)
        return true
      } catch {
        if (original !== key) {
          try {
            const raw = resolver.readFile(key)
            fileContentCache.set(key, maybeRewriteTypeFileImports(raw, key, key))
            normalizedToOriginal.set(key, key)
            return true
          } catch {
            // Fall through to cache miss.
          }
        }
        fileContentCache.set(key, null)
        return false
      }
    },
    readFile(rawFile: string): string | undefined {
      if (!resolver) return undefined
      const key = toPosixPath(rawFile)
      if (!fileContentCache.has(key)) {
        fsAdapter.fileExists(rawFile)
      }
      return fileContentCache.get(key) ?? undefined
    },
  }

  let activeMacro: MacroKind = 'defineProps'
  let activeCallStart = 0

  const deps = new Set<string>()
  const ctx: SimpleTypeResolveContext = {
    filename: normalizedFilename,
    source: scriptContent,
    ast: body,
    options: { fs: fsAdapter },
    deps,
    propsTypeDecl: propsMacro?.typeNode,
    propsRuntimeDefaults: undefined,
    propsDestructuredBindings: Object.create(
      null,
    ) as SimpleTypeResolveContext['propsDestructuredBindings'],
    emitsTypeDecl: emitsMacro?.typeNode,
    isCE: false,
    helper: (key) => key,
    warn() {},
    getString(node) {
      if (typeof node.start === 'number' && typeof node.end === 'number') {
        return scriptContent.slice(node.start, node.end)
      }
      return ''
    },
    error(msg, node, scope) {
      const code = activeMacro === 'defineProps' ? 'INVALID_DEFINE_PROPS' : 'INVALID_DEFINE_EMITS'
      const inExternalScope = Boolean(scope && toPosixPath(scope.filename) !== normalizedFilename)
      const message = buildErrorMessage(
        activeMacro,
        msg,
        sfc.filePath,
        inExternalScope,
        Boolean(resolver),
      )

      if (inExternalScope && scope) {
        const depPosix = toPosixPath(scope.filename)
        const depFile = normalizedToOriginal.get(depPosix) ?? scope.filename
        const pos = offsetToLineCol(scope.source, typeof node.start === 'number' ? node.start : 0)
        throw new VueStaticCompileError({
          code,
          message,
          file: depFile,
          line: pos.line,
          column: pos.column,
        })
      }

      const start = typeof node.start === 'number' ? node.start : activeCallStart
      const pos = offsetToLineCol(scriptContent, start)
      throw new VueStaticCompileError({
        code,
        message,
        file: sfc.filePath,
        line: sfc.scriptLineOffset + pos.line,
        column: pos.column,
      })
    },
  }

  const rethrowAsMacroError = (err: unknown, macro: MacroKind, callStart: number): never => {
    if (err instanceof VueStaticCompileError) throw err
    const pos = offsetToLineCol(scriptContent, callStart)
    throw new VueStaticCompileError({
      code: macro === 'defineProps' ? 'INVALID_DEFINE_PROPS' : 'INVALID_DEFINE_EMITS',
      message: buildErrorMessage(
        macro,
        err instanceof Error ? err.message : String(err),
        sfc.filePath,
        false,
        Boolean(resolver),
      ),
      file: sfc.filePath,
      line: sfc.scriptLineOffset + pos.line,
      column: pos.column,
    })
  }

  try {
    const propNames: string[] = []
    if (propsMacro) {
      activeMacro = 'defineProps'
      activeCallStart = propsMacro.callStart
      try {
        const resolvedProps = resolveTypeElements(ctx, propsMacro.typeNode)
        for (const name of Object.keys(resolvedProps.props)) {
          propNames.push(name)
        }
      } catch (err) {
        rethrowAsMacroError(err, 'defineProps', propsMacro.callStart)
      }
    }

    const emitEvents: string[] = []
    if (emitsMacro) {
      activeMacro = 'defineEmits'
      activeCallStart = emitsMacro.callStart
      ctx.emitsTypeDecl = emitsMacro.typeNode
      try {
        for (const evt of extractRuntimeEmits(ctx)) {
          if (!emitEvents.includes(evt)) emitEvents.push(evt)
        }
      } catch (err) {
        rethrowAsMacroError(err, 'defineEmits', emitsMacro.callStart)
      }
    }

    const typeDependencies: string[] = []
    for (const depPosix of deps) {
      typeDependencies.push(normalizedToOriginal.get(depPosix) ?? toFallbackOriginalPath(depPosix))
    }

    return { propNames, emitEvents, typeDependencies }
  } finally {
    for (const depPosix of deps) {
      invalidateTypeCache(depPosix)
    }
  }
}
