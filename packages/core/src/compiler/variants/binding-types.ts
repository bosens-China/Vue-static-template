import type { ParsedSfc, TemplateChildNode, TemplateElementNode } from '../../sfc/parse.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { CompiledHydrateStrategy } from '../../sfc/async-component/index.js'
import type { PageMeta } from '../../types.js'
import type { ScopedCssMatcher } from '../../utils/css-match.js'
import type { FallthroughLayer } from '../fallthrough/index.js'
import type { ModelMemberTarget } from '../fallthrough/model.js'
import type { CompilePageContext } from '../context.js'
import type { DynamicMountChildCompiler, DynamicMountPrerenderer } from '../dynamic-mount/types.js'
import type { LiftedI18nProp } from '../routing/i18n-lift.js'

export interface SlottedScopeEntry {
  attr: string
  matcher: ScopedCssMatcher
}

export interface InternalCompileArgs {
  ctx: CompilePageContext
  filePath: string
  passedProps: Record<string, unknown>
  slots: Map<string, SlotEntry>
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
  isRoot: boolean
  inlineSource?: string
  instanceAttr?: string
  preferredKebab?: string
  fallthroughLayers?: FallthroughLayer[]
  reactivePropKeys?: ReadonlySet<string>
  slottedScopes?: readonly SlottedScopeEntry[]
  emitMountFactory?: boolean
}

export interface InternalCompileResult {
  html: string
  css: string
  js: string
  scriptKebab?: string
  hasInteraction: boolean
  usedNpmPackages: string[]
  runtimePropNames: Set<string>
  reactiveRuntimePropNames: Set<string>
  needsRootPrefix?: boolean
  needsLocale?: boolean
  liftedI18nProps?: readonly LiftedI18nProp[]
  needsOwnerScope: boolean
  returnsStop: boolean
  pageMeta?: PageMeta
}

export interface TextBinding {
  attrName: string
  attrValue: string
  varName: string
  expr: string
}

export interface HtmlBinding {
  attrName: string
  attrValue: string
  varName: string
  expr: string
}

export interface AttrBinding {
  attrName: string
  attrValue: string
  varName: string
  targetAttr: string
  expr: string
  staticClass?: string
  staticStyle?: string
  isBoolean?: boolean
  /** Set when several writers share this root's `class`/`style`; see `buildMergeAttrHelperCode`. */
  mergeSlot?: number
}

export interface ShowBinding {
  attrName: string
  attrValue: string
  varName: string
  expr: string
}

export interface ModelBinding {
  attrName: string
  attrValue: string
  varName: string
  rawExpr: string
  valueExpr: string
  assignLhs: string
  safeRefMember?: ModelMemberTarget
  targetVar: string
  targetVars?: string[]
  tag: string
  inputType: string
  modifiers: string[]
  isMultipleSelect?: boolean
}

export interface EventBinding {
  attrName: string
  attrValue: string
  varName: string
  eventName: string
  handlerExpr: string
  modifiers: string[]
}

export interface DynamicIfBranch {
  condition: string | null
  nodes: TemplateChildNode[]
  staticScope: Record<string, unknown>
}

export interface DynamicIfBlock {
  hostId: string
  varName: string
  branches: DynamicIfBranch[]
  prerendered?: boolean
  prerenderedBranchIndex?: number
  adoptableBranchIndex?: number
  slottedScopes?: readonly SlottedScopeEntry[]
  inSvg?: boolean
}

export interface DynamicForBlock {
  listId: string
  varName: string
  sourceExpr: string
  valueVar: string
  indexVar: string | null
  keyVar: string | null
  templateNode: TemplateElementNode
  staticScope: Record<string, unknown>
  prerendered?: boolean
  slottedScopes?: readonly SlottedScopeEntry[]
  inSvg?: boolean
}

export interface ChildEventCallback {
  callbackName: string
  handlerExpr: string
  modelTargetVar?: string
  isMemberTarget?: boolean
}

export interface ChildInitCall {
  componentKebab: string
  componentPascal: string
  instanceId: string
  runtimeProps: Array<{ key: string; expr: string; isDynamic?: boolean; liftAsI18n?: boolean }>
  eventCallbacks: ChildEventCallback[]
  needsRootPrefix?: boolean
  needsLocale?: boolean
  liftedI18nProps?: readonly LiftedI18nProp[]
  hydrateStrategy?: CompiledHydrateStrategy
  /** `init` registers effects on the active scope, so an unmountable ancestor must provide one. */
  needsOwnerScope?: boolean
  /** `init` returns a `stop()` that an unmountable parent must call. */
  returnsStop?: boolean
}

export interface HoistedInlineImport {
  specifier: string
  sourceFile: string
  importedName: string | 'default' | '*'
  localName: string
}

