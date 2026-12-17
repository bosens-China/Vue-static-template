<script setup lang="ts">
import UiBadge from './ui/UiBadge.vue'

const {
  title,
  description = '',
  code,
  highlightedCode = '',
  compiledHtml = '',
  highlightedCompiledHtml = '',
  compiledCss = '',
  highlightedCompiledCss = '',
  compiledJs = '',
  highlightedCompiledJs = '',
  badge = '',
  defaultExpanded = false,
} = defineProps<{
  title: string
  description?: string
  code: string
  highlightedCode?: string
  compiledHtml?: string
  highlightedCompiledHtml?: string
  compiledCss?: string
  highlightedCompiledCss?: string
  compiledJs?: string
  highlightedCompiledJs?: string
  badge?: string
  defaultExpanded?: boolean
}>()

const hasCompiledHtml = Boolean(compiledHtml.trim() || highlightedCompiledHtml.trim())
const hasCompiledCss = Boolean(compiledCss.trim() || highlightedCompiledCss.trim())
const hasCompiledJs = Boolean(compiledJs.trim() || highlightedCompiledJs.trim())

const showCode = ref(defaultExpanded)
const activeTab = ref('vue')
const copied = ref(false)
const vuePanel = useTemplateRef('vuePanel')
const htmlPanel = useTemplateRef('htmlPanel')
const cssPanel = useTemplateRef('cssPanel')
const jsPanel = useTemplateRef('jsPanel')

const toggleLabel = computed(() => (showCode.value ? '收起源码' : '查看源码'))
const copyLabel = computed(() => (copied.value ? '已复制' : '复制代码'))
const activeLang = computed(() => activeTab.value)

function toggleCode() {
  showCode.value = !showCode.value
}

function selectVue() {
  activeTab.value = 'vue'
}

function selectHtml() {
  activeTab.value = 'html'
}

function selectCss() {
  activeTab.value = 'css'
}

function selectJs() {
  activeTab.value = 'js'
}

function copyCode() {
  const panel =
    activeTab.value === 'html'
      ? htmlPanel.value
      : activeTab.value === 'css'
        ? cssPanel.value
        : activeTab.value === 'js'
          ? jsPanel.value
          : vuePanel.value
  const text = panel?.textContent ?? ''
  if (!text || !navigator.clipboard) return
  navigator.clipboard
    .writeText(text)
    .then(() => {
      copied.value = true
      setTimeout(() => {
        copied.value = false
      }, 1600)
    })
    .catch(() => undefined)
}
</script>

<template>
  <section
    class="demo-block rounded-2xl border border-border bg-card text-card-foreground overflow-hidden shadow-sm"
  >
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
        <button
          type="button"
          :title="toggleLabel"
          :aria-label="toggleLabel"
          :aria-expanded="showCode ? 'true' : 'false'"
          class="demo-icon-btn inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg border border-input bg-background text-muted-foreground text-xs font-medium cursor-pointer"
          :class="{ 'demo-icon-active': showCode }"
          @click="toggleCode"
        >
          <span class="i-lucide-code-2 text-base" aria-hidden="true"></span>
          <span class="hidden sm:inline">{{ toggleLabel }}</span>
        </button>
        <button
          type="button"
          :title="copyLabel"
          :aria-label="copyLabel"
          class="demo-icon-btn inline-flex items-center justify-center w-8 h-8 rounded-lg border border-input bg-background text-muted-foreground cursor-pointer"
          :class="{ 'demo-icon-active': copied }"
          @click="copyCode"
        >
          <span v-show="!copied" class="i-lucide-copy text-base" aria-hidden="true"></span>
          <span v-show="copied" class="i-lucide-check text-base" aria-hidden="true"></span>
        </button>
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
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'vue' ? 'true' : 'false'"
            class="demo-tab-btn inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
            :class="{ 'demo-tab-active': activeTab === 'vue' }"
            @click="selectVue"
          >
            Vue SFC 源码
          </button>
          <button
            type="button"
            role="tab"
            :hidden="!hasCompiledHtml"
            :aria-selected="activeTab === 'html' ? 'true' : 'false'"
            class="demo-tab-btn inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
            :class="{ 'demo-tab-active': activeTab === 'html' }"
            @click="selectHtml"
          >
            编译后 HTML
          </button>
          <button
            type="button"
            role="tab"
            :hidden="!hasCompiledCss"
            :aria-selected="activeTab === 'css' ? 'true' : 'false'"
            class="demo-tab-btn inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
            :class="{ 'demo-tab-active': activeTab === 'css' }"
            @click="selectCss"
          >
            编译后 CSS
          </button>
          <button
            type="button"
            role="tab"
            :hidden="!hasCompiledJs"
            :aria-selected="activeTab === 'js' ? 'true' : 'false'"
            class="demo-tab-btn inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
            :class="{ 'demo-tab-active': activeTab === 'js' }"
            @click="selectJs"
          >
            编译后 JS
          </button>
        </div>
        <span class="uppercase font-mono text-[11px] text-muted-foreground">{{ activeLang }}</span>
      </div>

      <div ref="vuePanel" v-show="activeTab === 'vue'" role="tabpanel">
        <div v-if="highlightedCode" v-html="highlightedCode"></div>
        <pre
          v-else
          class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-foreground m-0"
          >{{ code }}</pre>
      </div>

      <div ref="htmlPanel" v-show="activeTab === 'html'" role="tabpanel">
        <div v-if="highlightedCompiledHtml" v-html="highlightedCompiledHtml"></div>
        <pre
          v-else-if="compiledHtml"
          class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-foreground m-0"
          >{{ compiledHtml }}</pre>
      </div>

      <div ref="cssPanel" v-show="activeTab === 'css'" role="tabpanel">
        <div v-if="highlightedCompiledCss" v-html="highlightedCompiledCss"></div>
        <pre
          v-else-if="compiledCss"
          class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-foreground m-0"
          >{{ compiledCss }}</pre>
      </div>

      <div ref="jsPanel" v-show="activeTab === 'js'" role="tabpanel">
        <div v-if="highlightedCompiledJs" v-html="highlightedCompiledJs"></div>
        <pre
          v-else-if="compiledJs"
          class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-foreground m-0"
          >{{ compiledJs }}</pre>
      </div>
    </div>
  </section>
</template>

<style scoped>
.demo-icon-btn {
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    color 0.15s ease;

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
  border: 1px solid transparent;
  background: transparent;
  color: hsl(var(--muted-foreground));
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    border-color 0.15s ease;

  &[hidden] {
    display: none;
  }

  &:hover {
    color: hsl(var(--foreground));
  }

  &.demo-tab-active {
    background-color: hsl(var(--background));
    border-color: hsl(var(--border));
    color: hsl(var(--primary));
  }
}
</style>
