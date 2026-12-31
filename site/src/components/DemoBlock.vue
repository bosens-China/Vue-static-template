<script setup lang="ts">
import './editorial/demo-block.css'
import { computed, ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import type { DistOutputFile, DistTreeNode } from '@/playground/dist-tree'

const {
  title,
  description = '',
  sourceName = 'Demo.vue',
  code,
  highlightedCode = '',
  outputFiles = [],
  treeNodes = [],
  distSummary = '',
  defaultExpanded = false,
} = defineProps<{
  title: string
  description?: string
  sourceName?: string
  code: string
  highlightedCode?: string
  outputFiles?: DistOutputFile[]
  treeNodes?: DistTreeNode[]
  distSummary?: string
  badge?: string
  defaultExpanded?: boolean
}>()

const page = usePage()
const isEn = page.locale === 'en'

const hasOutputFiles = outputFiles.length > 0
const hasCopyableCode = Boolean(code || highlightedCode)
const initialFile = outputFiles.some((f) => f.path === 'index.html')
  ? 'index.html'
  : (outputFiles[0]?.path ?? 'index.html')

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
  <section class="edb">
    <header class="edb-head">
      <div class="edb-head-copy">
        <h3 class="edb-title">{{ title }}</h3>
        <p v-if="description" class="edb-desc">{{ description }}</p>
      </div>
      <div v-if="hasCopyableCode" class="edb-head-actions">
        <button
          type="button"
          class="edb-toggle"
          :class="expanded ? 'is-open' : undefined"
          :aria-expanded="expanded"
          @click="toggleExpanded"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m16 18 6-6-6-6M8 6l-6 6 6 6" />
          </svg>
          <span>{{ toggleLabel }}</span>
        </button>
        <button
          type="button"
          class="edb-icon-btn"
          :class="copied ? 'is-ok' : undefined"
          :aria-label="copied ? (isEn ? 'Copied' : '已复制') : isEn ? 'Copy code' : '复制代码'"
          @click="handleCopy"
        >
          <svg
            v-if="!copied"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          <svg
            v-else
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </button>
      </div>
    </header>

    <div class="edb-preview" :class="expanded ? 'has-code' : undefined">
      <slot />
    </div>

    <div v-if="hasCopyableCode" v-show="expanded" class="edb-drawer">
      <div class="edb-bar">
        <div
          v-if="hasOutputFiles"
          class="edb-tabs"
          role="tablist"
          :aria-label="isEn ? 'Source and output views' : '源码与产物视图'"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'vue' ? 'true' : 'false'"
            class="edb-tab"
            :class="activeTab === 'vue' ? 'is-active' : undefined"
            @click="selectVue"
          >
            {{ isEn ? 'Vue Source' : 'Vue 源码' }}
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'dist' ? 'true' : 'false'"
            class="edb-tab"
            :class="activeTab === 'dist' ? 'is-active' : undefined"
            @click="selectDist"
          >
            <span>{{ isEn ? 'dist/ Output' : 'dist/ 产物' }}</span>
            <span v-if="distSummary" class="edb-summary">{{ distSummary }}</span>
          </button>
        </div>
        <span v-else class="edb-path">{{ sourceName }}</span>
        <span v-if="hasOutputFiles" class="edb-path">{{ activeHeaderPath }}</span>
      </div>

      <div v-show="activeTab === 'vue'" ref="vuePanelHost" role="tabpanel" class="edb-well">
        <div v-if="highlightedCode" class="edb-shiki" v-html="highlightedCode"></div>
        <pre v-else class="edb-raw"><code>{{ code }}</code></pre>
      </div>

      <div v-if="hasOutputFiles" v-show="activeTab === 'dist'" role="tabpanel" class="edb-dist">
        <aside
          ref="distTreeHost"
          :aria-label="isEn ? 'Output file tree' : '产物文件目录'"
          class="edb-tree"
          @click="handleTreeClick"
        >
          <template v-for="node in treeNodes">
            <div
              v-if="node.kind === 'folder'"
              class="edb-folder"
              :style="`padding-left: ${node.depth * 12 + 8}px`"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                aria-hidden="true"
              >
                <path
                  d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"
                />
              </svg>
              <span class="edb-name">{{ node.name }}</span>
            </div>
            <button
              v-else
              type="button"
              :data-file="node.filePath"
              class="edb-file"
              :class="node.filePath === initialFile ? 'is-active' : undefined"
              :style="`padding-left: ${node.depth * 12 + 8}px`"
              :aria-current="node.filePath === initialFile ? 'true' : 'false'"
            >
              <span class="edb-file-left">
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.6"
                  aria-hidden="true"
                >
                  <path v-if="node.lang === 'html'" d="m8 9-4 3 4 3m8-6 4 3-4 3m-3-8-2 10" />
                  <path v-else d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                </svg>
                <span class="edb-name">{{ node.name }}</span>
              </span>
              <span class="edb-size">{{ node.sizeText }}</span>
            </button>
          </template>
        </aside>

        <div ref="distPanelsHost" class="edb-panels">
          <div
            v-for="file in outputFiles"
            :data-panel="file.path"
            :style="file.path === initialFile ? undefined : 'display: none'"
            class="edb-well"
          >
            <div v-if="file.highlightedHtml" class="edb-shiki" v-html="file.highlightedHtml"></div>
            <pre v-else class="edb-raw"><code>{{ file.code }}</code></pre>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
