<script setup lang="ts">
import './demo-block.css'
import { computed, ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'

const {
  title,
  description = '',
  sourceName = 'Demo.vue',
  distSummary = '',
  hasOutputFiles = false,
  defaultExpanded = false,
} = defineProps<{
  title: string
  description?: string
  sourceName?: string
  distSummary?: string
  hasOutputFiles?: boolean
  defaultExpanded?: boolean
}>()

defineSlots<{
  default?: () => unknown
  'vue-code'?: () => unknown
  'dist-tree'?: () => unknown
  'dist-panels'?: () => unknown
}>()

const page = usePage()
const isEn = page.locale === 'en'

const expanded = ref(defaultExpanded)
const copied = ref(false)
const activeTab = ref('vue')
const activeFile = ref('')
const vuePanelHost = useTemplateRef<HTMLDivElement>('vuePanelHost')
const distTreeHost = useTemplateRef<HTMLElement>('distTreeHost')
const distPanelsHost = useTemplateRef<HTMLDivElement>('distPanelsHost')

let copyTimer: number | undefined

function getCurrentFile(): string {
  if (activeFile.value) return activeFile.value
  const marked = distTreeHost.value?.querySelector<HTMLButtonElement>('button[data-file].is-active')
    ?.dataset.file
  const first =
    distTreeHost.value?.querySelector<HTMLButtonElement>('button[data-file]')?.dataset.file
  return marked || first || 'index.html'
}

const activeHeaderPath = computed(() =>
  activeTab.value === 'vue' ? sourceName : `dist/${getCurrentFile()}`,
)
const toggleLabel = computed(() =>
  expanded.value ? (isEn ? 'Hide' : '收起') : isEn ? 'Code' : '源码',
)

function syncActiveFile() {
  const current = getCurrentFile()
  const buttons = distTreeHost.value?.querySelectorAll<HTMLButtonElement>('button[data-file]') ?? []
  for (const btn of buttons) {
    const isActive = btn.dataset.file === current
    btn.classList.toggle('is-active', isActive)
    btn.setAttribute('aria-current', isActive ? 'true' : 'false')
  }
  const panels = distPanelsHost.value?.querySelectorAll<HTMLElement>('[data-panel]') ?? []
  for (const panel of panels) {
    panel.style.display = panel.dataset.panel === current ? '' : 'none'
  }
}

function toggleExpanded() {
  expanded.value = !expanded.value
  if (expanded.value && activeTab.value === 'dist') syncActiveFile()
}

function selectVue() {
  activeTab.value = 'vue'
}

function selectDist() {
  activeTab.value = 'dist'
  syncActiveFile()
}

function handleTreeClick(event: Event) {
  const target = event.target
  if (!(target instanceof Element)) return
  const filePath = target.closest<HTMLButtonElement>('button[data-file]')?.dataset.file
  if (!filePath) return
  activeFile.value = filePath
  syncActiveFile()
}

async function handleCopy() {
  let targetPanel: Element | null | undefined = vuePanelHost.value
  if (activeTab.value === 'dist') {
    const current = getCurrentFile()
    const panels = distPanelsHost.value?.querySelectorAll<HTMLElement>('[data-panel]') ?? []
    targetPanel = Array.from(panels).find((el) => el.dataset.panel === current)
  }
  const text = targetPanel?.querySelector('pre code, pre')?.textContent ?? ''
  if (!text || typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    return
  }
  copied.value = true
  if (copyTimer !== undefined) window.clearTimeout(copyTimer)
  copyTimer = window.setTimeout(() => {
    copied.value = false
    copyTimer = undefined
  }, 1600)
}
</script>

<template>
  <section class="fw-demo">
    <header class="fw-demo-head">
      <div>
        <h3 class="fw-demo-title">{{ title }}</h3>
        <p v-if="description" class="fw-demo-desc">{{ description }}</p>
      </div>
      <div class="fw-demo-actions">
        <button
          type="button"
          class="fw-demo-btn"
          :class="expanded ? 'is-open' : undefined"
          :aria-expanded="expanded"
          @click="toggleExpanded"
        >
          <svg class="fw-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m16 18 6-6-6-6M8 6l-6 6 6 6" />
          </svg>
          <span>{{ toggleLabel }}</span>
        </button>
        <button
          type="button"
          class="fw-demo-btn"
          :aria-label="copied ? (isEn ? 'Copied' : '已复制') : isEn ? 'Copy code' : '复制代码'"
          @click="handleCopy"
        >
          <svg
            v-if="!copied"
            class="fw-svg"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          <svg v-else class="fw-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </button>
      </div>
    </header>

    <div class="fw-demo-preview">
      <slot />
    </div>

    <div v-show="expanded" class="fw-demo-drawer">
      <div class="fw-demo-bar">
        <div
          v-if="hasOutputFiles"
          class="fw-demo-tabs"
          role="tablist"
          :aria-label="isEn ? 'Source and output views' : '源码与产物视图'"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'vue' ? 'true' : 'false'"
            class="fw-demo-tab"
            :class="activeTab === 'vue' ? 'is-active' : undefined"
            @click="selectVue"
          >
            {{ isEn ? 'Vue Source' : 'Vue 源码' }}
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'dist' ? 'true' : 'false'"
            class="fw-demo-tab"
            :class="activeTab === 'dist' ? 'is-active' : undefined"
            @click="selectDist"
          >
            <span>{{ isEn ? 'dist/ Output' : 'dist/ 产物' }}</span>
            <span v-if="distSummary">({{ distSummary }})</span>
          </button>
        </div>
        <span class="fw-demo-path">{{ hasOutputFiles ? activeHeaderPath : sourceName }}</span>
      </div>

      <div v-show="activeTab === 'vue'" ref="vuePanelHost" role="tabpanel">
        <slot name="vue-code" />
      </div>

      <div v-if="hasOutputFiles" v-show="activeTab === 'dist'" role="tabpanel" class="fw-demo-dist">
        <aside
          ref="distTreeHost"
          :aria-label="isEn ? 'Output file tree' : '产物文件目录'"
          class="fw-demo-tree"
          @click="handleTreeClick"
        >
          <slot name="dist-tree" />
        </aside>

        <div ref="distPanelsHost" class="fw-demo-panels">
          <slot name="dist-panels" />
        </div>
      </div>
    </div>
  </section>
</template>
