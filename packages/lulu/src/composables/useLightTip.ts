import { ref } from 'vite-plugin-vue-static/reactivity'
import {
  hideLightTip,
  showLightTip,
  type LightTipType,
  type LuLightTipVariant,
} from '../utils/light-tip.js'

export type { LightTipType, LuLightTipVariant }

/**
 * Imperative LuLu Edge LightTip composable.
 * Thin reactive wrapper around `showLightTip` / `hideLightTip` that tracks
 * local `visible` and `lastMessage` refs while rendering in the shared Top Layer portal.
 */
export function useLightTip() {
  const visible = ref(false)
  const lastMessage = ref('')

  function resetLocal() {
    visible.value = false
  }

  function hide() {
    visible.value = false
    hideLightTip()
  }

  function show(message: string, variant: LuLightTipVariant = 'default', duration = 2600) {
    lastMessage.value = message
    visible.value = true
    showLightTip(message, variant, duration, resetLocal)
  }

  function success(message: string, duration = 2400) {
    show(message, 'success', duration)
  }

  function danger(message: string, duration = 3000) {
    show(message, 'danger', duration)
  }

  function error(message: string, duration = 3000) {
    show(message, 'danger', duration)
  }

  function loading(message: string, duration = 0) {
    show(message, 'loading', duration)
  }

  return {
    visible,
    lastMessage,
    show,
    success,
    danger,
    error,
    loading,
    hide,
  }
}
