<script setup lang="ts">
import '@/styles/playground.css'
import {
  computed,
  definePageMeta,
  href,
  ref,
  usePage,
  useTemplateRef,
} from 'vite-plugin-vue-static'
import { compileSfcBrowser, VueStaticCompileError } from '@vue-static-template/core/browser'
import EditorialLayout from '@/components/editorial/EditorialLayout.vue'
import { getSiteUi } from '@/i18n'
import { enPlaygroundPresets, enPlaygroundUi } from '@/i18n/en'
import {
  buildDistFilesFromSfc,
  buildPreviewDoc,
  formatCompileError,
  formatDistSummary,
  formatJsSize,
  isDarkDocument,
  mountPlaygroundWorkspace,
  renderDistTree,
  type DistOutputFile,
} from '@/playground/editor'
import {
  DEFAULT_PRESET_ID,
  DEFAULT_PRESET_SUMMARY,
  OUTPUT_TABS,
  PLAYGROUND_PRESETS,
  PRESET_TABS,
} from '@/playground/presets'

const page = usePage()
const isEn = page.locale === 'en'
const ui = getSiteUi(page.locale)
const docsHref = href('/docs/[slug]', { slug: 'introduction' })
const playgroundHref = href('/playground/')

const frameworkLinks = [
  { label: ui.nav.docs, href: docsHref },
  { label: ui.nav.api, href: href('/api/') },
]

definePageMeta({
  title: isEn ? enPlaygroundUi.metaTitle : '在线游乐场 · Vue Static Template',
  description: isEn
    ? enPlaygroundUi.metaDescription
    : '在浏览器内实时编写并编译 Vue 3 SFC，查看运行预览与完整 dist/ 目录产物。',
})

const localizedPresets = PLAYGROUND_PRESETS.map((item) => {
  const en = isEn ? enPlaygroundPresets[item.id] : undefined
  return {
    ...item,
    label: en?.label ?? item.label,
    badge: en ? (en.chip ?? '') : item.badge,
    summary: en?.summary ?? item.summary,
  }
})

const presetOptions = PRESET_TABS.map((item) => {
  const en = isEn ? enPlaygroundPresets[item.id] : undefined
  const label = en?.label ?? item.label
  const chip = en ? en.chip : item.chip
  return {
    value: item.id,
    label: chip ? `${label} (${chip})` : label,
  }
})

const outputOptions = OUTPUT_TABS.map((item) => ({
  value: item.id,
  label: isEn
    ? item.id === 'preview'
      ? enPlaygroundUi.tabPreview
      : enPlaygroundUi.tabDist
    : item.label,
}))

const copyButtonLabel = isEn ? enPlaygroundUi.copyButton : '复制当前文件'
const copiedButtonLabel = isEn ? enPlaygroundUi.copiedButton : '已复制'
const compileSuccessPrefix = isEn ? enPlaygroundUi.compileSuccessPrefix : '编译成功'
const compileFailedStatus = isEn ? enPlaygroundUi.compileFailedStatus : '编译失败'

const activePresetId = ref(DEFAULT_PRESET_ID)
const activePresetSummary = ref(localizedPresets[0]?.summary ?? DEFAULT_PRESET_SUMMARY)
const activeTab = ref('preview')
const activeFileMeta = ref('dist/index.html')
const distSummary = ref('')
const compileState = ref('compiling')
const statusText = ref(isEn ? enPlaygroundUi.initializingStatus : '正在初始化编译器⋯⋯')
const errorHeader = ref('')
const errorMessage = ref('')
const copied = ref(false)
let copyTimer: number | undefined

const editorHost = useTemplateRef<HTMLDivElement>('editorHost')
const treeHost = useTemplateRef<HTMLDivElement>('treeHost')
const outputHost = useTemplateRef<HTMLDivElement>('outputHost')
const previewFrame = useTemplateRef<HTMLIFrameElement>('previewFrame')
const copyLabel = computed(() => (copied.value ? copiedButtonLabel : copyButtonLabel))

let currentSource = PLAYGROUND_PRESETS[0]!.code
let activeFilePath = 'index.html'
let currentDistFiles: DistOutputFile[] = []
let compileTimer = 0
let compileSeq = 0

