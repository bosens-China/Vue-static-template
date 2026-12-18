<script setup lang="ts">
import { compileSfcBrowser, VueStaticCompileError } from '@vue-static-template/core/browser'
import { computed, definePageMeta, ref, useTemplateRef } from 'vite-plugin-vue-static'
import {
  buildPreviewDoc,
  copyTextWithReset,
  createOutputViewer,
  createPlaygroundEditor,
  formatCompileError,
  formatJsSize,
  isDarkDocument,
  postPreviewTheme,
  resolveOutputContent,
} from 'site/playground/editor'
import {
  DEFAULT_PRESET_CODE,
  DEFAULT_PRESET_ID,
  DEFAULT_PRESET_SUMMARY,
  OUTPUT_TABS,
  PLAYGROUND_PRESETS,
  PRESET_TABS,
} from '@/playground/presets'
import UiAlert from '@/components/ui/UiAlert.vue'
import UiBadge from '@/components/ui/UiBadge.vue'

definePageMeta({
  title: '在线游乐场 · Vue Static Template',
  description:
    '在浏览器内实时编写并编译 Vue 3 单文件组件，即时查看运行预览与编译后的 HTML、CSS 和轻响应式 JS 产物。',
  lang: 'zh-CN',
})

const activePresetId = ref(DEFAULT_PRESET_ID)
const activePresetSummary = ref(DEFAULT_PRESET_SUMMARY)
const activeTab = ref('preview')
const compiledHtml = ref('')
const compiledCss = ref('')
const compiledJs = ref('')
const compileState = ref('compiling')
const statusText = ref('正在初始化编译器⋯⋯')
const errorCode = ref('')
const errorLocation = ref('')
const errorMessage = ref('')
const copied = ref(false)

const editorHost = useTemplateRef<HTMLDivElement>('editorHost')
const outputHost = useTemplateRef<HTMLDivElement>('outputHost')
const previewFrame = useTemplateRef<HTMLIFrameElement>('previewFrame')
const copyLabel = computed(() => (copied.value ? '已复制' : '复制产物'))

let currentSource = DEFAULT_PRESET_CODE
let compileTimer = 0
let compileSeq = 0

function syncIframeTheme() {
  postPreviewTheme(previewFrame.value, isDarkDocument())
}

const editor = editorHost.value
  ? createPlaygroundEditor({
      parent: editorHost.value,
      initialDoc: currentSource,
      dark: isDarkDocument(),
      onChange(nextCode: string) {
        currentSource = nextCode
        window.clearTimeout(compileTimer)
        compileTimer = window.setTimeout(() => void runCompile(), 150)
      },
    })
  : null

const outputViewer = outputHost.value
  ? createOutputViewer({
      parent: outputHost.value,
      initialDoc: '<!-- 正在编译⋯⋯ -->',
      language: 'html',
      dark: isDarkDocument(),
    })
  : null

function syncOutputViewer() {
  const tab = activeTab.value
  if (!outputViewer || (tab !== 'html' && tab !== 'css' && tab !== 'js')) return
  const doc = resolveOutputContent(tab, compiledHtml.value, compiledCss.value, compiledJs.value)
  outputViewer.setContent(doc, tab)
}

async function runCompile() {
  const seq = ++compileSeq
  const startedAt = performance.now()
  try {
    const result = await compileSfcBrowser(currentSource, 'Playground.vue', { format: true })
    if (seq !== compileSeq) return
    const elapsed = Math.max(1, Math.round(performance.now() - startedAt))
    compiledHtml.value = result.html
    compiledCss.value = result.css
    compiledJs.value = result.js
    errorCode.value = ''
    errorLocation.value = ''
    errorMessage.value = ''
    compileState.value = 'ok'
    statusText.value = `编译成功 · ${elapsed} ms · ${formatJsSize(result.js)}`
    syncOutputViewer()
    if (previewFrame.value) {
      previewFrame.value.srcdoc = buildPreviewDoc(
        result.html,
        result.css,
        result.js,
        isDarkDocument(),
      )
    }
  } catch (err) {
    if (seq !== compileSeq) return
    const formatted = formatCompileError(
      err instanceof VueStaticCompileError ? err.diagnostic : err,
    )
    compileState.value = 'error'
    statusText.value = '编译失败'
    errorCode.value = formatted.code
    errorLocation.value = formatted.location
    errorMessage.value = formatted.message
  }
}

