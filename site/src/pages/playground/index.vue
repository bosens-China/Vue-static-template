<script setup lang="ts">
import { compileSfcBrowser, VueStaticCompileError } from '@vue-static-template/core/browser'
import {
  DEFAULT_PRESET_CODE,
  DEFAULT_PRESET_ID,
  DEFAULT_PRESET_SUMMARY,
  OUTPUT_TABS,
  PLAYGROUND_PRESETS,
  PRESET_TABS,
} from '@/playground/presets'
import { PREVIEW_BASE_CSS, PREVIEW_THEME_SYNC_SCRIPT } from '@/playground/preview-shell'
import UiBadge from '@/components/ui/UiBadge.vue'

definePageMeta({
  title: '在线游乐场 · Vue Static Template',
  description:
    '在浏览器内实时编写并编译 Vue 3 单文件组件，即时查看运行预览与编译后的 HTML、CSS 和轻响应式 JS 产物。',
  lang: 'zh-CN',
})

const activePresetId = ref(DEFAULT_PRESET_ID)
const activePresetSummary = ref(DEFAULT_PRESET_SUMMARY)
const source = ref(DEFAULT_PRESET_CODE)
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

const editorEl = useTemplateRef<HTMLTextAreaElement>('editorEl')
const previewFrame = useTemplateRef<HTMLIFrameElement>('previewFrame')
const copyLabel = computed(() => (copied.value ? '已复制' : '复制产物'))
const htmlDisplay = computed(() => compiledHtml.value || '<!-- 暂无 HTML 产物 -->')
const cssDisplay = computed(() => compiledCss.value || '/* 当前组件未定义样式块，产物为空。 */')
const jsDisplay = computed(
  () => compiledJs.value || '// 当前组件无动态状态或事件，编译产出 0 B JS。',
)
const SCRIPT_CLOSE = '<' + '/script>'
let compileTimer = 0
let compileSeq = 0

function escapeCloseTag(code: string, tag: string): string {
  return code.replace(new RegExp(`<\\/${tag}`, 'gi'), `<\\/${tag}`)
}
function buildPreviewDoc(html: string, css: string, js: string, isDark: boolean): string {
  const safeCss = escapeCloseTag(css, 'style')
  const safeJs = escapeCloseTag(js, 'script')
  const styleBlock = safeCss.trim() ? `<style>${safeCss}</style>` : ''
  const scriptBlock = safeJs.trim() ? `<script type="module">\n${safeJs}\n${SCRIPT_CLOSE}` : ''
  return `<!doctype html><html lang="zh-CN"${isDark ? ' class="dark"' : ''}><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><style>${PREVIEW_BASE_CSS}</style>${styleBlock}<script>${PREVIEW_THEME_SYNC_SCRIPT}${SCRIPT_CLOSE}</head><body>${html}${scriptBlock}</body></html>`
}
function formatJsSize(text: string): string {
  const bytes = new TextEncoder().encode(text).length
  if (bytes === 0) return '0 B JS'
  return bytes < 1024 ? `轻量 JS ${bytes} B` : `轻量 JS ${(bytes / 1024).toFixed(1)} kB`
}

function syncIframeTheme() {
  const win = previewFrame.value?.contentWindow
  if (!win) return
  win.postMessage(
    { type: 'vst-theme', dark: document.documentElement.classList.contains('dark') },
    '*',
  )
}

