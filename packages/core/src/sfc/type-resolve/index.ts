import {
  babelParse,
  extractRuntimeEmits,
  invalidateTypeCache,
  resolveTypeElements,
  type SimpleTypeResolveContext,
  type SimpleTypeResolveOptions,
} from '@vue/compiler-sfc'
import type { Node, Program } from 'oxc-parser'
import { VueStaticCompileError, type StaticDataResolver } from '../../types.js'
import { offsetToLineCol, walkAst } from '../../utils/ast.js'
import { applyPatches } from '../../utils/expr.js'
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
  return {
    macro: name,
    typeNode: firstParam,
    callStart: typeof call.start === 'number' ? call.start : 0,
  }
}

function tryFastResolveSimpleProps(scriptAst: Program): ResolvedMacroTypes | null {
  const importedNames = new Set<string>()
  let propsTypeNode: Node | null = null

  for (const stmt of scriptAst.body) {
    if (stmt.type === 'ImportDeclaration') {
      for (const spec of stmt.specifiers) importedNames.add(spec.local.name)
      continue
    }
    const call =
      stmt.type === 'ExpressionStatement' && stmt.expression.type === 'CallExpression'
        ? stmt.expression
        : stmt.type === 'VariableDeclaration' &&
            stmt.declarations.length === 1 &&
            stmt.declarations[0]?.init?.type === 'CallExpression'
          ? stmt.declarations[0].init
          : null
    if (!call || call.callee.type !== 'Identifier') continue
    const name = call.callee.name
    if (name !== 'defineProps' && name !== 'defineEmits') continue
    const firstParam = call.typeArguments?.params[0] ?? null
    if (!firstParam) continue
    if (name === 'defineEmits' || propsTypeNode !== null) return null
    propsTypeNode = firstParam
  }

  if (!propsTypeNode) return { propNames: [], emitEvents: [], typeDependencies: [] }
  if (propsTypeNode.type !== 'TSTypeLiteral') return null

  const propsMap: Record<string, true> = Object.create(null) as Record<string, true>
  for (const member of propsTypeNode.members) {
    if (member.type !== 'TSPropertySignature' || member.computed) return null
    if (member.key.type === 'Identifier') propsMap[member.key.name] = true
    else if (
      member.key.type === 'Literal' &&
      (typeof member.key.value === 'string' || typeof member.key.value === 'number')
    ) {
      propsMap[String(member.key.value)] = true
    } else return null
  }

  let usesExternalRef = false
  walkAst(propsTypeNode, (node) => {
    if (usesExternalRef) return false
    if (node.type === 'TSImportType') {
      usesExternalRef = true
      return false
    }
    if (node.type === 'TSTypeReference') {
      const rootName =
        node.typeName.type === 'Identifier'
          ? node.typeName.name
          : node.typeName.type === 'TSQualifiedName' && node.typeName.left.type === 'Identifier'
            ? node.typeName.left.name
            : null
      if (!rootName || importedNames.has(rootName)) {
        usesExternalRef = true
        return false
      }
    }
    return undefined
  })
  return usesExternalRef
    ? null
    : { propNames: Object.keys(propsMap), emitEvents: [], typeDependencies: [] }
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
  if (sfc.scriptAst) {
    const fast = tryFastResolveSimpleProps(sfc.scriptAst)
    if (fast) return fast
  }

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

  const useBackslashFallback = sfc.filePath.includes('\\')
  const toFallbackOriginalPath = (rawFile: string): string =>
    useBackslashFallback ? rawFile.replace(/\//g, '\\') : rawFile

  const tryReadAndCache = (fileToRead: string, key: string): boolean => {
    try {
      const raw = resolver!.readFile(fileToRead)
      fileContentCache.set(key, maybeRewriteTypeFileImports(raw, fileToRead, key))
      normalizedToOriginal.set(key, fileToRead)
      return true
    } catch {
      return false
    }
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
      message: buildErrorMessage(macro, rawMsg, sfc.filePath, false, Boolean(resolver)),
      file: sfc.filePath,
      line: sfc.scriptLineOffset + pos.line,
      column: pos.column,
    })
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
          message: buildErrorMessage(activeMacro, msg, sfc.filePath, true, Boolean(resolver)),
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

  const rethrowAsMacroError = (err: unknown, macro: MacroKind, callStart: number): never => {
    if (err instanceof VueStaticCompileError) throw err
    return throwLocalMacroError(macro, err instanceof Error ? err.message : String(err), callStart)
  }

  try {
    let propNames: string[] = []
    if (propsMacro) {
      activeMacro = 'defineProps'
      activeCallStart = propsMacro.callStart
      try {
        propNames = Object.keys(resolveTypeElements(ctx, propsMacro.typeNode).props)
      } catch (err) {
        rethrowAsMacroError(err, 'defineProps', propsMacro.callStart)
      }
    }

    let emitEvents: string[] = []
    if (emitsMacro) {
      activeMacro = 'defineEmits'
      activeCallStart = emitsMacro.callStart
      ctx.emitsTypeDecl = emitsMacro.typeNode
      try {
        emitEvents = [...new Set(extractRuntimeEmits(ctx))]
      } catch (err) {
        rethrowAsMacroError(err, 'defineEmits', emitsMacro.callStart)
      }
    }

    const typeDependencies = [...deps].map(
      (depPosix) => normalizedToOriginal.get(depPosix) ?? toFallbackOriginalPath(depPosix),
    )
    return { propNames, emitEvents, typeDependencies }
  } finally {
    for (const depPosix of deps) invalidateTypeCache(depPosix)
  }
}
