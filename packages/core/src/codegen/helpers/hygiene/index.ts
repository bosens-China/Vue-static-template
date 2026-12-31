import type { HydrateHelperName } from '../props/hydrate.js'
import type { Node } from 'oxc-parser'
import { parseForDirective } from '../../../compiler/fallthrough/html-anchors.js'
import { FRAMEWORK_MACRO_SOURCES, getImportedSpecifierName } from '../../../macros.js'
import { NODE_TYPES, type ParsedSfc, type TemplateChildNode } from '../../../sfc/parse.js'
import {
  collectBindingNames,
  extractFreeIdentifiers,
  isNonReferenceKeyPosition,
  walkRuntimeAst,
} from '../../../utils/ast.js'
import { computedGetterName } from '../../../utils/expr.js'
import { toCamelCase, toEmitCallbackName } from '../../../utils/html.js'
import { extractForPatternBindings, findForDirective } from '../dynamic-for.js'

const JS_RESERVED_AND_GLOBALS = new Set(
  (
    'arguments await break case catch class const continue debugger default delete do else enum ' +
    'export extends false finally for function if implements import in instanceof interface let ' +
    'new null package private protected public return static super switch this throw true try ' +
    'typeof undefined var void while with yield document window globalThis Object Array Map Set ' +
    'WeakMap WeakSet String Number Boolean Math JSON Symbol BigInt Promise Error TypeError ' +
    'ReferenceError RegExp Date console Infinity NaN parseInt parseFloat isNaN isFinite ' +
    'encodeURI encodeURIComponent decodeURI decodeURIComponent'
  ).split(' '),
)

export class IdentifierAllocator {
  private readonly occupied: Set<string>
  private readonly seqCounters = new Map<string, number>()

  constructor(initialOccupied?: Iterable<string>) {
    this.occupied = new Set(JS_RESERVED_AND_GLOBALS)
    if (initialOccupied) {
      for (const name of initialOccupied) {
        if (name) this.occupied.add(name)
      }
    }
  }

  isTaken(name: string): boolean {
    return this.occupied.has(name)
  }

  reserve(name: string): void {
    if (name) this.occupied.add(name)
  }

  reserveAll(names: Iterable<string>): void {
    for (const name of names) {
      if (name) this.occupied.add(name)
    }
  }

  allocate(preferred: string, style: 'suffix' | 'underscore' = 'suffix'): string {
    const clean = preferred.replace(/[^A-Za-z0-9_$]/g, '_') || '__v'
    const base = /^[0-9]/.test(clean) ? `_${clean}` : clean

    if (!this.occupied.has(base)) {
      this.occupied.add(base)
      return base
    }

    if (style === 'underscore') {
      const prefixed = base.startsWith('__') ? base : `__${base}`
      if (!this.occupied.has(prefixed)) {
        this.occupied.add(prefixed)
        return prefixed
      }
      let idx = 2
      let candidate = /\d$/.test(prefixed) ? `${prefixed}_${idx}` : `${prefixed}${idx}`
      while (this.occupied.has(candidate)) {
        idx++
        candidate = /\d$/.test(prefixed) ? `${prefixed}_${idx}` : `${prefixed}${idx}`
      }
      this.occupied.add(candidate)
      return candidate
    }

    const endsWithDigit = /\d$/.test(base)
    let idx = 2
    let candidate = endsWithDigit ? `${base}_${idx}` : `${base}${idx}`
    while (this.occupied.has(candidate)) {
      idx++
      candidate = endsWithDigit ? `${base}_${idx}` : `${base}${idx}`
    }
    this.occupied.add(candidate)
    return candidate
  }

  allocateNumbered(prefix: string): string {
    let next = (this.seqCounters.get(prefix) ?? 0) + 1
    let candidate = `${prefix}${next}`
    while (this.occupied.has(candidate)) {
      next++
      candidate = `${prefix}${next}`
    }
    this.seqCounters.set(prefix, next)
    this.occupied.add(candidate)
    return candidate
  }

  fork(extraOccupied?: Iterable<string>): IdentifierAllocator {
    const child = new IdentifierAllocator(this.occupied)
    if (extraOccupied) child.reserveAll(extraOccupied)
    return child
  }
}

export interface CollectedSfcIdentifiers {
  declared: Set<string>
  allUsed: Set<string>
  frameworkImports: Map<string, string>
}

