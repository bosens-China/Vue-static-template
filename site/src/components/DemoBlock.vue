<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vite-plugin-vue-static'
import type { DistOutputFile, DistTreeNode } from '@/playground/dist-tree'
import UiBadge from './ui/UiBadge.vue'
import UiButton from './ui/UiButton.vue'
import UiCard from './ui/UiCard.vue'

const {
  title,
  description = '',
  sourceName = 'Demo.vue',
  code,
  highlightedCode = '',
  outputFiles = [],
  treeNodes = [],
  distSummary = '',
  badge = '',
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

const hasOutputFiles = outputFiles.length > 0

const showCode = ref(defaultExpanded)
const activeTab = ref('vue')
const activeFile = ref('index.html')
const copied = ref(false)
const vuePanel = useTemplateRef<HTMLDivElement>('vuePanel')
const distTreeHost = useTemplateRef<HTMLElement>('distTreeHost')
const distPanelsHost = useTemplateRef<HTMLDivElement>('distPanelsHost')

const toggleLabel = computed(() => (showCode.value ? '收起源码' : '查看源码'))
const copyLabel = computed(() => (copied.value ? '已复制' : '复制代码'))
const activeHeaderPath = computed(() =>
  activeTab.value === 'vue' ? sourceName : `dist/${activeFile.value}`,
)

function syncActiveFile() {
  const current = activeFile.value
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

function toggleCode() {
  showCode.value = !showCode.value
}

function selectVue() {
  activeTab.value = 'vue'
  copied.value = false
}

function selectDist() {
  activeTab.value = 'dist'
  copied.value = false
  syncActiveFile()
}

function handleTreeClick(event: Event) {
  const target = event.target
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLButtonElement>('button[data-file]')
  const path = button?.dataset.file
  if (!path) return
  activeFile.value = path
  copied.value = false
  syncActiveFile()
}

function markCopied() {
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 1600)
}

function copyWithFallback(text: string) {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  try {
    document.execCommand('copy')
    markCopied()
  } catch {
    // Ignore clipboard fallback errors
  } finally {
    textarea.remove()
  }
}

function readCodeText(container: HTMLElement | null): string {
  const codeEl = container?.querySelector('code, pre') ?? container
  return codeEl?.textContent ?? ''
}

function copyCode() {
  let text = ''
  if (activeTab.value === 'vue') {
    text = readCodeText(vuePanel.value)
  } else {
    const panels = distPanelsHost.value?.querySelectorAll<HTMLElement>('[data-panel]') ?? []
    for (const panel of panels) {
      if (panel.dataset.panel === activeFile.value) {
        text = readCodeText(panel)
        break
      }
    }
  }
  if (!text) return
  if (navigator.clipboard) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        markCopied()
      })
      .catch(() => {
        copyWithFallback(text)
      })
    return
  }
  copyWithFallback(text)
}
</script>

