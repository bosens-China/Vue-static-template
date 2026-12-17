<script setup lang="ts">
import { compileSfcBrowser, VueStaticCompileError } from '@vue-static-template/core/browser'
import { buildPreviewDoc, createPlaygroundEditor, formatJsSize } from 'site/playground/editor'
import {
  DEFAULT_PRESET_CODE,
  DEFAULT_PRESET_ID,
  DEFAULT_PRESET_SUMMARY,
  OUTPUT_TABS,
  PLAYGROUND_PRESETS,
  PRESET_TABS,
} from '@/playground/presets'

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
const previewFrame = useTemplateRef<HTMLIFrameElement>('previewFrame')

const copyLabel = computed(() => (copied.value ? '已复制' : '复制产物'))
const htmlDisplay = computed(() => compiledHtml.value || '<!-- 暂无 HTML 产物 -->')
const cssDisplay = computed(() => compiledCss.value || '/* 当前组件未定义样式块，产物为空。 */')
const jsDisplay = computed(
  () => compiledJs.value || '// 当前组件无动态状态或事件，编译产出 0 B JS。',
)

let currentSource = DEFAULT_PRESET_CODE
let compileTimer = 0
let compileSeq = 0

function isDarkMode(): boolean {
  return document.documentElement.classList.contains('dark')
}

function syncIframeTheme() {
  const win = previewFrame.value?.contentWindow
  if (!win) return
  win.postMessage({ type: 'vst-theme', dark: isDarkMode() }, '*')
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
    if (previewFrame.value) {
      previewFrame.value.srcdoc = buildPreviewDoc(result.html, result.css, result.js, isDarkMode())
    }
  } catch (err) {
    if (seq !== compileSeq) return
    compileState.value = 'error'
    statusText.value = '编译失败'
    if (err instanceof VueStaticCompileError) {
      const { code, file, line, column, message } = err.diagnostic
      errorCode.value = code
      errorLocation.value =
        line !== undefined ? `${file}:${line}${column !== undefined ? `:${column}` : ''}` : file
      errorMessage.value = message
    } else {
      errorCode.value = 'COMPILE_ERROR'
      errorLocation.value = 'Playground.vue'
      errorMessage.value = err instanceof Error ? err.message : String(err)
    }
  }
}

function scheduleCompile() {
  window.clearTimeout(compileTimer)
  compileTimer = window.setTimeout(() => {
    void runCompile()
  }, 150)
}

const editor = editorHost.value
  ? createPlaygroundEditor({
      parent: editorHost.value,
      initialDoc: currentSource,
      dark: isDarkMode(),
      onChange(nextCode: string) {
        currentSource = nextCode
        scheduleCompile()
      },
    })
  : null

function syncTheme() {
  const dark = isDarkMode()
  editor?.setDark(dark)
  syncIframeTheme()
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
  if (tab) activeTab.value = tab
}

function copyActiveOutput() {
  const text =
    activeTab.value === 'html'
      ? compiledHtml.value
      : activeTab.value === 'css'
        ? compiledCss.value
        : activeTab.value === 'js'
          ? compiledJs.value
          : ''
  if (!text || !navigator.clipboard) return
  navigator.clipboard.writeText(text).then(
    () => {
      copied.value = true
      window.setTimeout(() => {
        copied.value = false
      }, 1600)
    },
    () => undefined,
  )
}

const themeObserver = new MutationObserver(syncTheme)
themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
void runCompile()
</script>

<template>
  <main class="w-full max-w-[1680px] mx-auto px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
    <header
      class="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border border-border bg-card shadow-sm"
    >
      <div class="flex flex-wrap items-center gap-2.5 min-w-0">
        <div class="flex items-center gap-2 shrink-0">
          <span class="i-lucide-code-2 text-base text-primary" aria-hidden="true"></span>
          <h1 class="text-sm sm:text-base font-bold text-foreground tracking-tight m-0">
            在线游乐场
          </h1>
        </div>
        <span class="hidden sm:inline-block w-px h-4 bg-border" aria-hidden="true"></span>
        <div class="flex flex-wrap items-center gap-1" role="group" aria-label="示例预设">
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
        <span
          class="pg-status px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap"
          :class="{ 'is-ok': compileState === 'ok', 'is-err': compileState === 'error' }"
          >{{ statusText }}</span
        >
        <button
          type="button"
          class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-input bg-background text-muted-foreground hover:text-primary hover:border-primary text-xs font-medium cursor-pointer"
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
            <span class="text-xs font-mono font-semibold text-foreground shrink-0">
              Playground.vue
            </span>
          </div>
          <p class="text-xs text-muted-foreground m-0 truncate">{{ activePresetSummary }}</p>
        </div>
        <div
          ref="editorHost"
          class="pg-editor-host flex-1 min-h-[420px] lg:min-h-0 overflow-hidden bg-background"
        ></div>
      </div>

      <div
        class="flex flex-col min-h-[460px] lg:min-h-0 lg:h-full rounded-xl border border-border bg-card overflow-hidden shadow-sm"
      >
        <div
          class="px-3.5 py-1.5 border-b border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2 shrink-0"
        >
          <div role="tablist" aria-label="编译产物视图" class="flex flex-wrap items-center gap-1">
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
            class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-input bg-background text-muted-foreground hover:text-primary hover:border-primary text-xs font-medium cursor-pointer"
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
          class="p-3.5 border-b border-border bg-destructive/10 space-y-1.5 shrink-0"
        >
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-destructive/15 text-destructive"
              >{{ errorCode }}</span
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
            class="flex-1 flex items-center justify-center p-6 text-center text-sm text-muted-foreground"
          >
            修复左侧源码中的编译错误后，此处将自动恢复实时预览。
          </div>
          <pre
            v-show="activeTab === 'html'"
            class="pg-mono flex-1 min-h-0 m-0 p-4 overflow-auto font-mono text-xs leading-6 text-foreground whitespace-pre"
          ><code>{{ htmlDisplay }}</code></pre>
          <pre
            v-show="activeTab === 'css'"
            class="pg-mono flex-1 min-h-0 m-0 p-4 overflow-auto font-mono text-xs leading-6 text-foreground whitespace-pre"
          ><code>{{ cssDisplay }}</code></pre>
          <pre
            v-show="activeTab === 'js'"
            class="pg-mono flex-1 min-h-0 m-0 p-4 overflow-auto font-mono text-xs leading-6 text-foreground whitespace-pre"
          ><code>{{ jsDisplay }}</code></pre>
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
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: hsl(var(--muted-foreground));
  font-size: 12px;
  font-weight: 500;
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
  border-radius: 6px;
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
.pg-status {
  background-color: hsl(var(--secondary));
  color: hsl(var(--muted-foreground));
  &.is-ok {
    background-color: hsl(var(--primary-soft));
    color: hsl(var(--primary));
  }
  &.is-err {
    background-color: hsl(var(--destructive) / 0.14);
    color: hsl(var(--destructive));
  }
}
.pg-editor-host {
  display: flex;
  flex-direction: column;
}
.pg-mono {
  tab-size: 2;
}
</style>
