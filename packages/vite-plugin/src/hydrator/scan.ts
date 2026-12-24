import path from 'node:path'
import { parseSync } from 'vite'
import {
  asAstNode,
  collectTopLevelConsts,
  evalStaticExpr,
  isStaticObject,
  unwrapExpr,
  type AstNode,
  type EvalResult,
  type StaticValue,
} from './static-eval.js'

const VALID_HTML_ATTR_NAME_RE = /^[a-zA-Z_:][-a-zA-Z0-9_:.]*$/
const STORE_PACKAGE_RE =
  /^(?:@vue-static-template\/use(?:\/.*)?|.*\/@vue-static-template\/use\.js)$/

export interface ScannedStoreDefinition {
  id: string
  storage: 'local' | 'session'
  key: string
  htmlAttrs: ReadonlyArray<readonly [stateKey: string, attrName: string]>
  /** Exported names bound to this store, or `null` when unexported / side-effect. */
  exportedNames: readonly string[] | null
}

export interface ScannedModuleImport {
  specifier: string
  isSideEffectOnly: boolean
  hasNamespace: boolean
  hasDefault: boolean
  named: ReadonlyArray<string>
}

export interface ScannedModuleReExport {
  specifier: string
  exportAll: boolean
  namespaceExportName: string | null
  named: ReadonlyArray<{ exportName: string; importedName: string }>
}

export interface ScannedStoreModule {
  stores: readonly ScannedStoreDefinition[]
  imports: readonly ScannedModuleImport[]
  reExports: readonly ScannedModuleReExport[]
}