<template>
  <UiCard flush rounded="2xl" class="demo-block overflow-hidden">
    <header
      class="px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-muted/40"
    >
      <div class="space-y-1 min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-base font-bold text-foreground m-0">{{ title }}</h3>
          <UiBadge v-if="badge" variant="soft">{{ badge }}</UiBadge>
        </div>
        <p v-if="description" class="text-xs sm:text-sm text-muted-foreground m-0">
          {{ description }}
        </p>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <UiButton
          variant="outline"
          size="sm"
          :title="toggleLabel"
          :aria-label="toggleLabel"
          :aria-expanded="showCode ? 'true' : 'false'"
          class="demo-icon-btn gap-1.5 px-2.5 rounded-lg text-muted-foreground"
          :class="{ 'demo-icon-active': showCode }"
          @click="toggleCode"
        >
          <span class="i-lucide-code-2 text-base" aria-hidden="true"></span>
          <span class="hidden sm:inline">{{ toggleLabel }}</span>
        </UiButton>
        <UiButton
          variant="outline"
          size="icon"
          :title="copyLabel"
          :aria-label="copyLabel"
          class="demo-icon-btn demo-copy-btn text-muted-foreground"
          :class="{ 'demo-icon-active': copied }"
          @click="copyCode"
        >
          <span v-show="!copied" class="i-lucide-copy text-base" aria-hidden="true"></span>
          <span v-show="copied" class="i-lucide-check text-base" aria-hidden="true"></span>
        </UiButton>
      </div>
    </header>

    <div class="p-5 sm:p-6 bg-background/60">
      <slot />
    </div>

    <div v-show="showCode" class="border-t border-border bg-muted/30">
      <div
        class="px-3 sm:px-4 py-2 border-b border-border flex flex-wrap items-center justify-between gap-2"
      >
        <div role="tablist" class="flex flex-wrap items-center gap-1">
          <UiButton
            variant="ghost"
            size="sm"
            role="tab"
            :aria-selected="activeTab === 'vue' ? 'true' : 'false'"
            class="demo-tab-btn"
            :class="{ 'demo-tab-active': activeTab === 'vue' }"
            @click="selectVue"
          >
            Vue SFC 源码
          </UiButton>
          <UiButton
            v-if="hasOutputFiles"
            variant="ghost"
            size="sm"
            role="tab"
            :aria-selected="activeTab === 'dist' ? 'true' : 'false'"
            class="demo-tab-btn gap-1.5"
            :class="{ 'demo-tab-active': activeTab === 'dist' }"
            @click="selectDist"
          >
            <span>编译产物 (dist/)</span>
            <span v-if="distSummary" class="demo-chip">{{ distSummary }}</span>
          </UiButton>
        </div>
        <span class="font-mono text-[11px] text-muted-foreground">{{ activeHeaderPath }}</span>
      </div>

      <div ref="vuePanel" v-show="activeTab === 'vue'" role="tabpanel">
        <div v-if="highlightedCode" v-html="highlightedCode"></div>
        <pre
          v-else
          class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-foreground m-0"
          >{{ code }}</pre>
      </div>

      <div
        v-if="hasOutputFiles"
        v-show="activeTab === 'dist'"
        role="tabpanel"
        class="grid grid-cols-1 md:grid-cols-[224px_minmax(0,1fr)]"
      >
        <aside
          ref="distTreeHost"
          aria-label="产物文件目录"
          class="border-b md:border-b-0 md:border-r border-border bg-muted/20 p-2 space-y-0.5 overflow-x-auto"
          @click="handleTreeClick"
        >
          <template v-for="node in treeNodes">
            <div
              v-if="node.kind === 'folder'"
              class="demo-tree-folder flex items-center gap-1.5 py-1 pr-2 text-xs font-mono text-muted-foreground select-none"
              :style="{ paddingLeft: node.depth * 12 + 8 + 'px' }"
            >
              <span
                class="i-lucide-folder-open text-xs text-primary/80 shrink-0"
                aria-hidden="true"
              ></span>
              <span class="truncate">{{ node.name }}</span>
            </div>
            <button
              v-else
              type="button"
              :data-file="node.filePath"
              class="demo-tree-file w-full flex items-center justify-between gap-2 py-1.5 pr-2 rounded-md text-xs font-mono cursor-pointer text-left"
              :style="{ paddingLeft: node.depth * 12 + 8 + 'px' }"
              :class="{ 'is-active': node.filePath === 'index.html' }"
              :aria-current="node.filePath === 'index.html' ? 'true' : 'false'"
            >
              <span class="inline-flex items-center gap-1.5 min-w-0">
                <span class="i-lucide-file-code-2 text-xs shrink-0" aria-hidden="true"></span>
                <span class="truncate">{{ node.name }}</span>
              </span>
              <span class="text-[10px] opacity-75 shrink-0">{{ node.sizeText }}</span>
            </button>
          </template>
        </aside>

        <div ref="distPanelsHost" class="min-w-0 overflow-hidden">
          <div
            v-for="file in outputFiles"
            :data-panel="file.path"
            :style="file.path === 'index.html' ? undefined : 'display: none'"
          >
            <div v-if="file.highlightedHtml" v-html="file.highlightedHtml"></div>
            <pre
              v-else
              class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-foreground m-0"
              >{{ file.code }}</pre>
          </div>
        </div>
      </div>
    </div>
  </UiCard>
</template>

<style scoped>
.demo-copy-btn {
  width: 2rem;
  height: 2rem;
}

.demo-icon-btn {
  &:hover {
    border-color: hsl(var(--primary));
    color: hsl(var(--primary));
  }

  &.demo-icon-active {
    background-color: hsl(var(--primary-soft));
    border-color: hsl(var(--primary) / 0.4);
    color: hsl(var(--primary));
  }
}

.demo-tab-btn {
  height: 1.75rem;
  padding-inline: 0.625rem;
  border: 1px solid transparent;
  background-color: transparent;
  color: hsl(var(--muted-foreground));

  &:hover {
    background-color: hsl(var(--accent) / 0.65);
    color: hsl(var(--foreground));
  }

  &.demo-tab-active {
    background-color: hsl(var(--background));
    border-color: hsl(var(--border));
    color: hsl(var(--primary));
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
  }
}

.demo-chip {
  padding: 0 0.375rem;
  border-radius: 9999px;
  font-size: 0.625rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  background-color: hsl(var(--primary-soft));
  color: hsl(var(--primary));
}

.demo-tree-file {
  border: 1px solid transparent;
  background-color: transparent;
  color: hsl(var(--muted-foreground));
  transition:
    background-color 0.12s ease,
    color 0.12s ease,
    border-color 0.12s ease;

  &:hover {
    background-color: hsl(var(--accent) / 0.65);
    color: hsl(var(--foreground));
  }

  &.is-active {
    background-color: hsl(var(--primary-soft));
    border-color: hsl(var(--primary) / 0.35);
    color: hsl(var(--primary));
    font-weight: 600;
  }
}
</style>