function resetCopied() {
  if (copyTimer !== undefined) {
    window.clearTimeout(copyTimer)
    copyTimer = undefined
  }
  copied.value = false
}

const { editor, outputViewer, syncIframeTheme } = mountPlaygroundWorkspace({
  editorHost: editorHost.value,
  outputHost: outputHost.value,
  previewFrame: previewFrame.value,
  initialDoc: currentSource,
  onSourceChange(nextCode: string) {
    currentSource = nextCode
    compileSeq += 1
    window.clearTimeout(compileTimer)
    compileTimer = window.setTimeout(() => void runCompile(), 150)
  },
})

function selectDistFile(filePath: string) {
  const target =
    currentDistFiles.find((file) => file.path === filePath) ?? currentDistFiles[0] ?? null
  if (!target) return
  activeFilePath = target.path
  activeFileMeta.value = `dist/${target.path} · ${target.sizeText}`
  resetCopied()
  if (treeHost.value) {
    renderDistTree({
      host: treeHost.value,
      files: currentDistFiles,
      activePath: target.path,
      onSelect: selectDistFile,
    })
  }
  outputViewer?.setContent(target.code, target.lang)
  window.requestAnimationFrame(() => outputViewer?.refresh())
}

async function runCompile() {
  const seq = ++compileSeq
  const startedAt = performance.now()
  try {
    const result = await compileSfcBrowser(currentSource, 'Playground.vue', { format: true })
    if (seq !== compileSeq) return
    const preset = localizedPresets.find((item) => item.id === activePresetId.value)
    const elapsed = Math.max(1, Math.round(performance.now() - startedAt))
    currentDistFiles = buildDistFilesFromSfc({
      title: `${preset?.label ?? 'Playground'} · Vue Static Template`,
      pageSlug: 'index',
      html: result.html,
      css: result.css,
      js: result.js,
    })
    distSummary.value = formatDistSummary(currentDistFiles, isEn)
    errorHeader.value = ''
    errorMessage.value = ''
    compileState.value = 'ok'
    statusText.value = `${compileSuccessPrefix} · ${elapsed} ms · ${formatJsSize(result.js, isEn)}`
    selectDistFile(activeFilePath)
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
    statusText.value = compileFailedStatus
    errorHeader.value = `${formatted.code} · ${formatted.location}`
    errorMessage.value = formatted.message
  }
}

function selectPreset(presetId: string) {
  const found = localizedPresets.find((item) => item.id === presetId)
  if (!found) return
  window.clearTimeout(compileTimer)
  activePresetId.value = found.id
  activePresetSummary.value = found.summary
  currentSource = found.code
  editor?.setValue(found.code)
  resetCopied()
  void runCompile()
}

function resetPreset() {
  selectPreset(activePresetId.value)
}

function handleTabChange(tab: string) {
  activeTab.value = tab
  resetCopied()
  if (tab === 'dist') selectDistFile(activeFilePath)
}