export function isStorePackageSpecifier(specifier: string): boolean {
  const clean = specifier.split(/[?#]/)[0] ?? specifier
  return STORE_PACKAGE_RE.test(clean)
}

export function isValidHtmlAttrName(name: string): boolean {
  return VALID_HTML_ATTR_NAME_RE.test(name)
}

function getLangForFile(filePath: string): 'ts' | 'tsx' | 'js' | 'jsx' {
  const ext = path.extname(filePath.split('?')[0] ?? filePath).toLowerCase()
  if (ext === '.tsx') return 'tsx'
  if (ext === '.jsx') return 'jsx'
  if (ext.includes('ts')) return 'ts'
  return 'js'
}

function isDefineStoreCallee(
  rawCallee: unknown,
  directCallees: ReadonlySet<string>,
  namespaceCallees: ReadonlySet<string>,
): boolean {
  const callee = unwrapExpr(rawCallee)
  if (!callee) return false
  if (callee.type === 'Identifier' && typeof callee.name === 'string') {
    return directCallees.has(callee.name)
  }
  if (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    asAstNode(callee.object)?.type === 'Identifier' &&
    asAstNode(callee.property)?.type === 'Identifier'
  ) {
    const objName = (asAstNode(callee.object) as { name?: unknown }).name
    const propName = (asAstNode(callee.property) as { name?: unknown }).name
    return (
      typeof objName === 'string' && namespaceCallees.has(objName) && propName === 'defineStore'
    )
  }
  return false
}

function toStaticStringSet(val: EvalResult | undefined): Set<string> | null {
  if (!Array.isArray(val)) return null
  const out = new Set<string>()
  for (const item of val) {
    if (typeof item !== 'string') return null
    out.add(item)
  }
  return out
}

function extractStoreFromCall(
  call: AstNode,
  consts: ReadonlyMap<string, StaticValue>,
  exportedNames: readonly string[] | null,
): ScannedStoreDefinition | null {
  const args = Array.isArray(call.arguments) ? call.arguments : []
  if (args.length < 3) return null
  const idVal = evalStaticExpr(args[0], consts)
  if (typeof idVal !== 'string' || idVal.length === 0) return null

  const optsEval = evalStaticExpr(args[2], consts)
  if (!isStaticObject(optsEval)) return null

  // Custom serializer may not emit JSON -> safely skip head hydration.
  if ('serializer' in optsEval && optsEval.serializer !== undefined) return null

  let storage: 'local' | 'session' = 'local'
  if ('persist' in optsEval) {
    const persistVal = optsEval.persist
    if (persistVal === false) return null
    if (persistVal === undefined || persistVal === 'local') storage = 'local'
    else if (persistVal === 'session') storage = 'session'
    else return null
  }

  let key = `vst:store:${idVal}`
  if ('key' in optsEval && optsEval.key !== undefined) {
    if (typeof optsEval.key === 'string' && optsEval.key.length > 0) key = optsEval.key
    else return null
  }

  const rawHtmlAttrs = optsEval.htmlAttrs
  if (!rawHtmlAttrs || !isStaticObject(rawHtmlAttrs)) return null

  let pickSet: Set<string> | null = null
  if ('pick' in optsEval && optsEval.pick !== undefined) {
    pickSet = toStaticStringSet(optsEval.pick)
    if (!pickSet) return null
  }
  let omitSet: Set<string> | null = null
  if ('omit' in optsEval && optsEval.omit !== undefined) {
    omitSet = toStaticStringSet(optsEval.omit)
    if (!omitSet) return null
  }
  const htmlAttrs: Array<readonly [string, string]> = []
  for (const [stateKey, attrVal] of Object.entries(rawHtmlAttrs)) {
    if (typeof attrVal !== 'string' || !isValidHtmlAttrName(attrVal)) continue
    if (pickSet && !pickSet.has(stateKey)) continue
    if (omitSet && omitSet.has(stateKey)) continue
    htmlAttrs.push([stateKey, attrVal])
  }
  if (htmlAttrs.length === 0) return null

  return { id: idVal, storage, key, htmlAttrs, exportedNames }
}

function walkNestedStoreCalls(
  node: AstNode,
  directCallees: ReadonlySet<string>,
  namespaceCallees: ReadonlySet<string>,
  consts: ReadonlyMap<string, StaticValue>,
  seenCalls: Set<AstNode>,
  stores: ScannedStoreDefinition[],
): void {
  if (node.type === 'CallExpression' && !seenCalls.has(node)) {
    if (isDefineStoreCallee(node.callee, directCallees, namespaceCallees)) {
      seenCalls.add(node)
      const def = extractStoreFromCall(node, consts, null)
      if (def) stores.push(def)
    }
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === 'type' || key === 'start' || key === 'end' || key === 'loc') continue
    if (Array.isArray(value)) {
      for (const item of value) {
        const child = asAstNode(item)
        if (child) {
          walkNestedStoreCalls(child, directCallees, namespaceCallees, consts, seenCalls, stores)
        }
      }
    } else {
      const child = asAstNode(value)
      if (child) {
        walkNestedStoreCalls(child, directCallees, namespaceCallees, consts, seenCalls, stores)
      }
    }
  }
}

function collectStoresFromProgram(
  body: readonly AstNode[],
  directCallees: ReadonlySet<string>,
  namespaceCallees: ReadonlySet<string>,
  localExportNames: ReadonlyMap<string, readonly string[]>,
): ScannedStoreDefinition[] {
  const consts = collectTopLevelConsts(body)
  const stores: ScannedStoreDefinition[] = []
  const seenCalls = new Set<AstNode>()

  for (const rawStmt of body) {
    if (rawStmt.type === 'ExportDefaultDeclaration') {
      const decl = unwrapExpr(rawStmt.declaration)
      if (
        decl?.type === 'CallExpression' &&
        isDefineStoreCallee(decl.callee, directCallees, namespaceCallees)
      ) {
        seenCalls.add(decl)
        const def = extractStoreFromCall(decl, consts, ['default'])
        if (def) stores.push(def)
      }
      walkNestedStoreCalls(rawStmt, directCallees, namespaceCallees, consts, seenCalls, stores)
      continue
    }

    const stmt =
      rawStmt.type === 'ExportNamedDeclaration' && rawStmt.declaration
        ? asAstNode(rawStmt.declaration)
        : rawStmt
    if (stmt?.type === 'VariableDeclaration' && Array.isArray(stmt.declarations)) {
      for (const rawDecl of stmt.declarations) {
        const decl = asAstNode(rawDecl)
        const id = asAstNode(decl?.id)
        const init = unwrapExpr(decl?.init)
        if (
          id?.type === 'Identifier' &&
          typeof id.name === 'string' &&
          init?.type === 'CallExpression' &&
          isDefineStoreCallee(init.callee, directCallees, namespaceCallees)
        ) {
          seenCalls.add(init)
          const exported = localExportNames.get(id.name) ?? null
          const def = extractStoreFromCall(init, consts, exported)
          if (def) stores.push(def)
        }
      }
    }
    walkNestedStoreCalls(rawStmt, directCallees, namespaceCallees, consts, seenCalls, stores)
  }

  return stores
}

export function scanStoreModule(filePath: string, source: string): ScannedStoreModule {
  const res = parseSync(filePath, source, {
    lang: getLangForFile(filePath),
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    return { stores: [], imports: [], reExports: [] }
  }

  const directCallees = new Set<string>()
  const namespaceCallees = new Set<string>()
  const imports: ScannedModuleImport[] = []

  for (const imp of res.module.staticImports) {
    const specifier = imp.moduleRequest.value
    const isStorePkg = isStorePackageSpecifier(specifier)
    if (imp.entries.length === 0) {
      const trimmed = source.slice(imp.start, imp.end).trimStart()
      if (!/^import\s+type\b/.test(trimmed)) {
        imports.push({
          specifier,
          isSideEffectOnly: true,
          hasNamespace: false,
          hasDefault: false,
          named: [],
        })
      }
      continue
    }

    let hasRuntime = false
    let hasNamespace = false
    let hasDefault = false
    const named: string[] = []
    for (const entry of imp.entries) {
      if (entry.isType) continue
      hasRuntime = true
      if (entry.importName.kind === 'Default') {
        hasDefault = true
      } else if (entry.importName.kind === 'NamespaceObject') {
        hasNamespace = true
        if (isStorePkg) namespaceCallees.add(entry.localName.value)
      } else if (entry.importName.kind === 'Name') {
        const imported = entry.importName.name ?? entry.localName.value
        named.push(imported)
        if (isStorePkg && imported === 'defineStore') directCallees.add(entry.localName.value)
      }
    }
    if (hasRuntime) {
      imports.push({ specifier, isSideEffectOnly: false, hasNamespace, hasDefault, named })
    }
  }

  const localExportNames = new Map<string, string[]>()
  const reExportsBySpec = new Map<
    string,
    {
      exportAll: boolean
      namespaceExportName: string | null
      named: Array<{ exportName: string; importedName: string }>
    }
  >()

  for (const exp of res.module.staticExports) {
    for (const entry of exp.entries) {
      if (entry.isType) continue
      if (entry.moduleRequest) {
        const spec = entry.moduleRequest.value
        let bucket = reExportsBySpec.get(spec)
        if (!bucket) {
          bucket = { exportAll: false, namespaceExportName: null, named: [] }
          reExportsBySpec.set(spec, bucket)
        }
        if (entry.importName.kind === 'AllButDefault') {
          bucket.exportAll = true
        } else if (entry.importName.kind === 'All' && entry.exportName.name) {
          bucket.namespaceExportName = entry.exportName.name
        } else {
          const importedName = entry.importName.name ?? 'default'
          const exportName =
            entry.exportName.kind === 'Default'
              ? 'default'
              : (entry.exportName.name ?? importedName)
          bucket.named.push({ exportName, importedName })
        }
      } else if (entry.localName.kind === 'Name' && entry.localName.name) {
        const exportName =
          entry.exportName.kind === 'Default'
            ? 'default'
            : (entry.exportName.name ?? entry.localName.name)
        const list = localExportNames.get(entry.localName.name)
        if (list) list.push(exportName)
        else localExportNames.set(entry.localName.name, [exportName])
      }
    }
  }

  const reExports: ScannedModuleReExport[] = []
  for (const [specifier, info] of reExportsBySpec) {
    reExports.push({ specifier, ...info })
  }

  // Only deserialize `res.program` when this module actually imports `defineStore` from the store package.
  const stores =
    directCallees.size > 0 || namespaceCallees.size > 0
      ? collectStoresFromProgram(
          res.program.body as unknown as readonly AstNode[],
          directCallees,
          namespaceCallees,
          localExportNames,
        )
      : []

  return { stores, imports, reExports }
}
