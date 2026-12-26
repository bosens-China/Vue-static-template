<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vite-plugin-vue-static'
import LuDemoBlock from '@vue-static-template/lulu/LuDemoBlock.vue'
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import LuScrollbar from '@vue-static-template/lulu/LuScrollbar.vue'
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
const hasCopyableCode = Boolean(code || highlightedCode)

const activeTab = ref('vue')
const activeFile = ref('index.html')
const distTreeHost = useTemplateRef<HTMLElement>('distTreeHost')
const distPanelsHost = useTemplateRef<HTMLDivElement>('distPanelsHost')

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
  const button = target.closest<HTMLButtonElement>('button[data-file]')
  const filePath = button?.dataset.file
  if (!filePath) return
  activeFile.value = filePath
  syncActiveFile()
}
</script>

<template>
  <LuDemoBlock
    :title="title"
    :description="description"
    :badge="badge"
    :copyable="hasCopyableCode"
    code="1"
    :defaultExpanded="defaultExpanded"
  >
    <slot />

    <template #actions>
      <div v-if="hasOutputFiles" class="demo-tabs" role="tablist" aria-label="源码与产物视图">
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'vue' ? 'true' : 'false'"
          class="demo-tab-btn"
          :class="activeTab === 'vue' ? 'is-active' : ''"
          @click="selectVue"
        >
          Vue 源码
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'dist' ? 'true' : 'false'"
          class="demo-tab-btn"
          :class="activeTab === 'dist' ? 'is-active' : ''"
          @click="selectDist"
        >
          <span>dist/ 产物</span>
          <span v-if="distSummary" class="demo-tab-chip">{{ distSummary }}</span>
        </button>
      </div>
      <span v-else class="demo-file-label">{{ sourceName }}</span>
    </template>

    <template #code>
      <div v-if="hasOutputFiles" class="demo-code-meta">{{ activeHeaderPath }}</div>
      <div v-show="activeTab === 'vue'" role="tabpanel">
        <LuScrollbar axis="x" overscroll="auto">
          <div v-if="highlightedCode" class="demo-shiki-wrap" v-html="highlightedCode"></div>
          <pre v-else class="demo-raw-code"><code>{{ code }}</code></pre>
        </LuScrollbar>
      </div>

      <div v-if="hasOutputFiles" v-show="activeTab === 'dist'" role="tabpanel" class="demo-dist">
        <aside
          ref="distTreeHost"
          aria-label="产物文件目录"
          class="demo-dist-tree"
          @click="handleTreeClick"
        >
          <template v-for="node in treeNodes">
            <div
              v-if="node.kind === 'folder'"
              class="demo-tree-folder"
              :style="`padding-left: ${node.depth * 12 + 8}px`"
            >
              <span class="demo-tree-glyph" aria-hidden="true">
                <LuIcon name="folder" :size="13" />
              </span>
              <span class="demo-tree-name">{{ node.name }}</span>
            </div>
            <button
              v-else
              type="button"
              :data-file="node.filePath"
              class="demo-tree-file"
              :class="node.filePath === 'index.html' ? 'is-active' : ''"
              :style="`padding-left: ${node.depth * 12 + 8}px`"
              :aria-current="node.filePath === 'index.html' ? 'true' : 'false'"
            >
              <span class="demo-tree-file-left">
                <span class="demo-tree-glyph" aria-hidden="true">
                  <LuIcon v-if="node.lang === 'html'" name="code" :size="13" />
                  <LuIcon v-else-if="node.lang === 'css'" name="palette" :size="13" />
                  <LuIcon v-else name="file-text" :size="13" />
                </span>
                <span class="demo-tree-name">{{ node.name }}</span>
              </span>
              <span class="demo-tree-size">{{ node.sizeText }}</span>
            </button>
          </template>
        </aside>

        <div ref="distPanelsHost" class="demo-dist-panels">
          <div
            v-for="file in outputFiles"
            :data-panel="file.path"
            :style="file.path === 'index.html' ? undefined : 'display: none'"
          >
            <LuScrollbar axis="x" overscroll="auto">
              <div
                v-if="file.highlightedHtml"
                class="demo-shiki-wrap"
                v-html="file.highlightedHtml"
              ></div>
              <pre v-else class="demo-raw-code"><code>{{ file.code }}</code></pre>
            </LuScrollbar>
          </div>
        </div>
      </div>
    </template>
  </LuDemoBlock>
