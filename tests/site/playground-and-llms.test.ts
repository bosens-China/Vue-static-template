import { describe, expect, it, vi } from 'vitest'
import { compileSfcBrowser } from '../../packages/core/dist/browser.js'
import { buildDistFilesFromSfc, buildPreviewDoc } from '../../site/src/playground/editor'
import { useDialog } from '../../site/src/composables/useDialog'
import {
  createSiteLlmsFiles,
  renderInlineMarkdown,
  stripInlineMarkdown,
} from '../../site/src/data/llms'

describe('site playground buildPreviewDoc', () => {
  it('rewrites Signal-mode reactivity vendor import to an executable data:text/javascript URI while keeping dist-tree authentic', async () => {
    const sfc = `<script setup lang="ts">
import { computed, effect, isRef, ref, toValue, unref, watch, watchEffect } from 'vite-plugin-vue-static'

const count = ref(1)
const doubled = computed(() => toValue(() => unref(count)) * 2)
const log = ref('')

watch(count, (next) => {
  log.value = \`watch:\${next}:\${isRef(count)}\`
})

watchEffect(() => {
  void doubled.value
})

effect(() => {
  void log.value
})

function inc() {
  count.value += 1
}
</script>

<template>
  <button type="button" @click="inc">{{ doubled }} / {{ log }}</button>
</template>
`
    const compiled = await compileSfcBrowser(sfc, 'Playground.vue', { format: true })
    expect(compiled.js).toContain('../vendor/@vue-static-template/core/reactivity.js')

    const distFiles = buildDistFilesFromSfc({
      title: 'Signal Demo',
      pageSlug: 'index',
      html: compiled.html,
      css: compiled.css,
      js: compiled.js,
    })
    const distJs = distFiles.find((file) => file.path === 'assets/js/pages/index.js')
    expect(distJs?.code).toContain('../vendor/@vue-static-template/core/reactivity.js')
    expect(distJs?.code).not.toContain('data:text/javascript')

    const srcdoc = buildPreviewDoc(compiled.html, compiled.css, compiled.js, true)
    expect(srcdoc).toContain('<html lang="zh-CN" class="dark">')
    expect(srcdoc).not.toContain('../vendor/@vue-static-template/core/reactivity.js')

    const match = srcdoc.match(/from\s+(['"])(data:text\/javascript;charset=utf-8,[^'"]+)\1/)
    expect(match).not.toBeNull()
    const dataUri = match![2]!
    expect(dataUri).not.toContain("'")
    expect(dataUri).not.toContain('"')

    const runtimeMod = (await import(/* @vite-ignore */ dataUri)) as {
      ref: (v: number) => { value: number }
      computed: (fn: () => number) => { readonly value: number }
      watch: (src: { value: number }, cb: (v: number) => void) => () => void
      nextTick: () => Promise<void>
    }
    const n = runtimeMod.ref(2)
    const c = runtimeMod.computed(() => n.value * 3)
    let observed = 0
    const stop = runtimeMod.watch(n, (next) => {
      observed = next
    })
    expect(c.value).toBe(6)
    n.value = 5
    expect(c.value).toBe(15)
    await runtimeMod.nextTick()
    expect(observed).toBe(5)
    stop()
  })

  it('preserves </SCRIPT> and </STYLE> casing and escapes <!-- to prevent HTML5 script double-escaped state', () => {
    const html = '<div id="out"></div>'
    const css = '.box::after { content: "</STYLE></StYlE>"; }'
    const js = [
      'const upper = "</SCRIPT>"',
      'const mixed = "</ScRiPt>"',
      'const trap = "<!--<script>const inner = 1</SCRIPT>-->"',
    ].join('\n')

    const doc = buildPreviewDoc(html, css, js, false)

    expect(doc).toContain('content: "<\\/STYLE><\\/StYlE>"')
    expect(doc).toContain('const upper = "<\\/SCRIPT>"')
    expect(doc).toContain('const mixed = "<\\/ScRiPt>"')
    expect(doc).toContain('const trap = "<\\!--<script>const inner = 1<\\/SCRIPT>-->"')

    const moduleScriptMatch = doc.match(/<script type="module">\n([\s\S]*?)\n<\/script>/)
    expect(moduleScriptMatch).not.toBeNull()
    expect(moduleScriptMatch![1]).not.toContain('<!--')
    expect(doc.endsWith('</script></body></html>')).toBe(true)
  })
})

describe('site llms stripInlineMarkdown & search index', () => {
  it('preserves ** globs inside inline code spans while stripping surrounding **bold** markers', () => {
    expect(
      stripInlineMarkdown('默认忽略 `**/dist/**` 和 `**/node_modules/**`（**构建产物**）'),
    ).toBe('默认忽略 **/dist/** 和 **/node_modules/**（构建产物）')

    expect(
      stripInlineMarkdown(
        '用于页面组件（`src/pages/**/*.vue`）声明头部信息。 **注意**：仅限静态常量',
      ),
    ).toBe('用于页面组件（src/pages/**/*.vue）声明头部信息。 注意：仅限静态常量')

    expect(stripInlineMarkdown('**请勿将 `**/dist/**` 提交至仓库**')).toBe(
      '请勿将 **/dist/** 提交至仓库',
    )

    expect(renderInlineMarkdown('忽略 `**/dist/**`（**重要**）')).toBe(
      '忽略 <code class="doc-inline-code">**/dist/**</code>（<strong class="font-semibold text-foreground">重要</strong>）',
    )

    expect(
      renderInlineMarkdown('见 [**指南**](./guide.html#sec) 与 [官网](https://vuejs.org)'),
    ).toBe(
      '见 <a class="doc-inline-link" href="./guide.html#sec"><strong class="font-semibold text-foreground">指南</strong></a> 与 <a class="doc-inline-link" href="https://vuejs.org" target="_blank" rel="noopener noreferrer">官网</a>',
    )

    expect(
      renderInlineMarkdown(
        '拦截 [坏链](javascript:void)、[协议相对](//evil.com/x) 和 [含代码](./`a`.html) 但保留 [含星号](./a**b**c.html)',
      ),
    ).toBe(
      '拦截 坏链、协议相对 和 含代码 但保留 <a class="doc-inline-link" href="./a**b**c.html">含星号</a>',
    )
  })

  it('indexes code globs intact in generated command-index-{zh,en}.json without pairing across bold markers', () => {
    const files = createSiteLlmsFiles()
    expect(files['assets/search-index.json']).toBeUndefined()
    expect(files['assets/command-index.json']).toBeUndefined()
    const rawZh = files['assets/command-index-zh.json']
    const rawEn = files['assets/command-index-en.json']
    expect(typeof rawZh).toBe('string')
    expect(typeof rawEn).toBe('string')
    const entries = JSON.parse(rawZh as string) as Array<{
      id: string
      title: string
      group: string
      keywords: string
    }>
    const enEntries = JSON.parse(rawEn as string) as Array<{
      id: string
      title: string
      group: string
      keywords: string
    }>
    const pageMetaEntry = entries.find((item) => item.keywords.includes('src/pages/**/*.vue'))
    expect(pageMetaEntry).toBeDefined()
    expect(pageMetaEntry!.keywords).not.toMatch(/\*\*[^/ ]+\*\*/)

    // All 4 channels + Playground are indexed in command-index-zh.json
    const groups = new Set(entries.map((item) => item.group))
    expect(groups.has('指南')).toBe(true)
    expect(groups.has('组件')).toBe(true)
    expect(groups.has('Hooks')).toBe(true)
    expect(groups.has('API')).toBe(true)
    expect(groups.has('工具')).toBe(true)

    expect(entries.some((item) => item.id === 'lulu/index.html')).toBe(true)
    expect(entries.some((item) => item.id === 'lulu/lu-button.html')).toBe(true)
    expect(entries.some((item) => item.id === 'lulu/getting-started.html')).toBe(true)
    expect(entries.some((item) => item.id.startsWith('hooks/overview.html#'))).toBe(true)
    expect(entries.some((item) => item.id.startsWith('hooks/store.html#'))).toBe(true)
    expect(entries.some((item) => item.id.startsWith('hooks/dom.html#'))).toBe(true)
    expect(entries.some((item) => item.id.startsWith('hooks/state-and-async.html#'))).toBe(true)

    expect(entries.some((item) => item.id === 'api/index.html')).toBe(true)
    expect(entries.some((item) => item.id === 'api/sfc-macros.html#define-props')).toBe(true)
    expect(entries.some((item) => item.id === 'api/reactivity-core.html#ref')).toBe(true)

    // English search index keeps every path prefixed under en/
    const enGroups = new Set(enEntries.map((item) => item.group))
    expect(enGroups.has('Guide')).toBe(true)
    expect(enGroups.has('Components')).toBe(true)
    expect(enGroups.has('Hooks')).toBe(true)
    expect(enGroups.has('API')).toBe(true)
    expect(enGroups.has('Tools')).toBe(true)
    expect(enEntries.every((item) => item.id.startsWith('en/'))).toBe(true)
    expect(enEntries.some((item) => item.id === 'en/lulu/index.html')).toBe(true)
    expect(
      enEntries.some((item) => item.id === 'en/hooks/overview.html#use-install-and-overview'),
    ).toBe(true)
    expect(enEntries.some((item) => item.id === 'en/playground/index.html')).toBe(true)

    // llms.txt & llms-full.txt cover all 4 channels with Vue 3 style functional API pages
    const llmsTxt = files['llms.txt'] as string
    const llmsFull = files['llms-full.txt'] as string
    expect(llmsTxt).toContain('## 框架文档')
    expect(llmsTxt).toContain('## LuLu 组件库（@vue-static-template/lulu）')
    expect(llmsTxt).toContain('lulu/lu-button.md')
    expect(llmsTxt).toContain('## Hooks 组合式函数（@vue-static-template/use）')
    expect(llmsTxt).toContain('hooks/overview.md')
    expect(llmsTxt).toContain('hooks/store.md')
    expect(llmsTxt).toContain('## 底层 & API 参考')
    expect(llmsFull).toContain('# LuButton 按钮')
    expect(llmsFull).toContain('defineStore(id, setup, options?)')
    expect(typeof files['lulu/lu-button.md']).toBe('string')
    expect(typeof files['lulu/getting-started.md']).toBe('string')
    expect(typeof files['hooks/overview.md']).toBe('string')
    expect(typeof files['hooks/state-and-async.md']).toBe('string')
    expect(typeof files['hooks/store.md']).toBe('string')
    expect(typeof files['hooks/dom.md']).toBe('string')
    expect(typeof files['api/sfc-macros.md']).toBe('string')
    expect(typeof files['api/reactivity-core.md']).toBe('string')
    expect(files['api/use.md']).toBeUndefined()
  })
})

describe('site useDialog backdrop drag-selection guard', () => {
  function createMockDialog() {
    const dialog = {
      open: false,
      showModal: vi.fn(() => {
        dialog.open = true
      }),
      close: vi.fn(() => {
        dialog.open = false
      }),
    }
    return dialog as unknown as HTMLDialogElement
  }

  it('closes only when pointerdown/mousedown AND click both target dialogEl directly', () => {
    const dialog = createMockDialog()
    const inputChild = {} as EventTarget
    const controls = useDialog({ value: dialog })

    controls.open()
    expect(dialog.open).toBe(true)

    // Drag selection starting inside <input> and releasing over ::backdrop (click target = dialog)
    controls.handleBackdropPointerDown({ target: inputChild } as MouseEvent)
    controls.handleBackdropClick({ target: dialog as unknown as EventTarget } as MouseEvent)
    expect(dialog.open).toBe(true)
    expect(dialog.close).not.toHaveBeenCalled()

    // Stray click without preceding backdrop pointerdown/mousedown
    controls.handleBackdropClick({ target: dialog as unknown as EventTarget } as MouseEvent)
    expect(dialog.open).toBe(true)

    // Genuine backdrop press + click
    controls.handleBackdropPointerDown({ target: dialog as unknown as EventTarget } as MouseEvent)
    controls.handleBackdropClick({ target: dialog as unknown as EventTarget } as MouseEvent)
    expect(dialog.close).toHaveBeenCalledTimes(1)
    expect(dialog.open).toBe(false)
  })
})