function selectPreset(presetId: string) {
  const found = PLAYGROUND_PRESETS.find((item) => item.id === presetId)
  if (!found) return
  window.clearTimeout(compileTimer)
  activePresetId.value = found.id
  activePresetSummary.value = found.summary
  currentSource = found.code
  editor?.setValue(found.code)
  copied.value = false
  void runCompile()
}

function resetPreset() {
  selectPreset(activePresetId.value)
}

function handlePresetClick(event: Event) {
  const id = (event.currentTarget as HTMLElement | null)?.dataset.preset
  if (id) selectPreset(id)
}

function handleTabClick(event: Event) {
  const tab = (event.currentTarget as HTMLElement | null)?.dataset.tab
  if (!tab) return
  activeTab.value = tab
  copied.value = false
  if (tab !== 'preview') {
    syncOutputViewer()
    window.requestAnimationFrame(() => outputViewer?.refresh())
  }
}

function copyActiveOutput() {
  const map: Record<string, string> = {
    html: compiledHtml.value,
    css: compiledCss.value,
    js: compiledJs.value,
  }
  copyTextWithReset(map[activeTab.value] ?? '', (v) => {
    copied.value = v
  })
}

function syncTheme() {
  const dark = isDarkDocument()
  editor?.setDark(dark)
  outputViewer?.setDark(dark)
  syncIframeTheme()
}

const themeObserver = new MutationObserver(syncTheme)
themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
void runCompile()
</script>

