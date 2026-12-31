<script setup lang="ts">
import '@/styles/chrome/preset-bar.css'
import { usePage, useTemplateRef } from 'vite-plugin-vue-static'
import { enLuluUi, zhLuluUi } from '@/data/en/ui.js'
import {
  applyAccentPreset,
  getSavedAccentPreset,
  SITE_ACCENT_PRESETS,
  type AccentPreset,
} from '@/utils/theme-sync.js'

const page = usePage()
const isEn = page.locale === 'en'
const ui = isEn ? enLuluUi : zhLuluUi

const groupEl = useTemplateRef<HTMLElement>('presetGroup')

function syncButtons(activeId: AccentPreset['id']) {
  const group = groupEl.value
  if (!group) return
  group.querySelectorAll<HTMLButtonElement>('[data-preset-id]').forEach((btn) => {
    const active = btn.dataset.presetId === activeId
    btn.classList.toggle('is-active', active)
    btn.setAttribute('aria-pressed', active ? 'true' : 'false')
  })
}

function onGroupClick(event: MouseEvent) {
  const btn = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-preset-id]')
  const id = btn?.dataset.presetId
  if (id !== 'lulu-blue' && id !== 'emerald' && id !== 'indigo') return
  applyAccentPreset(id, true)
  syncButtons(id)
}

if (typeof window !== 'undefined') {
  syncButtons(getSavedAccentPreset())
}
</script>

<template>
  <div class="lulu-preset-bar">
    <div class="lulu-preset-label">
      <span>{{ ui.accentLabel }}</span>
      <code>--ui-blue</code>
    </div>
    <div
      ref="presetGroup"
      class="lulu-preset-pills"
      role="group"
      :aria-label="ui.accentLabel"
      @click="onGroupClick"
    >
      <button
        v-for="preset in SITE_ACCENT_PRESETS"
        :key="preset.id"
        type="button"
        class="lulu-preset-btn"
        :class="preset.id === 'lulu-blue' ? 'is-active' : undefined"
        :data-preset-id="preset.id"
        :aria-pressed="preset.id === 'lulu-blue' ? 'true' : 'false'"
      >
        <span class="lulu-preset-swatch" :style="`background: ${preset.light}`"></span>
        <span>{{ isEn ? preset.labelEn : preset.labelZh }}</span>
      </button>
    </div>
  </div>
</template>
