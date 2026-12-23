import type { AttrBinding } from '../variants/binding-types.js'
import type { ElementAttrState } from '../fallthrough/index.js'

/**
 * Static attributes a mount site puts on the child root. The site passes them to the mount function,
 * so sites that differ only in `class` or `id` share one child module.
 */
export interface MountRootAttrs {
  childFilePath: string
  /** Root state without this site's attributes, recorded while fallthrough layers are applied. */
  before?: ElementAttrState
  after?: ElementAttrState
  /** Attributes the mount function sets after cloning the template. */
  site: Record<string, string>
}

export function snapshotRootState(state: ElementAttrState): ElementAttrState {
  return { ...state, attrs: new Map(state.attrs) }
}

/** Final attributes for the child template; the difference to `state` moves to `mount.site`. */
export function splitMountRootAttrs(
  mount: MountRootAttrs,
  state: ElementAttrState,
  rootBindings: readonly AttrBinding[],
  finalize: (state: ElementAttrState) => void,
): Map<string, string | boolean> {
  const { before, after } = mount
  const shared = snapshotRootState(state)
  finalize(state)
  if (!before || !after) return state.attrs

  // A child that patches `class`/`style` compiles the merged base into its own code.
  const patches = (name: string): boolean =>
    rootBindings.some((b) => b.targetAttr === name || b.targetAttr === '*')
  if (!patches('class')) shared.staticClass = before.staticClass
  if (!patches('style')) shared.staticStyle = before.staticStyle
  for (const [name, value] of after.attrs) {
    if (before.attrs.get(name) === value || shared.attrs.get(name) !== value) continue
    const previous = before.attrs.get(name)
    if (previous === undefined) shared.attrs.delete(name)
    else shared.attrs.set(name, previous)
  }
  finalize(shared)

  // The site can only add or replace attributes, so keep its own template when it removes one.
  for (const name of shared.attrs.keys()) if (!state.attrs.has(name)) return state.attrs
  for (const [name, value] of state.attrs) {
    if (shared.attrs.get(name) !== value) mount.site[name] = value === true ? '' : String(value)
  }
  return shared.attrs
}
