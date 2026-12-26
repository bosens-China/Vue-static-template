<script setup lang="ts">
import '@/styles/playground.css'
import { computed, definePageMeta, ref, useTemplateRef } from 'vite-plugin-vue-static'
import { compileSfcBrowser, VueStaticCompileError } from '@vue-static-template/core/browser'
import LuAlert from '@vue-static-template/lulu/LuAlert.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import LuSegmented from '@vue-static-template/lulu/LuSegmented.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import { useClipboard } from '@vue-static-template/lulu/composables/useClipboard'
import type { LuSegmentedOption } from '@vue-static-template/lulu/types'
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

definePageMeta({
  title: '在线游乐场 · Vue Static Template',
  description: '在浏览器内实时编写并编译 Vue 3 SFC，查看运行预览与完整 dist/ 目录产物。',
  lang: 'zh-CN',
})

const presetOptions: readonly LuSegmentedOption[] = PRESET_TABS.map((item) => ({
  value: item.id,
  label: item.chip ? `${item.label} (${item.chip})` : item.label,
}))

const outputOptions: readonly LuSegmentedOption[] = OUTPUT_TABS.map((item) => ({
  value: item.id,
  label: item.label,
}))

const activePresetId = ref(DEFAULT_PRESET_ID)
const activePresetSummary = ref(DEFAULT_PRESET_SUMMARY)
const activeTab = ref('preview')
const activeFileMeta = ref('dist/index.html')
const distSummary = ref('')
const compileState = ref('compiling')
const statusText = ref('正在初始化编译器⋯⋯')
const errorHeader = ref('')
const errorMessage = ref('')
const { copied, copy, reset: resetCopied } = useClipboard()

const editorHost = useTemplateRef<HTMLDivElement>('editorHost')
const treeHost = useTemplateRef<HTMLDivElement>('treeHost')
const outputHost = useTemplateRef<HTMLDivElement>('outputHost')
const previewFrame = useTemplateRef<HTMLIFrameElement>('previewFrame')
const copyLabel = computed(() => (copied.value ? '已复制' : '复制当前文件'))

let currentSource = PLAYGROUND_PRESETS[0]!.code
let activeFilePath = 'index.html'
let currentDistFiles: DistOutputFile[] = []
let compileTimer = 0
let compileSeq = 0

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
    const preset = PLAYGROUND_PRESETS.find((item) => item.id === activePresetId.value)
    const elapsed = Math.max(1, Math.round(performance.now() - startedAt))
    currentDistFiles = buildDistFilesFromSfc({
      title: `${preset?.label ?? 'Playground'} · Vue Static Template`,
      pageSlug: 'index',
      html: result.html,
      css: result.css,
      js: result.js,
    })
    distSummary.value = formatDistSummary(currentDistFiles)
    errorHeader.value = ''
    errorMessage.value = ''
    compileState.value = 'ok'
    statusText.value = `编译成功 · ${elapsed} ms · ${formatJsSize(result.js)}`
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
    statusText.value = '编译失败'
    errorHeader.value = `${formatted.code} · ${formatted.location}`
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

function copyActiveOutput() {
  const target =
    currentDistFiles.find((file) => file.path === activeFilePath) ?? currentDistFiles[0]
  copy(target?.code ?? '')
}

void runCompile()
</script>

<template>
  <LuContainer size="xl" padding="md" as="main">
    <div class="pg-root">
      <header class="pg-toolbar">
        <div class="pg-toolbar-left">
          <div class="pg-title-wrap">
            <LuIcon name="code" :size="17" />
            <h1 class="pg-title">在线游乐场</h1>
            <LuTag variant="primary" size="sm">Playground</LuTag>
          </div>
          <span class="pg-divider" aria-hidden="true"></span>
          <LuSegmented
            size="sm"
            :options="presetOptions"
            :modelValue="activePresetId"
            ariaLabel="示例预设"
            @change="selectPreset"
          />
        </div>

        <div class="pg-toolbar-right">
          <span v-show="compileState === 'compiling'" class="pg-status-wrap">
            <LuTag variant="default" size="sm">{{ statusText }}</LuTag>
          </span>
          <span v-show="compileState === 'ok'" class="pg-status-wrap">
            <LuTag variant="primary" size="sm">{{ statusText }}</LuTag>
          </span>
          <span v-show="compileState === 'error'" class="pg-status-wrap">
            <LuTag variant="danger" size="sm">{{ statusText }}</LuTag>
          </span>
          <LuButton size="sm" icon="refresh-cw" @click="resetPreset">重置示例</LuButton>
        </div>
      </header>

      <section class="pg-grid">
        <div class="pg-panel pg-panel--editor">
          <div class="pg-panel-head">
            <div class="pg-file-title">
              <LuIcon name="file-text" :size="14" />
              <span>Playground.vue</span>
            </div>
            <p class="pg-preset-summary">{{ activePresetSummary }}</p>
          </div>
          <div ref="editorHost" class="pg-editor-host"></div>
        </div>

        <div class="pg-panel pg-panel--output">
          <div class="pg-panel-head">
            <div class="pg-output-tabs">
              <LuSegmented
                size="sm"
                :options="outputOptions"
                :modelValue="activeTab"
                ariaLabel="编译产物视图"
                @change="handleTabChange"
              />
              <span v-show="distSummary" class="pg-dist-chip">{{ distSummary }}</span>
            </div>
            <span v-show="activeTab === 'dist'">
              <LuButton size="sm" @click="copyActiveOutput">
                <span v-show="!copied" class="pg-btn-icon" aria-hidden="true">
                  <LuIcon name="copy" :size="14" />
                </span>
                <span v-show="copied" class="pg-btn-icon" aria-hidden="true">
                  <LuIcon name="check" :size="14" />
                </span>
                <span>{{ copyLabel }}</span>
              </LuButton>
            </span>
          </div>

          <div v-show="compileState === 'error'" class="pg-error-bar" role="alert">
            <LuAlert variant="danger" :title="errorHeader" :description="errorMessage" />
          </div>

          <div class="pg-output-stage">
            <iframe
              ref="previewFrame"
              title="实时预览"
              sandbox="allow-scripts"
              class="pg-iframe"
              @load="syncIframeTheme"
            ></iframe>

            <div v-show="activeTab === 'preview' && compileState === 'error'" class="pg-overlay">
              <LuAlert
                variant="danger"
                title="实时预览已暂停"
                description="修复左侧源码中的编译错误后，此处将自动恢复实时预览。"
              />
            </div>

            <div v-show="activeTab === 'dist'" class="pg-dist-view">
              <aside aria-label="产物文件目录" class="pg-tree-aside">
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
  </LuContainer>
</template>