</template>

<style scoped>
.demo-tabs {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.demo-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: var(--ui-radius, 6px);
  background: transparent;
  color: var(--ui-gray, #767f90);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    border-color 0.15s ease;

  &:hover {
    color: var(--ui-heading, #1e2433);
    background-color: var(--ui-light, #f7f9fa);
  }

  &.is-active {
    background-color: var(--ui-list-selected);
    border-color: color-mix(in srgb, var(--ui-blue) 32%, transparent);
    color: var(--ui-blue);
    font-weight: 600;
  }
}

.demo-tab-chip {
  padding: 2px 6px;
  border-radius: 999px;
  font-family: var(--ui-font-mono, monospace);
  font-size: 11px;
  background-color: color-mix(in srgb, var(--ui-blue) 12%, transparent);
  color: var(--ui-blue);
}

.demo-file-label {
  font-family: var(--ui-font-mono, monospace);
  font-size: 12px;
  color: var(--ui-gray, #767f90);
}

.demo-code-meta {
  padding: 6px 18px;
  border-bottom: 1px solid var(--ui-light-border, #ededef);
  background-color: color-mix(in srgb, var(--ui-light, #f7f9fa) 60%, transparent);
  font-family: var(--ui-font-mono, monospace);
  font-size: 11px;
  color: var(--ui-gray, #767f90);
}

.demo-shiki-wrap {
  width: max-content;
  min-width: 100%;
}

.demo-shiki-wrap :deep(pre.shiki) {
  margin: 0;
  padding: 14px 18px 16px;
  background: transparent !important;
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-size: 13px;
  line-height: 1.65;
  overflow: visible;
}

.demo-shiki-wrap :deep(pre.shiki code) {
  font-family: inherit;
}

.demo-raw-code {
  margin: 0;
  width: max-content;
  min-width: 100%;
  padding: 14px 18px 16px;
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-size: 13px;
  line-height: 1.65;
  color: var(--ui-dark, #4c5161);
}

.demo-raw-code code {
  font-family: inherit;
}

.demo-dist {
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
}

.demo-dist-tree {
  padding: 8px;
  border-right: 1px solid var(--ui-light-border, #ededef);
  background-color: color-mix(in srgb, var(--ui-light, #f7f9fa) 70%, transparent);
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow-x: auto;
}

.demo-tree-folder {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px 4px 0;
  font-family: var(--ui-font-mono, monospace);
  font-size: 12px;
  color: var(--ui-gray, #767f90);
  user-select: none;
}

.demo-tree-file {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px 6px 0;
  border: 1px solid transparent;
  border-radius: var(--ui-radius, 6px);
  background: transparent;
  color: var(--ui-gray, #767f90);
  font-family: var(--ui-font-mono, monospace);
  font-size: 12px;
  text-align: left;
  cursor: pointer;

  &:hover {
    background-color: var(--ui-list-hover);
    color: var(--ui-heading, #1e2433);
  }

  &.is-active {
    background-color: var(--ui-list-selected);
    border-color: color-mix(in srgb, var(--ui-blue) 35%, transparent);
    color: var(--ui-blue);
    font-weight: 600;
  }
}

.demo-tree-file-left {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.demo-tree-glyph {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 14px;
  color: var(--ui-blue);
  opacity: 0.85;
}

.demo-tree-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.demo-tree-size {
  flex-shrink: 0;
  font-size: 11px;
  opacity: 0.78;
}

.demo-dist-panels {
  min-width: 0;
  overflow: hidden;
}

@media (max-width: 768px) {
  .demo-dist {
    grid-template-columns: 1fr;
  }

  .demo-dist-tree {
    border-right: 0;
    border-bottom: 1px solid var(--ui-light-border, #ededef);
  }
}
</style>