async function runCompile() {
  const seq = ++compileSeq
  const startedAt = performance.now()
  try {
    const result = await compileSfcBrowser(source.value, 'Playground.vue', { format: true })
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
      const dark = document.documentElement.classList.contains('dark')
      previewFrame.value.srcdoc = buildPreviewDoc(result.html, result.css, result.js, dark)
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

function selectPreset(presetId: string) {
  const found = PLAYGROUND_PRESETS.find((item) => item.id === presetId)
  if (!found) return
  window.clearTimeout(compileTimer)
  activePresetId.value = found.id
  activePresetSummary.value = found.summary
  source.value = found.code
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

function handleEditorKeydown(event: KeyboardEvent) {
  if (event.key !== 'Tab' || !editorEl.value) return
  event.preventDefault()
  const el = editorEl.value
  const start = el.selectionStart
  source.value = `${el.value.slice(0, start)}  ${el.value.slice(el.selectionEnd)}`
  el.selectionStart = el.selectionEnd = start + 2
  scheduleCompile()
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

const themeObserver = new MutationObserver(syncIframeTheme)
themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
void runCompile()
</script>

<template>
  <main class="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-5">
    <header class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-3">
          <UiBadge variant="soft">浏览器实时编译器</UiBadge>
          <a
            href="../docs/introduction.html"
            class="text-xs text-muted-foreground hover:text-primary no-underline"
          >
            ← 返回文档
          </a>
        </div>
        <span class="text-xs font-mono text-muted-foreground"
          >@vue-static-template/core/browser</span
        >
      </div>
      <h1 class="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight m-0">
        在线游乐场
      </h1>
      <p class="text-sm sm:text-base text-muted-foreground leading-relaxed m-0">
        直接在浏览器中编写 Vue 3 单文件组件，即时查看沙箱预览与编译后的 HTML、CSS 和原生 JS 产物。
      </p>

      <div
        class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/30"
      >
        <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="示例预设">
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
        <p class="text-xs text-muted-foreground m-0">{{ activePresetSummary }}</p>
      </div>
    </header>

    <section class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
      <div class="flex flex-col rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        <div
          class="px-4 py-2.5 border-b border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2"
        >
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="i-lucide-file-code-2 text-base text-primary" aria-hidden="true"></span>
            <span class="text-xs font-mono font-semibold text-foreground">Playground.vue</span>
            <span
              class="pg-status px-2 py-0.5 rounded-full text-[11px] font-medium"
              :class="{ 'is-ok': compileState === 'ok', 'is-err': compileState === 'error' }"
              >{{ statusText }}</span
            >
          </div>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-input bg-background text-muted-foreground hover:text-primary hover:border-primary text-xs font-medium cursor-pointer"
            @click="resetPreset"
          >
            <span class="i-lucide-rotate-ccw text-xs" aria-hidden="true"></span>
            <span>重置示例</span>
          </button>
        </div>
        <textarea
          ref="editorEl"
          v-model="source"
          spellcheck="false"
          autocapitalize="off"
          autocomplete="off"
          aria-label="Vue SFC 源码编辑器"
          class="pg-mono w-full flex-1 min-h-[420px] lg:min-h-[560px] p-4 font-mono text-xs sm:text-[13px] leading-6 text-foreground bg-background resize-y lg:resize-none focus:outline-none"
          @input="scheduleCompile"
          @keydown="handleEditorKeydown"
        ></textarea>
      </div>

      <div class="flex flex-col rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        <div
          class="px-3 sm:px-4 py-2 border-b border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2"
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
          class="p-4 border-b border-border bg-destructive/10 space-y-1.5"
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

        <div class="flex-1 flex flex-col min-h-[420px] lg:min-h-[560px] bg-background">
          <iframe
            ref="previewFrame"
            v-show="activeTab === 'preview' && compileState !== 'error'"
            title="实时预览"
            sandbox="allow-scripts"
            class="w-full flex-1 min-h-[420px] lg:min-h-[560px] border-0 bg-background"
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
            class="pg-mono flex-1 m-0 p-4 overflow-auto font-mono text-xs leading-6 text-foreground whitespace-pre"
          ><code>{{ htmlDisplay }}</code></pre>
          <pre
            v-show="activeTab === 'css'"
            class="pg-mono flex-1 m-0 p-4 overflow-auto font-mono text-xs leading-6 text-foreground whitespace-pre"
          ><code>{{ cssDisplay }}</code></pre>
          <pre
            v-show="activeTab === 'js'"
            class="pg-mono flex-1 m-0 p-4 overflow-auto font-mono text-xs leading-6 text-foreground whitespace-pre"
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
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: hsl(var(--muted-foreground));
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  &:hover {
    color: hsl(var(--foreground));
    background-color: hsl(var(--background));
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
.pg-mono {
  tab-size: 2;
}
</style>
