import { describe, expect, it } from 'vitest'
import { compileSfcBrowser } from '../../packages/core/dist/browser.js'
import { createFrameworkFiles } from '../../sites/framework/src/data/llms.js'
import {
  buildDistFilesFromSfc,
  buildPreviewDoc,
} from '../../sites/framework/src/playground/editor.js'
import {
  renderInlineMarkdown,
  stripInlineMarkdown,
} from '../../sites/framework/src/utils/markdown-inline.js'
import { createHomeLlmsFiles } from '../../sites/home/src/data/llms.js'
import { createHooksFiles } from '../../sites/hooks/src/data/llms.js'
import { createLuluFiles } from '../../sites/lulu/src/data/llms.js'

describe('framework playground buildPreviewDoc', () => {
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

describe('inline markdown & autonomous 4-site llms / search generators', () => {
  it('preserves ** globs inside inline code spans while rendering safe links and bold markers', () => {
    expect(
      stripInlineMarkdown('默认忽略 `**/dist/**` 和 `**/node_modules/**`（**构建产物**）'),
    ).toBe('默认忽略 **/dist/** 和 **/node_modules/**（构建产物）')

    expect(stripInlineMarkdown('**请勿将 `**/dist/**` 提交至仓库**')).toBe(
      '请勿将 **/dist/** 提交至仓库',
    )

    expect(renderInlineMarkdown('忽略 `**/dist/**`（**重要**）')).toBe(
      '忽略 <code class="fw-inline-code">**/dist/**</code>（<strong class="fw-strong">重要</strong>）',
    )

    expect(
      renderInlineMarkdown('见 [**指南**](./guide.html#sec) 与 [官网](https://vuejs.org)'),
    ).toBe(
      '见 <a class="fw-inline-link" href="./guide.html#sec"><strong class="fw-strong">指南</strong></a> 与 <a class="fw-inline-link" href="https://vuejs.org" target="_blank" rel="noopener noreferrer">官网</a>',
    )

    expect(
      renderInlineMarkdown(
        '拦截 [坏链](javascript:void)、[协议相对](//evil.com/x) 和 [含代码](./`a`.html) 但保留 [含星号](./a**b**c.html)',
      ),
    ).toBe(
      '拦截 坏链、协议相对 和 含代码 但保留 <a class="fw-inline-link" href="./a**b**c.html">含星号</a>',
    )
  })

  it('emits autonomous llms.txt, llms-full.txt, .md, and locale-split search indexes per sub-site', () => {
    const homeFiles = createHomeLlmsFiles()
    expect(Object.keys(homeFiles)).toEqual(['llms.txt'])
    const rootLlms = homeFiles['llms.txt'] as string
    for (const token of [
      'llms-full.txt',
      'framework/llms.txt',
      'lulu/llms.txt',
      'hooks/llms.txt',
    ]) {
      expect(rootLlms).toContain(token)
    }

    const frameworkFiles = createFrameworkFiles()
    expect(typeof frameworkFiles['framework/llms.txt']).toBe('string')
    expect(typeof frameworkFiles['framework/llms-full.txt']).toBe('string')
    expect(typeof frameworkFiles['framework/docs/introduction.md']).toBe('string')
    expect(typeof frameworkFiles['framework/api/sfc-macros.md']).toBe('string')
    const fwZh = JSON.parse(
      frameworkFiles['framework/assets/search-index-zh.json'] as string,
    ) as Array<{
      id: string
      keywords: string
    }>
    const fwEn = JSON.parse(
      frameworkFiles['framework/assets/search-index-en.json'] as string,
    ) as Array<{
      id: string
    }>
    expect(fwZh.every((item) => item.id.startsWith('framework/'))).toBe(true)
    expect(fwEn.every((item) => item.id.startsWith('en/framework/'))).toBe(true)
    expect(fwZh.some((item) => item.keywords.includes('src/pages/**/*.vue'))).toBe(true)

    const luluFiles = createLuluFiles()
    expect(typeof luluFiles['lulu/llms.txt']).toBe('string')
    expect(typeof luluFiles['lulu/llms-full.txt']).toBe('string')
    expect(typeof luluFiles['lulu/lu-button.md']).toBe('string')
    expect(typeof luluFiles['en/lulu/lu-button.md']).toBe('string')
    const luluZh = JSON.parse(luluFiles['lulu/assets/search-index-zh.json'] as string) as Array<{
      path: string
    }>
    const luluEn = JSON.parse(luluFiles['lulu/assets/search-index-en.json'] as string) as Array<{
      path: string
    }>
    expect(luluZh.every((item) => item.path.startsWith('lulu/'))).toBe(true)
    expect(luluEn.every((item) => item.path.startsWith('en/lulu/'))).toBe(true)

    const hooksFiles = createHooksFiles()
    expect(typeof hooksFiles['hooks/llms.txt']).toBe('string')
    expect(typeof hooksFiles['hooks/llms-full.txt']).toBe('string')
    expect(typeof hooksFiles['hooks/overview.md']).toBe('string')
    expect(typeof hooksFiles['en/hooks/define-store.md']).toBe('string')
    const hooksZh = JSON.parse(hooksFiles['hooks/assets/search-index-zh.json'] as string) as Array<{
      id: string
    }>
    const hooksEn = JSON.parse(hooksFiles['hooks/assets/search-index-en.json'] as string) as Array<{
      id: string
    }>
    expect(hooksZh.every((item) => item.id.startsWith('hooks/'))).toBe(true)
    expect(hooksEn.every((item) => item.id.startsWith('en/hooks/'))).toBe(true)
  })
})