export interface ComponentRenderBindings {
  textBindings: TextBinding[]
  htmlBindings: HtmlBinding[]
  attrBindings: AttrBinding[]
  showBindings: ShowBinding[]
  modelBindings: ModelBinding[]
  eventBindings: EventBinding[]
  dynamicIfBlocks: DynamicIfBlock[]
  dynamicForBlocks: DynamicForBlock[]
  childInits: ChildInitCall[]
  hoistedInlineImports: HoistedInlineImport[]
  elementVarBySelector: Map<string, { varName: string; attrName: string; attrValue: string }>
  usedElementVarNames: Set<string>
  rootElementSelectors: Set<string>
  usedRefCounters: Map<string, number>
  needsClassHelper: boolean
  needsStyleHelper: boolean
  needsBindHelper: boolean
  needsMergeHelper: boolean
  needsAnchorHelper: boolean
}

export interface SlotEntry {
  propsParam: string | null
  nodes: TemplateChildNode[]
  rawHtml?: string
  parentScope: Record<string, unknown>
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
  parentSlottedMatcher?: ScopedCssMatcher | null
  parentSlottedScopes?: readonly SlottedScopeEntry[]
  parentComponentPrefix: string
  parentIsRoot: boolean
  parentReactiveVars: ReadonlySet<string>
  parentBindings: ComponentRenderBindings
  parentSfc: ParsedSfc
  parentAnalyzed: AnalyzedScript
  parentSlots: Map<string, SlotEntry>
}

export interface RenderComponentOptions {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  staticScope: Record<string, unknown>
  scopeAttr: string | null
  scopeMatcher: ScopedCssMatcher | null
  slottedMatcher?: ScopedCssMatcher | null
  slottedScopes?: readonly SlottedScopeEntry[]
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
  componentPrefix: string
  isRoot: boolean
  slots: Map<string, SlotEntry>
  bindings: ComponentRenderBindings
  pageCtx: CompilePageContext
  compileChildComponent: ChildComponentCompiler
  compileDynamicMountChild?: DynamicMountChildCompiler
  prerenderDynamicMountChild?: DynamicMountPrerenderer
  instanceAttr?: string
  fallthroughLayers?: FallthroughLayer[]
  parentTag?: string
  enclosingSelectValue?: { multiple: boolean; value: unknown }
}

export function createRenderBindings(): ComponentRenderBindings {
  return {
    textBindings: [],
    htmlBindings: [],
    attrBindings: [],
    showBindings: [],
    modelBindings: [],
    eventBindings: [],
    dynamicIfBlocks: [],
    dynamicForBlocks: [],
    childInits: [],
    hoistedInlineImports: [],
    elementVarBySelector: new Map(),
    usedElementVarNames: new Set(),
    rootElementSelectors: new Set(),
    usedRefCounters: new Map(),
    needsClassHelper: false,
    needsStyleHelper: false,
    needsBindHelper: false,
    needsMergeHelper: false,
    needsAnchorHelper: false,
  }
}

export function nextScopedCounter(bindings: ComponentRenderBindings, prefix: string): number {
  const next = (bindings.usedRefCounters.get(prefix) ?? 0) + 1
  bindings.usedRefCounters.set(prefix, next)
  return next
}

export function registerElementRef(
  bindings: ComponentRenderBindings,
  attrName: string,
  attrValue: string,
  preferredVarBase: string,
): string {
  const selectorKey = `${attrName}=${attrValue}`
  const existing = bindings.elementVarBySelector.get(selectorKey)
  if (existing) return existing.varName

  const sanitized = preferredVarBase.replace(/[^a-zA-Z0-9_$]/g, '_') || 'el'
  const base = /^[0-9]/.test(sanitized) ? `el_${sanitized}` : sanitized
  let candidate = `${base}El`
  let suffix = 2
  while (bindings.usedElementVarNames.has(candidate)) {
    candidate = `${base}El${suffix++}`
  }
  bindings.usedElementVarNames.add(candidate)

  bindings.elementVarBySelector.set(selectorKey, {
    varName: candidate,
    attrName,
    attrValue,
  })
  return candidate
}

export type ChildComponentCompiler = (args: {
  childFilePath: string
  parentFilePath?: string
  parentComponentPrefix?: string
  passedProps: Record<string, unknown>
  runtimeProps: Array<{
    key: string
    expr: string
    isDynamic?: boolean
    liftAsI18n?: boolean
    line?: number
  }>
  eventCallbacks: ChildEventCallback[]
  slots: Map<string, SlotEntry>
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
  parentBindings: ComponentRenderBindings
  fallthroughLayers?: FallthroughLayer[]
  forwardedInstanceAttr?: string
  slottedScopes?: readonly SlottedScopeEntry[]
  hydrateStrategy?: CompiledHydrateStrategy
}) => Promise<string>