<template>
  <main class="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 lg:py-5 flex flex-col gap-3">
    <header
      class="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border border-border bg-card shadow-sm"
    >
      <div class="flex flex-wrap items-center gap-2.5 min-w-0">
        <div class="flex items-center gap-2 shrink-0">
          <span class="i-lucide-code-2 text-base text-primary" aria-hidden="true"></span>
          <h1 class="text-sm sm:text-base font-bold text-foreground tracking-tight m-0">
            在线游乐场
          </h1>
          <UiBadge variant="soft">Playground</UiBadge>
        </div>
        <span class="hidden sm:inline-block w-px h-4 bg-border" aria-hidden="true"></span>
        <div
          class="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-muted/50 border border-border/60"
          role="group"
          aria-label="示例预设"
        >
          <button
            v-for="tab in PRESET_TABS"
            type="button"
            class="pg-btn"
            :data-preset="tab.id"
            :class="{ 'is-active': activePresetId === tab.id }"
            :aria-pressed="activePresetId === tab.id ? 'true' : 'false'"
            @click="handlePresetClick"
          >
            <span>{{ tab.label }}</span>
            <span v-if="tab.chip" class="pg-chip">{{ tab.chip }}</span>
          </button>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <span v-show="compileState === 'compiling'" class="inline-flex">
          <UiBadge variant="secondary">{{ statusText }}</UiBadge>
        </span>
        <span v-show="compileState === 'ok'" class="inline-flex">
          <UiBadge variant="soft">{{ statusText }}</UiBadge>
        </span>
        <span v-show="compileState === 'error'" class="inline-flex">
          <UiBadge variant="destructive">{{ statusText }}</UiBadge>
        </span>
        <button
          type="button"
          class="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md border border-input bg-background text-foreground hover:bg-accent hover:text-accent-foreground text-xs font-medium cursor-pointer"
          @click="resetPreset"
        >
          <span class="i-lucide-rotate-ccw text-xs" aria-hidden="true"></span>
          <span>重置示例</span>
        </button>
      </div>
    </header>

    <section
      class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch lg:h-[calc(100vh-11rem)] min-h-[560px]"
    >
      <div
        class="flex flex-col min-h-[460px] lg:min-h-0 lg:h-full rounded-xl border border-border bg-card overflow-hidden shadow-sm"
      >
        <div
          class="px-3.5 py-2 border-b border-border bg-muted/40 flex items-center justify-between gap-2 shrink-0"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span
              class="i-lucide-file-code-2 text-base text-primary shrink-0"
              aria-hidden="true"
            ></span>
            <span class="text-xs font-mono font-semibold text-foreground shrink-0"
              >Playground.vue</span
            >
          </div>
          <p class="text-xs text-muted-foreground m-0 truncate">{{ activePresetSummary }}</p>
        </div>
        <div
          ref="editorHost"
          class="flex flex-col flex-1 min-h-[420px] lg:min-h-0 overflow-hidden bg-background"
        ></div>
      </div>

      <div
        class="flex flex-col min-h-[460px] lg:min-h-0 lg:h-full rounded-xl border border-border bg-card overflow-hidden shadow-sm"
      >
        <div
          class="px-3.5 py-1.5 border-b border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2 shrink-0"
        >
          <div
            role="tablist"
            aria-label="编译产物视图"
            class="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-muted/60 border border-border/60"
          >
            <button
              v-for="tab in OUTPUT_TABS"
              type="button"
              role="tab"
              class="pg-btn pg-tab"
              :data-tab="tab.id"
              :class="{ 'is-active': activeTab === tab.id }"
              :aria-selected="activeTab === tab.id ? 'true' : 'false'"
              @click="handleTabClick"
            >
              {{ tab.label }}
            </button>
          </div>
          <button
            v-show="activeTab !== 'preview'"
            type="button"
            class="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md border border-input bg-background text-foreground hover:bg-accent hover:text-accent-foreground text-xs font-medium cursor-pointer"
            @click="copyActiveOutput"
          >
            <span v-show="!copied" class="i-lucide-copy text-xs" aria-hidden="true"></span>
            <span
              v-show="copied"
              class="i-lucide-check text-xs text-primary"
              aria-hidden="true"
            ></span>
            <span>{{ copyLabel }}</span>
          </button>
        </div>

        <div
          v-show="compileState === 'error'"
          role="alert"
          class="p-3.5 border-b border-destructive/30 bg-destructive/10 space-y-1.5 shrink-0"
        >
          <div class="flex flex-wrap items-center gap-2">
            <UiBadge variant="destructive"
              ><span class="font-mono">{{ errorCode }}</span></UiBadge
            >
            <span class="font-mono text-xs text-muted-foreground">{{ errorLocation }}</span>
          </div>
          <p class="text-xs sm:text-sm leading-relaxed text-foreground m-0">{{ errorMessage }}</p>
        </div>

        <div class="flex-1 min-h-[420px] lg:min-h-0 flex flex-col overflow-hidden bg-background">
          <iframe
            ref="previewFrame"
            v-show="activeTab === 'preview' && compileState !== 'error'"
            title="实时预览"
            sandbox="allow-scripts"
            class="w-full flex-1 min-h-[420px] lg:min-h-0 border-0 bg-background"
            @load="syncIframeTheme"
          ></iframe>
          <div
            v-show="activeTab === 'preview' && compileState === 'error'"
            class="flex-1 flex items-center justify-center p-6"
          >
            <div class="max-w-md w-full">
              <UiAlert
                variant="destructive"
                title="实时预览已暂停"
                description="修复左侧源码中的编译错误后，此处将自动恢复实时预览。"
              />
            </div>
          </div>
          <div
            ref="outputHost"
            v-show="activeTab !== 'preview'"
            class="flex flex-col flex-1 min-h-[420px] lg:min-h-0 overflow-hidden bg-background"
          ></div>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.pg-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: hsl(var(--muted-foreground));
  font: 500 12px/1.2 inherit;
  cursor: pointer;
  &:hover {
    color: hsl(var(--foreground));
    background-color: hsl(var(--muted));
  }
  &.is-active {
    background-color: hsl(var(--background));
    border-color: hsl(var(--primary) / 0.45);
    color: hsl(var(--primary));
    font-weight: 600;
  }
}
.pg-tab {
  padding: 4px 10px;
  &.is-active {
    border-color: hsl(var(--border));
  }
}
.pg-chip {
  font:
    500 10px ui-monospace,
    SFMono-Regular,
    Menlo,
    monospace;
  padding: 1px 6px;
  border-radius: 999px;
  background-color: hsl(var(--primary-soft));
  color: hsl(var(--primary));
}
</style>
