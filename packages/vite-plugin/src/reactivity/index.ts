/**
 * Browser & composable reactivity sub-entry (`vite-plugin-vue-static/reactivity`).
 * External `.ts`/`.js` composables and zero-VDOM component libraries should import
 * reactivity primitives from here or `@vue-static-template/core/reactivity`.
 */
export {
  computed,
  effect,
  isRef,
  nextTick,
  onWatcherCleanup,
  ref,
  shallowRef,
  toValue,
  unref,
  useModel,
  watch,
  watchEffect,
  type ComputedRef,
  type MaybeRef,
  type MaybeRefOrGetter,
  type OnCleanup,
  type Ref,
  type ShallowRef,
  type TemplateRef,
  type WatchCallback,
  type WatchEffectOptions,
  type WatchFlush,
  type WatchOptions,
  type WatchSource,
  type WatchStopHandle,
} from '@vue-static-template/core/reactivity'
