import type { ParsedSfc, TemplateChildNode, TemplateElementNode } from '../../sfc/parse.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { PageMeta } from '../../types.js'
import type { ScopedCssMatcher } from '../../utils/css-match.js'
import type { FallthroughLayer } from '../fallthrough/index.js'
import type { CompilePageContext } from '../context.js'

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
  pageMeta?: PageMeta
}

export interface ComponentIdentity {
  filePath: string
  kebabName: string
  pascalName: string
  scopeAttr: string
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
  targetVar: string
  tag: string
  inputType: string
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
}

export interface ChildEventCallback {
  callbackName: string
  handlerExpr: string
  modelTargetVar?: string
}

export interface ChildInitCall {
  componentKebab: string
  componentPascal: string
  instanceId: string
  runtimeProps: Array<{ key: string; expr: string; isDynamic?: boolean }>
  eventCallbacks: ChildEventCallback[]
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
  elementVarBySelector: Map<string, { varName: string; attrName: string; attrValue: string }>
  rootElementSelectors: Set<string>
  usedRefCounters: Map<string, number>
  needsClassHelper: boolean
  needsStyleHelper: boolean
}

export interface SlotEntry {
  propsParam: string | null
  nodes: TemplateChildNode[]
  rawHtml?: string
  parentScope: Record<string, unknown>
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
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
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
  componentPrefix: string
  isRoot: boolean
  slots: Map<string, SlotEntry>
  bindings: ComponentRenderBindings
  pageCtx: CompilePageContext
  compileChildComponent: ChildComponentCompiler
  instanceAttr?: string
  fallthroughLayers?: FallthroughLayer[]
}

export type ChildComponentCompiler = (args: {
  childFilePath: string
  parentFilePath?: string
  parentComponentPrefix?: string
  passedProps: Record<string, unknown>
  runtimeProps: Array<{ key: string; expr: string; isDynamic?: boolean; line?: number }>
  eventCallbacks: ChildEventCallback[]
  slots: Map<string, SlotEntry>
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
  parentBindings: ComponentRenderBindings
  fallthroughLayers?: FallthroughLayer[]
  forwardedInstanceAttr?: string
}) => Promise<string>
