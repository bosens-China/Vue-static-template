import { generateFallthroughAttrsSource } from './dom-attrs.js'

/** @internal */
export function generateTypecheckHelpersContent(
  frameworkTypesPackage = '@vue-static-template/core/reactivity',
): string {
  return `import type { ComputedRef, Ref, ShallowRef, TemplateRef } from ${JSON.stringify(frameworkTypesPackage)}

export type __VstEventHandler = { bivariance(...args: never[]): unknown }['bivariance']

export type __VstUnwrap<T> =
  T extends Ref<infer V> ? V :
  T extends ShallowRef<infer V> ? V :
  T extends ComputedRef<infer V> ? V :
  T extends TemplateRef<infer V> ? V :
  T

export type __VstCamelCase<S extends string> =
  S extends \`\${infer H}-\${infer R}\` ? \`\${H}\${__VstCamelCase<Capitalize<R>>}\` : S

export type __VstEmitsToProps<E, Fallback extends Record<string, unknown> = {}> =
  E extends (...args: never[]) => void
    ? Fallback
    : {
        [K in keyof E & string as \`on\${Capitalize<__VstCamelCase<K>>}\`]?: E[K] extends readonly unknown[]
          ? (...args: E[K]) => void
          : __VstEventHandler
      }

${generateFallthroughAttrsSource()}
export type __VstComponentProps<P, E> = P & Omit<__VstFallthroughAttrs, keyof P | keyof E> & E

/** Render result of a component call carrying its slot signatures for scoped slot typing. */
export interface __VstRendered<S> {
  readonly __vstSlots: S
}

export type __VstSlotPropsOf<S, N extends string> =
  N extends keyof S
    ? NonNullable<S[N]> extends (props: infer P) => unknown ? P : Record<string, unknown>
    : Record<string, unknown>

export type __VstSlotProps<R, N extends string> =
  R extends __VstRendered<infer S> ? __VstSlotPropsOf<S, N> : Record<string, unknown>

/** Collects \`<slot>\` outlet sites (returned from the template closure) into slot signatures. */
export type __VstSlotsFromSites<R> = {
  [K in Exclude<R extends unknown ? keyof R : never, '__vstSite'>]: (
    props: R extends { readonly [P in K]: infer V } ? V : never,
  ) => unknown
}

export function __vstSlotProps<R, N extends string>(_rendered: R, _name: N): __VstSlotProps<R, N> {
  return null as unknown as __VstSlotProps<R, N>
}

export function __vstCheckSlot<S, N extends string>(_props: __VstSlotPropsOf<S, N>): void {}

export function __vstSlotSite(): boolean {
  return false
}

export function __vstUnwrap<T>(value: T): __VstUnwrap<T> {
  return value as unknown as __VstUnwrap<T>
}

export function __vstVModel<T>(_ref: Ref<T> | ShallowRef<T>): void {}

export function __vstOnEvent<K extends string>(
  _event: K,
  _handler: __VstNativeHandler<__VstNativeEvent<K>>,
): void {}

export function __vstForValues<T>(src: readonly T[] | Set<T> | Iterable<T> | null | undefined): T[]
export function __vstForValues<T extends object>(src: T | null | undefined): Array<T[keyof T]>
export function __vstForValues(src: number): number[]
export function __vstForValues(): unknown[] {
  return []
}

export function __vstForEntries<T>(
  src: readonly T[] | Set<T> | Iterable<T> | null | undefined,
): Array<[T, number]>
export function __vstForEntries<T extends object>(
  src: T | null | undefined,
): Array<[T[keyof T], keyof T & string, number]>
export function __vstForEntries(src: number): Array<[number, number]>
export function __vstForEntries(): unknown[] {
  return []
}

export function __vstRenderComp<C extends (...args: never[]) => unknown>(comp: C): C
export function __vstRenderComp<C extends new (...args: never[]) => { $props: unknown }>(
  comp: C,
): (props: InstanceType<C>['$props']) => unknown
export function __vstRenderComp(_comp: unknown): (props: Record<string, unknown>) => unknown
export function __vstRenderComp(comp: unknown): unknown {
  return comp
}
`
}

/**
 * Module-scoped ambient declarations for Vue 3 `<script setup>` compiler macros.
 * Emitted in standalone / Content Mapper mode so external `node_modules/*.vue`
 * and projects without `src/env.d.ts` typecheck cleanly without colliding with
 * `declare global` in `@vue-static-template/core/client`.
 */
export function generateAmbientMacroDecls(excludeNames?: ReadonlySet<string>): string {
  const parts: string[] = []
  if (!excludeNames?.has('defineProps')) {
    parts.push('declare function defineProps<T extends object>(): T')
  }
  if (!excludeNames?.has('defineEmits')) {
    parts.push(
      'declare function defineEmits<T extends (...args: never[]) => void>(): T',
      'declare function defineEmits<T extends { [K in keyof T]: readonly unknown[] }>(): <K extends keyof T>(event: K, ...args: T[K]) => void',
    )
  }
  if (!excludeNames?.has('defineSlots')) {
    parts.push(
      'declare function defineSlots<T extends { [K in keyof T]?: ((props: never) => unknown) | undefined }>(): T',
    )
  }
  if (!excludeNames?.has('defineModel')) {
    parts.push(
      'declare function defineModel<T = unknown>(): Ref<T | undefined>',
      'declare function defineModel<T>(options: { required: true; default?: T }): Ref<T>',
      'declare function defineModel<T>(options: { default: T; required?: boolean }): Ref<T>',
      'declare function defineModel<T = unknown>(options: { default?: T; required?: boolean }): Ref<T | undefined>',
      'declare function defineModel<T = unknown>(name: string): Ref<T | undefined>',
      'declare function defineModel<T>(name: string, options: { required: true; default?: T }): Ref<T>',
      'declare function defineModel<T>(name: string, options: { default: T; required?: boolean }): Ref<T>',
      'declare function defineModel<T = unknown>(name: string, options: { default?: T; required?: boolean }): Ref<T | undefined>',
    )
  }
  return parts.length > 0 ? `${parts.join('\n')}\n` : ''
}