async function copyActiveOutput() {
  const text =
    (currentDistFiles.find((file) => file.path === activeFilePath) ?? currentDistFiles[0])?.code ??
    ''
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

void runCompile()
</script>

<template>
  <EditorialLayout
    siteBrand="framework"
    :siteName="isEn ? 'Playground' : '游乐场'"
    :siteHref="playgroundHref"
    :navLinks="frameworkLinks"
    :sidebarGroups="[]"
    :sidebarAriaLabel="isEn ? 'Playground' : '游乐场'"
    :mobileTitle="isEn ? 'Playground' : '游乐场'"
    :mobileAriaLabel="isEn ? 'Playground' : '游乐场'"
    :hideSidebar="true"
    :hideFooter="true"
  >
    <main class="pg-shell">
      <div class="pg-root">
        <header class="pg-toolbar">
          <div class="pg-toolbar-left">
            <h1 class="pg-title">{{ isEn ? enPlaygroundUi.title : '在线游乐场' }}</h1>
            <span class="pg-divider" aria-hidden="true"></span>
            <div
              class="pg-seg"
              role="radiogroup"
              :aria-label="isEn ? enPlaygroundUi.presetAriaLabel : '示例预设'"
            >
              <button
                v-for="opt in presetOptions"
                :key="opt.value"
                type="button"
                role="radio"
                class="pg-seg-item"
                :class="activePresetId === opt.value ? 'is-active' : undefined"
                :aria-checked="activePresetId === opt.value ? 'true' : 'false'"
                @click="selectPreset(opt.value)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div class="pg-toolbar-right">
            <span class="pg-status" :class="'is-' + compileState">
              <span class="pg-status-dot" aria-hidden="true"></span>
              <span>{{ statusText }}</span>
            </span>
            <button type="button" class="pg-ghost-btn" @click="resetPreset">
              <svg class="pg-svg" width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" />
              </svg>
              <span>{{ isEn ? enPlaygroundUi.resetButton : '重置示例' }}</span>
            </button>
          </div>
        </header>

        <section class="pg-grid">
          <div class="pg-panel pg-panel--editor">
            <div class="pg-panel-head">
              <span class="pg-file-title">Playground.vue</span>
              <p class="pg-preset-summary">{{ activePresetSummary }}</p>
            </div>
            <div ref="editorHost" class="pg-editor-host"></div>
          </div>

          <div class="pg-panel pg-panel--output">
            <div class="pg-panel-head">
              <div class="pg-output-tabs">
                <div
                  class="pg-seg"
                  role="radiogroup"
                  :aria-label="isEn ? enPlaygroundUi.outputAriaLabel : '编译产物视图'"
                >
                  <button
                    v-for="opt in outputOptions"
                    :key="opt.value"
                    type="button"
                    role="radio"
                    class="pg-seg-item"
                    :class="activeTab === opt.value ? 'is-active' : undefined"
                    :aria-checked="activeTab === opt.value ? 'true' : 'false'"
                    @click="handleTabChange(opt.value)"
                  >
                    {{ opt.label }}
                  </button>
                </div>
                <span v-show="distSummary" class="pg-dist-chip">{{ distSummary }}</span>
              </div>
              <button
                v-show="activeTab === 'dist'"
                type="button"
                class="pg-ghost-btn"
                @click="copyActiveOutput"
              >
                <svg
                  v-show="!copied"
                  class="pg-svg"
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M9 9h13v13H9zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                <svg
                  v-show="copied"
                  class="pg-svg"
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span>{{ copyLabel }}</span>
              </button>
            </div>

            <div v-show="compileState === 'error'" class="pg-error-bar" role="alert">
              <div class="pg-alert">
                <p class="pg-alert-title">{{ errorHeader }}</p>
                <p class="pg-alert-desc">{{ errorMessage }}</p>
              </div>
            </div>

            <div class="pg-output-stage">
              <iframe
                ref="previewFrame"
                :title="isEn ? enPlaygroundUi.previewTitle : '实时预览'"
                sandbox="allow-scripts"
                class="pg-iframe"
                @load="syncIframeTheme"
              ></iframe>

              <div v-show="activeTab === 'preview' && compileState === 'error'" class="pg-overlay">
                <div class="pg-alert pg-alert--center">
                  <p class="pg-alert-title">
                    {{ isEn ? enPlaygroundUi.previewPausedTitle : '实时预览已暂停' }}
                  </p>
                  <p class="pg-alert-desc">
                    {{
                      isEn
                        ? enPlaygroundUi.previewPausedDescription
                        : '修复左侧源码中的编译错误后，此处将自动恢复实时预览。'
                    }}
                  </p>
                </div>
              </div>

              <div v-show="activeTab === 'dist'" class="pg-dist-view">
                <aside
                  :aria-label="isEn ? enPlaygroundUi.distTreeAriaLabel : '产物文件目录'"
                  class="pg-tree-aside"
                >
                  <div ref="treeHost" class="pg-tree-host"></div>
                </aside>
                <div class="pg-code-col">
                  <div class="pg-code-meta">{{ activeFileMeta }}</div>
                  <div ref="outputHost" class="pg-output-host"></div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  </EditorialLayout>
</template>
