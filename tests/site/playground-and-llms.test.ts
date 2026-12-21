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
  })

  it('indexes code globs intact in generated command-index.json without pairing across bold markers', () => {
    const files = createSiteLlmsFiles()
    expect(files['assets/search-index.json']).toBeUndefined()
    const rawIndex = files['assets/command-index.json']
    expect(typeof rawIndex).toBe('string')
    const entries = JSON.parse(rawIndex as string) as Array<{
      id: string
      keywords: string
    }>
    const pageMetaEntry = entries.find((item) => item.keywords.includes('src/pages/**/*.vue'))
    expect(pageMetaEntry).toBeDefined()
    expect(pageMetaEntry!.keywords).not.toMatch(/\*\*[^/ ]+\*\*/)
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
