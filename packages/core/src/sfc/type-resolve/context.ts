import {
  babelParse,
  invalidateTypeCache,
  resolveTypeElements,
  type SimpleTypeResolveContext,
  type SimpleTypeResolveOptions,
} from '@vue/compiler-sfc'
import { VueStaticCompileError, type StaticDataResolver } from '../../types.js'
import { offsetToLineCol } from '../../utils/ast.js'
import { applyPatches } from '../../utils/expr.js'
import { toCamelCase } from '../../utils/html.js'
import { posixDirname, posixRelative } from '../../utils/path.js'
import { buildBabelGenericTypeAliases } from './generics.js'

export type BabelStatement = SimpleTypeResolveContext['ast'][number]
export type BabelTypeNode = Parameters<typeof resolveTypeElements>[1]
export type MacroKind = 'defineProps' | 'defineEmits'

export interface FoundMacroCall {
  macro: MacroKind
  typeNode: BabelTypeNode
  callStart: number
  defaultedPropNames: Set<string>
}

const TS_OR_JS_EXT_RE = /\.[cm]?[tj]sx?$/i
const WIN_DRIVE_RE = /^([A-Za-z]):\//

export function toPosixPath(filePath: string): string {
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

function extractBabelPatternKeyName(key: {
  type: string
  name?: string
  value?: unknown
}): string | null {
  if (key.type === 'Identifier' && typeof key.name === 'string') return key.name
  if (
    (key.type === 'StringLiteral' || key.type === 'NumericLiteral' || key.type === 'Literal') &&
    (typeof key.value === 'string' || typeof key.value === 'number')
  ) {
    return String(key.value)
  }
  return null
}

function extractDestructuredDefaultsFromDeclarator(
  stmt: BabelStatement,
  defaulted: Set<string>,
): void {
  if (stmt.type !== 'VariableDeclaration' || stmt.declarations.length !== 1) return
  const id = stmt.declarations[0]?.id
  if (!id || id.type !== 'ObjectPattern') return
  for (const prop of id.properties) {
    if (prop.type === 'RestElement') continue
    if (prop.computed) continue
    if (prop.value.type !== 'AssignmentPattern') continue
    const propName = extractBabelPatternKeyName(
      prop.key as { type: string; name?: string; value?: unknown },
    )
    if (!propName) continue
    defaulted.add(propName)
    defaulted.add(toCamelCase(propName))
  }
}

export function getFirstMacroTypeParam(stmt: BabelStatement): FoundMacroCall | null {
  const call =
    stmt.type === 'ExpressionStatement' && stmt.expression.type === 'CallExpression'
      ? stmt.expression
      : stmt.type === 'VariableDeclaration' &&
          stmt.declarations.length === 1 &&
          stmt.declarations[0]?.init?.type === 'CallExpression'
        ? stmt.declarations[0].init
        : null
  if (!call || call.callee.type !== 'Identifier') return null
  const name = call.callee.name
  if (name !== 'defineProps' && name !== 'defineEmits') return null
  const typeParams = call.typeParameters
  const firstParam =
    typeParams?.type === 'TSTypeParameterInstantiation' ? typeParams.params[0] : undefined
  if (!firstParam) return null
  const defaultedPropNames = new Set<string>()
  if (name === 'defineProps') {
    extractDestructuredDefaultsFromDeclarator(stmt, defaultedPropNames)
  }
  return {
    macro: name,
    typeNode: firstParam,
    callStart: typeof call.start === 'number' ? call.start : 0,
    defaultedPropNames,
  }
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

export interface TypeResolveSessionInput {
  filePath: string
  scriptContent: string
  scriptLineOffset: number
  scriptGeneric?: string
  resolver?: StaticDataResolver | null
}

export interface TypeResolveSessionHandle {
  body: BabelStatement[]
  propsMacro: FoundMacroCall | null
  emitsMacro: FoundMacroCall | null
  ctx: SimpleTypeResolveContext
  runMacro<T>(macro: MacroKind, callStart: number, fn: () => T): T
  getTypeDependencies(): string[]
}

export function withMacroTypeResolveSession<R>(
  input: TypeResolveSessionInput,
  execute: (session: TypeResolveSessionHandle) => R,
): R | null {
  const { filePath, scriptContent, scriptLineOffset, scriptGeneric, resolver } = input
  const parsed = babelParse(scriptContent, {
    sourceType: 'module',
    plugins: ['typescript'],
  })
  const body = parsed.program.body

  let propsMacro: FoundMacroCall | null = null
  let emitsMacro: FoundMacroCall | null = null
  for (const stmt of body) {
    const found = getFirstMacroTypeParam(stmt)
    if (!found) continue
    if (found.macro === 'defineProps') propsMacro = found
    else emitsMacro = found
  }

  if (!propsMacro && !emitsMacro) return null

  const normalizedFilename = toPosixPath(filePath)
  const normalizedToOriginal = new Map<string, string>([[normalizedFilename, filePath]])
  const fileContentCache = new Map<string, string | null>()

  const resolveSpecifierToRelative = (
    specifier: string,
    importerOriginal: string,
    importerPosix: string,
  ): string | null => {
    if (!resolver) return null
    const resolved =
      resolver.resolveTypeImport?.(specifier, importerOriginal) ??
      resolver.resolveImport(specifier, importerOriginal)
    if (!resolved) return null
    const resolvedPosix = toPosixPath(resolved)
    normalizedToOriginal.set(resolvedPosix, resolved)
    return toRelativePosixSpecifier(importerPosix, resolvedPosix)
  }

  for (const sourceNode of collectModuleSourceNodes(body)) {
    const rewritten = resolveSpecifierToRelative(sourceNode.value, filePath, normalizedFilename)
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
      const fileAst = babelParse(rawCode, { sourceType: 'module', plugins: ['typescript'] })
      const edits: Array<{ start: number; end: number; replacement: string }> = []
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
      return applyPatches(rawCode, edits)
    } catch {
      return rawCode
    }
  }

  const useBackslashFallback = filePath.includes('\\')
  const toFallbackOriginalPath = (rawFile: string): string =>
    useBackslashFallback ? rawFile.replace(/\//g, '\\') : rawFile

  const tryReadSingleFile = (candidate: string, key: string): boolean => {
    try {
      const raw = resolver!.readFile(candidate)
      fileContentCache.set(key, maybeRewriteTypeFileImports(raw, candidate, key))
      normalizedToOriginal.set(key, candidate)
      return true
    } catch {
      return false
    }
  }

  const tryReadAndCache = (fileToRead: string, key: string): boolean => {
    const jsMatch = /\.([mc])?js$/i.exec(fileToRead)
    if (jsMatch) {
      const stem = fileToRead.slice(0, -jsMatch[0].length)
      const prefix = jsMatch[1] ?? ''
      if (tryReadSingleFile(`${stem}.d.${prefix}ts`, key)) return true
      if (prefix && tryReadSingleFile(`${stem}.d.ts`, key)) return true
    }
    return tryReadSingleFile(fileToRead, key)
  }

  const fsAdapter: NonNullable<SimpleTypeResolveOptions['fs']> = {
    fileExists(rawFile: string): boolean {
      if (!resolver) return false
      const key = toPosixPath(rawFile)
      if (fileContentCache.has(key)) return fileContentCache.get(key) !== null
      const original = normalizedToOriginal.get(key) ?? toFallbackOriginalPath(rawFile)
      if (tryReadAndCache(original, key) || (original !== key && tryReadAndCache(key, key))) {
        return true
      }
      fileContentCache.set(key, null)
      return false
    },
    readFile(rawFile: string): string | undefined {
      if (!resolver) return undefined
      const key = toPosixPath(rawFile)
      if (!fileContentCache.has(key)) fsAdapter.fileExists(rawFile)
      return fileContentCache.get(key) ?? undefined
    },
  }

  const throwLocalMacroError = (macro: MacroKind, rawMsg: string, offset: number): never => {
    const pos = offsetToLineCol(scriptContent, offset)
    throw new VueStaticCompileError({
      code: macro === 'defineProps' ? 'INVALID_DEFINE_PROPS' : 'INVALID_DEFINE_EMITS',
      message: buildErrorMessage(macro, rawMsg, filePath, false, Boolean(resolver)),
      file: filePath,
      line: scriptLineOffset + pos.line,
      column: pos.column,
    })
  }

  let activeMacro: MacroKind = 'defineProps'
  let activeCallStart = 0
  const deps = new Set<string>()
  const propsType = propsMacro?.typeNode
  const genericAliases = buildBabelGenericTypeAliases(
    scriptGeneric,
    propsType?.type === 'TSTypeReference' && propsType.typeName.type === 'Identifier'
      ? propsType.typeName.name
      : undefined,
  )
  const ast = genericAliases.length > 0 ? [...body, ...genericAliases] : body
  const ctx: SimpleTypeResolveContext = {
    filename: normalizedFilename,
    source: scriptContent,
    ast,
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
    getString: (node) =>
      typeof node.start === 'number' && typeof node.end === 'number'
        ? scriptContent.slice(node.start, node.end)
        : '',
    error(msg, node, scope) {
      if (scope && toPosixPath(scope.filename) !== normalizedFilename) {
        const depFile = normalizedToOriginal.get(toPosixPath(scope.filename)) ?? scope.filename
        const pos = offsetToLineCol(scope.source, typeof node.start === 'number' ? node.start : 0)
        throw new VueStaticCompileError({
          code: activeMacro === 'defineProps' ? 'INVALID_DEFINE_PROPS' : 'INVALID_DEFINE_EMITS',
          message: buildErrorMessage(activeMacro, msg, filePath, true, Boolean(resolver)),
          file: depFile,
          line: pos.line,
          column: pos.column,
        })
      }
      return throwLocalMacroError(
        activeMacro,
        msg,
        typeof node.start === 'number' ? node.start : activeCallStart,
      )
    },
  }

  try {
    return execute({
      body,
      propsMacro,
      emitsMacro,
      ctx,
      runMacro<T>(macro: MacroKind, callStart: number, fn: () => T): T {
        activeMacro = macro
        activeCallStart = callStart
        try {
          return fn()
        } catch (err) {
          if (err instanceof VueStaticCompileError) throw err
          return throwLocalMacroError(
            macro,
            err instanceof Error ? err.message : String(err),
            callStart,
          )
        }
      },
      getTypeDependencies(): string[] {
        return [...deps].map(
          (depPosix) => normalizedToOriginal.get(depPosix) ?? toFallbackOriginalPath(depPosix),
        )
      },
    })
  } finally {
    for (const depPosix of deps) invalidateTypeCache(depPosix)
  }
}