export interface DomHelperNames {
  toClass: string
  toStyle: string
  bindAttrs: string
  mergeAttr: string
  replaceAnchor: string
  reconcileKeyed: string
  safeMount: string
  hydrateOnVisible: string
  hydrateOnIdle: string
  hydrateOnInteraction: string
  hydrateOnMediaQuery: string
}

export interface ReactivityHelperAliases {
  unref: string
  effect: string
  ref: string
  shallowRef: string
  watch: string
  isRef: string
  batch: string
  useModel: string
  _createScope: string
  _onScopeDispose: string
}

export interface SfcHygienePlan {
  declared: Set<string>
  allUsed: Set<string>
  frameworkImports: Map<string, string>
  computedGetterMap: Map<string, string>
  emitCallbackMap: Map<string, string>
  reactivityAliases: ReactivityHelperAliases
  domHelpers: DomHelperNames
}

function collectTemplateUsedIdentifiers(
  nodes: readonly TemplateChildNode[],
  out: Set<string>,
): void {
  for (const node of nodes) {
    if (node.type === NODE_TYPES.INTERPOLATION) {
      for (const id of extractFreeIdentifiers(node.content.content.trim())) out.add(id)
      continue
    }
    if (node.type !== NODE_TYPES.ELEMENT) continue

    const forDir = findForDirective(node)
    if (forDir) {
      try {
        const parsed = parseForDirective(forDir, '<template>')
        for (const id of extractFreeIdentifiers(parsed.sourceExpr)) out.add(id)
        for (const b of extractForPatternBindings(parsed.valuePattern)) out.add(b)
        if (parsed.indexVar) {
          for (const b of extractForPatternBindings(parsed.indexVar)) out.add(b)
        }
        if (parsed.keyVar) {
          for (const b of extractForPatternBindings(parsed.keyVar)) out.add(b)
        }
      } catch {
        if (forDir.exp) {
          for (const id of extractFreeIdentifiers(forDir.exp.content.trim())) out.add(id)
        }
      }
    }

    for (const prop of node.props) {
      if (prop.type !== NODE_TYPES.DIRECTIVE || prop.name === 'for') continue
      if (prop.exp) {
        for (const id of extractFreeIdentifiers(prop.exp.content.trim())) out.add(id)
      } else if (prop.name === 'bind' && prop.arg?.isStatic) {
        const shorthand = toCamelCase(prop.arg.content)
        if (shorthand) out.add(shorthand)
      }
    }

    if (node.children.length > 0) {
      collectTemplateUsedIdentifiers(node.children, out)
    }
  }
}

export function collectSfcOccupiedIdentifiers(sfc: ParsedSfc): CollectedSfcIdentifiers {
  const declared = new Set<string>()
  const allUsed = new Set<string>()
  const frameworkImports = new Map<string, string>()

  if (sfc.scriptAst) {
    for (const stmt of sfc.scriptAst.body) {
      if (stmt.type === 'ImportDeclaration' && stmt.importKind !== 'type') {
        const isFramework = FRAMEWORK_MACRO_SOURCES.has(stmt.source.value)
        for (const spec of stmt.specifiers) {
          if (spec.type === 'ImportSpecifier' && spec.importKind === 'type') continue
          declared.add(spec.local.name)
          allUsed.add(spec.local.name)
          if (isFramework && spec.type === 'ImportSpecifier') {
            frameworkImports.set(getImportedSpecifierName(spec.imported), spec.local.name)
          }
        }
      }
    }

    walkRuntimeAst(sfc.scriptAst, {
      enter(node: Node, parent: Node | null, key: string | null) {
        if (node.type === 'VariableDeclarator') {
          collectBindingNames(node.id, declared)
        } else if (
          node.type === 'FunctionDeclaration' ||
          node.type === 'FunctionExpression' ||
          node.type === 'ClassDeclaration' ||
          node.type === 'ClassExpression'
        ) {
          if (node.id) declared.add(node.id.name)
          if ('params' in node) {
            for (const p of node.params) collectBindingNames(p, declared)
          }
        } else if (node.type === 'ArrowFunctionExpression') {
          for (const p of node.params) collectBindingNames(p, declared)
        } else if (node.type === 'CatchClause' && node.param) {
          collectBindingNames(node.param, declared)
        } else if (node.type === 'Identifier' && !isNonReferenceKeyPosition(parent, key)) {
          allUsed.add(node.name)
        }
        return undefined
      },
    })
  }

  for (const name of declared) allUsed.add(name)
  if (sfc.templateAst) {
    collectTemplateUsedIdentifiers(sfc.templateAst.children, allUsed)
  }

  return { declared, allUsed, frameworkImports }
}

