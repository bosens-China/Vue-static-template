import type {
  AstLoc,
  TemplateChildNode,
  TemplateElementNode,
  TemplatePropNode,
} from '../../sfc/parse.js'
import { NODE_TYPES } from '../../sfc/parse.js'
import type { ScopedCssMatcher } from '../../utils/css-match.js'
import type { FallthroughLayer } from '../fallthrough/index.js'
import type { LiftedI18nProp } from '../routing/i18n-lift.js'
import type { SlotEntry } from '../variants/binding-types.js'

export interface DynamicMountPropSpec {
  key: string
  rawExpr: string
  isDynamic: boolean
  staticValue?: unknown
  isChildReactive: boolean
  isModel?: boolean
  line?: number
}

export interface DynamicMountEventSpec {
  callbackName: string
  rawHandlerExpr: string
  isModel?: boolean
  modelModifiers?: string[]
  loc?: AstLoc
}

export interface DynamicMountSpec {
  childFilePath: string
  componentKebab: string
  componentPascal: string
  mountExportName: string
  runtimeProps: DynamicMountPropSpec[]
  eventCallbacks: DynamicMountEventSpec[]
  staticPassedProps: Record<string, unknown>
  reactivePropKeys: ReadonlySet<string>
  staticSlots?: Map<string, SlotEntry>
  needsRootPrefix?: boolean
  needsLocale?: boolean
  liftedI18nProps?: readonly LiftedI18nProp[]
  fallthroughProps: TemplatePropNode[]
  /** The child root patches its own `class`/`style`, so owner writes must merge instead of overwrite. */
  sharesRootAttrs?: boolean
  /** Static root attributes handed to the mount function instead of the shared child template. */
  rootAttrs: Readonly<Record<string, string>>
  initialAttrs: TemplatePropNode[]
  declaredPropKeys: ReadonlySet<string>
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
}

export interface DynamicMountCompileInput {
  fallthroughLayers?: FallthroughLayer[]
  childFilePath: string
  passedProps: Record<string, unknown>
  reactivePropKeys: ReadonlySet<string>
  slots: Map<string, SlotEntry>
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
}

export interface DynamicMountCompileOutput {
  componentKebab: string
  componentPascal: string
  runtimePropNames: ReadonlySet<string>
  reactiveRuntimePropNames: ReadonlySet<string>
  needsRootPrefix?: boolean
  needsLocale?: boolean
  liftedI18nProps?: readonly LiftedI18nProp[]
}

export type DynamicMountChildCompiler = (
  args: DynamicMountCompileInput,
) => Promise<DynamicMountCompileOutput>

export type DynamicMountPrerenderer = (args: DynamicMountCompileInput) => Promise<string>

// An own symbol property survives the `{ ...el }` clones made by later template passes.
const DYNAMIC_MOUNT_SPEC = Symbol('dynamicMountSpec')
type MountableElement = TemplateElementNode & { [DYNAMIC_MOUNT_SPEC]?: DynamicMountSpec }

export function attachDynamicMountSpec(el: TemplateElementNode, spec: DynamicMountSpec): void {
  ;(el as MountableElement)[DYNAMIC_MOUNT_SPEC] = spec
}

export function getDynamicMountSpec(el: TemplateElementNode): DynamicMountSpec | undefined {
  return (el as MountableElement)[DYNAMIC_MOUNT_SPEC]
}

export function isDynamicMountNode(node: TemplateChildNode): boolean {
  return node.type === NODE_TYPES.ELEMENT && getDynamicMountSpec(node) !== undefined
}

export function hasDynamicMountNodes(nodes: readonly TemplateChildNode[]): boolean {
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT) continue
    if (getDynamicMountSpec(node)) return true
    if (node.children.length > 0 && hasDynamicMountNodes(node.children)) return true
  }
  return false
}