export function buildSfcHygienePlan(
  sfc: ParsedSfc,
  computedVarNames: Iterable<string>,
  emitInfo?: { emitEvents: readonly string[]; props: readonly { localName: string }[] },
): SfcHygienePlan {
  const { declared, allUsed, frameworkImports } = collectSfcOccupiedIdentifiers(sfc)
  const allocator = new IdentifierAllocator(allUsed)

  const computedGetterMap = new Map<string, string>()
  for (const compName of computedVarNames) {
    const preferred = computedGetterName(compName)
    computedGetterMap.set(compName, allocator.allocate(preferred))
  }

  const emitCallbackMap = new Map<string, string>()
  if (emitInfo?.emitEvents.length) {
    const propNames = new Set(emitInfo.props.map((p) => p.localName))
    for (const evt of emitInfo.emitEvents) {
      const cbName = toEmitCallbackName(evt)
      if (!emitCallbackMap.has(cbName) && !propNames.has(cbName) && allUsed.has(cbName)) {
        emitCallbackMap.set(cbName, allocator.allocate(`__emit_${cbName}`, 'underscore'))
      }
    }
  }

  const allocReactivity = (api: keyof ReactivityHelperAliases): string => {
    const importedLocal = frameworkImports.get(api)
    if (importedLocal) {
      allocator.reserve(importedLocal)
      return importedLocal
    }
    if (declared.has(api)) {
      return allocator.allocate(`__${api}`, 'underscore')
    }
    allocator.reserve(api)
    return api
  }

  const reactivityAliases: ReactivityHelperAliases = {
    unref: allocReactivity('unref'),
    effect: allocReactivity('effect'),
    ref: allocReactivity('ref'),
    shallowRef: allocReactivity('shallowRef'),
    watch: allocReactivity('watch'),
    isRef: allocReactivity('isRef'),
    batch: allocReactivity('batch'),
    useModel: allocReactivity('useModel'),
    _createScope: allocReactivity('_createScope'),
    _onScopeDispose: allocReactivity('_onScopeDispose'),
  }

  const allocHydrate = (api: HydrateHelperName): string => {
    if (frameworkImports.get(api) === api) {
      allocator.reserve(api)
      return api
    }
    return allocator.allocate(api, 'underscore')
  }

  const domHelpers: DomHelperNames = {
    toClass: allocator.allocate('__toClass'),
    toStyle: allocator.allocate('__toStyle'),
    bindAttrs: allocator.allocate('__bindAttrs'),
    mergeAttr: allocator.allocate('__mergeAttr'),
    replaceAnchor: allocator.allocate('__replaceAnchor'),
    reconcileKeyed: allocator.allocate('__reconcileKeyed'),
    safeMount: allocator.allocate('safeMount', 'underscore'),
    hydrateOnVisible: allocHydrate('hydrateOnVisible'),
    hydrateOnIdle: allocHydrate('hydrateOnIdle'),
    hydrateOnInteraction: allocHydrate('hydrateOnInteraction'),
    hydrateOnMediaQuery: allocHydrate('hydrateOnMediaQuery'),
  }

  return {
    declared,
    allUsed,
    frameworkImports,
    computedGetterMap,
    emitCallbackMap,
    reactivityAliases,
    domHelpers,
  }
}

export function createCodegenAllocator(
  hygiene: SfcHygienePlan,
  hoisted: readonly { localName: string }[] | undefined,
  useSignalRuntime: boolean,
): IdentifierAllocator {
  const allocator = new IdentifierAllocator(hygiene.allUsed)
  allocator.reserveAll(hygiene.computedGetterMap.values())
  allocator.reserveAll(hygiene.emitCallbackMap.values())
  allocator.reserveAll(Object.values(hygiene.domHelpers))
  for (const h of hoisted ?? []) allocator.reserve(h.localName)
  if (useSignalRuntime) allocator.reserveAll(Object.values(hygiene.reactivityAliases))
  return allocator
}
