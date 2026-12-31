import { describe, expect, it } from 'vitest'
import { compilePage, nodeRuntime, type PageI18nConfig } from '../../../src/index.js'
import { createMemoryResolver } from '../../helpers.js'
import { executeCompiledPageResult } from '../../reliability/helpers/compile-runner.js'

const I18N: PageI18nConfig = {
  defaultLocale: 'zh',
  locales: ['zh', 'en'],
  prefixDefaultLocale: false,
}

const THEME_LABELS_DATA = {
  getThemeLabels: (locale: string) =>
    locale === 'en'
      ? { light: 'Switch to light', dark: 'Switch to dark', heading: 'Theme' }
      : { light: '切到浅色', dark: '切到深色', heading: '主题' },
}

const SEARCH_DICT_DATA = {
  SEARCH_UI: {
    zh: { placeholder: '搜索文档', empty: '无结果', found: '结果数', open: '打开' },
    en: { placeholder: 'Search docs', empty: 'No results', found: 'Results', open: 'Open' },
  },
  getNavLabels: (locale: string) =>
    locale === 'en' ? { empty: 'Nothing matched' } : { empty: '暂无匹配项' },
}

function createI18nResolver(files: Record<string, string>) {
  const staticModules: Record<string, Record<string, unknown>> = {
    '/src/data/theme-i18n.ts': THEME_LABELS_DATA,
    '/src/data/search-i18n.ts': SEARCH_DICT_DATA,
  }
  const base = createMemoryResolver({
    '/src/data/theme-i18n.ts': 'export {}',
    '/src/data/search-i18n.ts': 'export {}',
    ...files,
  })
  return {
    ...base,
    async loadStaticData(filePath: string) {
      if (filePath in staticModules) return staticModules[filePath]!
      return base.loadStaticData(filePath)
    },
  }
}

describe('i18n evaluated-value lifting and usePage() destructuring', () => {
  it('lifts ThemeToggle-like computed labels in erase tier with 0 B reactivity runtime and 1 shared JS file', async () => {
    const resolver = createI18nResolver({
      '/src/components/ThemeToggle.vue': `<script setup lang="ts">
import { computed, ref, usePage } from '@vue-static-template/core'
import { getThemeLabels } from '../data/theme-i18n'
const { locale } = usePage()
const labels = getThemeLabels(locale ?? 'zh')
const dark = ref(false)
const ariaLabel = computed(() => (dark.value ? labels.light : labels.dark))
function toggle() {
  dark.value = !dark.value
}
</script>
<template>
  <button class="theme-btn" :aria-label="ariaLabel" @click="toggle">{{ ariaLabel }}</button>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import ThemeToggle from '../components/ThemeToggle.vue'
</script>
<template><ThemeToggle /></template>`,
    })

    const zhPage = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: './',
      i18n: I18N,
      pageContext: { locale: 'zh', pathname: '/', route: '/' },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })
    const enPage = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: '../',
      i18n: I18N,
      pageContext: { locale: 'en', pathname: '/en/', route: '/' },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })

    // 0 B reactivity runtime
    expect(zhPage.npmImports).toEqual([])
    expect(enPage.npmImports).toEqual([])

    const zhComp = zhPage.scripts.find(
      (s) => s.fileName === 'assets/js/components/theme-toggle.js',
    )!
    const enComp = enPage.scripts.find(
      (s) => s.fileName === 'assets/js/components/theme-toggle.js',
    )!
    // Byte-for-byte identical shared component JS
    expect(zhComp.code).toBe(enComp.code)
    expect(zhComp.code).toContain('__vstI18n0')
    expect(zhComp.code).not.toContain('getThemeLabels')
    expect(zhComp.code).not.toContain('切到深色')
    expect(zhComp.code).not.toContain('Switch to dark')

    // Page entry scripts contain ONLY their own locale's labels
    const zhEntry = zhPage.scripts.find((s) => s.fileName.startsWith('assets/js/pages/'))!
    const enEntry = enPage.scripts.find((s) => s.fileName.startsWith('assets/js/pages/'))!
    expect(zhEntry.code).toContain('切到深色')
    expect(zhEntry.code).not.toContain('Switch to dark')
    expect(enEntry.code).toContain('Switch to dark')
    expect(enEntry.code).not.toContain('切到深色')

    // Runtime DOM execution in both locales
    const zhDom = executeCompiledPageResult(zhPage)
    const zhBtn = zhDom.doc.querySelector('.theme-btn')!
    expect(zhBtn.textContent).toBe('切到深色')
    zhBtn.click()
    expect(zhBtn.textContent).toBe('切到浅色')
    expect(zhBtn.getAttribute('aria-label')).toBe('切到浅色')

    const enDom = executeCompiledPageResult(enPage)
    const enBtn = enDom.doc.querySelector('.theme-btn')!
    expect(enBtn.textContent).toBe('Switch to dark')
    enBtn.click()
    expect(enBtn.textContent).toBe('Switch to light')
    expect(enBtn.getAttribute('aria-label')).toBe('Switch to light')
  })

  it('lifts SiteSearch-like dictionary lookup + template string + dynamic href in signal tier without leaking full dictionary', async () => {
    const resolver = createI18nResolver({
      '/src/components/SiteSearch.vue': `<script setup lang="ts">
import { computed, href, ref, usePage } from '@vue-static-template/core'
import { SEARCH_UI } from '../data/search-i18n'
const page = usePage()
const ui = SEARCH_UI[page.locale ?? 'zh']
const badge = \`[\${page.locale}] \${ui.found}\`
const results = ref([{ title: 'Intro', route: '/docs/intro' }])
const summary = computed(() =>
  results.value.length === 0 ? ui.empty : \`\${badge}: \${results.value.length}\`,
)
function clear() {
  results.value = []
}
function itemHref(route: string) {
  return href(route)
}
</script>
<template>
  <input class="inp" :placeholder="ui.placeholder" />
  <p class="summary">{{ summary }}</p>
  <a v-for="r in results" :key="r.route" class="hit" :href="itemHref(r.route)">{{ \`\${ui.open}: \${r.title}\` }}</a>
  <button class="clear" @click="clear">x</button>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import SiteSearch from '../components/SiteSearch.vue'
</script>
<template><SiteSearch /></template>`,
    })

    const zhPage = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: './',
      cleanUrls: true,
      i18n: I18N,
      pageContext: { locale: 'zh', pathname: '/', route: '/' },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })
    const enPage = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: '../',
      cleanUrls: true,
      i18n: I18N,
      pageContext: { locale: 'en', pathname: '/en/', route: '/' },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })

    const zhComp = zhPage.scripts.find((s) => s.fileName === 'assets/js/components/site-search.js')!
    const enComp = enPage.scripts.find((s) => s.fileName === 'assets/js/components/site-search.js')!
    expect(zhComp.code).toBe(enComp.code)
    expect(zhComp.code).not.toContain('SEARCH_UI')
    expect(zhComp.code).not.toContain('搜索文档')
    expect(zhComp.code).not.toContain('Search docs')
    expect(zhComp.code).not.toContain('无结果')
    expect(zhComp.code).not.toContain('No results')

    const zhEntry = zhPage.scripts.find((s) => s.fileName.startsWith('assets/js/pages/'))!
    const enEntry = enPage.scripts.find((s) => s.fileName.startsWith('assets/js/pages/'))!
    expect(zhEntry.code).not.toContain('No results')
    expect(enEntry.code).not.toContain('无结果')

    const zhDom = executeCompiledPageResult(zhPage)
    expect(zhDom.doc.querySelector('.inp')!.getAttribute('placeholder')).toBe('搜索文档')
    expect(zhDom.doc.querySelector('.summary')!.textContent).toBe('[zh] 结果数: 1')
    expect(zhDom.doc.querySelector('.hit')!.getAttribute('href')).toBe('./docs/intro/')
    zhDom.doc.querySelector('.clear')!.click()
    expect(zhDom.doc.querySelector('.summary')!.textContent).toBe('无结果')

    const enDom = executeCompiledPageResult(enPage)
    expect(enDom.doc.querySelector('.inp')!.getAttribute('placeholder')).toBe('Search docs')
    expect(enDom.doc.querySelector('.summary')!.textContent).toBe('[en] Results: 1')
    expect(enDom.doc.querySelector('.hit')!.getAttribute('href')).toBe('../en/docs/intro/')
    enDom.doc.querySelector('.clear')!.click()
    expect(enDom.doc.querySelector('.summary')!.textContent).toBe('No results')
  })

  it('bubbles lifted i18n props through nested layout -> header -> child and parent-passed locale props without splitting any component JS', async () => {
    const resolver = createI18nResolver({
      '/src/components/ThemeToggle.vue': `<script setup lang="ts">
import { computed, ref, usePage } from '@vue-static-template/core'
import { getThemeLabels } from '../data/theme-i18n'
const { locale } = usePage()
const labels = getThemeLabels(locale ?? 'zh')
const dark = ref(false)
const label = computed(() => (dark.value ? labels.light : labels.dark))
function toggle() { dark.value = !dark.value }
</script>
<template><button class="tt" @click="toggle">{{ label }}</button></template>`,
      '/src/components/EmptyHint.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const { emptyText } = defineProps<{ emptyText: string }>()
const shown = ref(false)
function show() { shown.value = true }
</script>
<template>
  <button class="show-empty" @click="show">Show</button>
  <p v-if="shown" class="empty-msg">{{ emptyText }}</p>
</template>`,
      '/src/components/SiteHeader.vue': `<script setup lang="ts">
import { ref, usePage } from '@vue-static-template/core'
import { getNavLabels } from '../data/search-i18n'
import ThemeToggle from './ThemeToggle.vue'
import EmptyHint from './EmptyHint.vue'
const { locale } = usePage()
const open = ref(false)
function toggleMenu() { open.value = !open.value }
</script>
<template>
  <header>
    <button class="menu" @click="toggleMenu">{{ open ? 'open' : 'closed' }}</button>
    <ThemeToggle />
    <EmptyHint :empty-text="getNavLabels(locale ?? 'zh').empty" />
  </header>
</template>`,
      '/src/pages/layout.vue': `<script setup lang="ts">
import SiteHeader from '../components/SiteHeader.vue'
</script>
<template><SiteHeader /><main><slot /></main></template>`,
      '/src/pages/index.vue': `<template><h1>Home</h1></template>`,
    })

    const zhPage = await compilePage({
      entryFile: '/src/pages/index.vue',
      layouts: ['/src/pages/layout.vue'],
      rootPrefix: './',
      i18n: I18N,
      pageContext: { locale: 'zh', pathname: '/', route: '/' },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })
    const enPage = await compilePage({
      entryFile: '/src/pages/index.vue',
      layouts: ['/src/pages/layout.vue'],
      rootPrefix: '../',
      i18n: I18N,
      pageContext: { locale: 'en', pathname: '/en/', route: '/' },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })

    for (const fileName of [
      'assets/js/components/theme-toggle.js',
      'assets/js/components/empty-hint.js',
      'assets/js/components/site-header.js',
      'assets/js/components/layout.js',
    ]) {
      const zhScript = zhPage.scripts.find((s) => s.fileName === fileName)!
      const enScript = enPage.scripts.find((s) => s.fileName === fileName)!
      expect(zhScript, `missing ${fileName} in zh`).toBeTruthy()
      expect(zhScript.code, `${fileName} diverged between locales`).toBe(enScript.code)
    }

    const enDom = executeCompiledPageResult(enPage)
    enDom.doc.querySelector('.tt')!.click()
    expect(enDom.doc.querySelector('.tt')!.textContent).toBe('Switch to light')
    enDom.doc.querySelector('.show-empty')!.click()
    expect(enDom.doc.querySelector('.empty-msg')!.textContent).toBe('Nothing matched')
  })

  it('supports dynamically mounted stateful children with lifted i18n props', async () => {
    const resolver = createI18nResolver({
      '/src/components/ThemeToggle.vue': `<script setup lang="ts">
import { computed, ref, usePage } from '@vue-static-template/core'
import { getThemeLabels } from '../data/theme-i18n'
const { locale } = usePage()
const labels = getThemeLabels(locale ?? 'zh')
const dark = ref(false)
const label = computed(() => (dark.value ? labels.light : labels.dark))
function toggle() { dark.value = !dark.value }
</script>
<template><button class="dyn-tt" @click="toggle">{{ label }}</button></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import ThemeToggle from '../components/ThemeToggle.vue'
const visible = ref(false)
function show() { visible.value = true }
</script>
<template>
  <button class="reveal" @click="show">Reveal</button>
  <ThemeToggle v-if="visible" />
</template>`,
    })

    const enPage = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: '../',
      i18n: I18N,
      pageContext: { locale: 'en', pathname: '/en/', route: '/' },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })

    const enDom = executeCompiledPageResult(enPage)
    expect(enDom.doc.querySelector('.dyn-tt')).toBeNull()
    enDom.doc.querySelector('.reveal')!.click()
    const btn = enDom.doc.querySelector('.dyn-tt')!
    expect(btn.textContent).toBe('Switch to dark')
    btn.click()
    expect(btn.textContent).toBe('Switch to light')
  })

  it('forwards rootPrefix and locale through non-root parent to dynamically mounted href() child', async () => {
    const resolver = createI18nResolver({
      '/src/components/RoutePicker.vue': `<script setup lang="ts">
import { href, ref } from '@vue-static-template/core'
const slug = ref('intro')
function next() { slug.value = 'guide' }
</script>
<template>
  <div>
    <a class="dyn-link" :href="href('/docs/[slug]', { slug })">{{ slug }}</a>
    <button class="next-slug" @click="next">Next</button>
  </div>
</template>`,
      '/src/components/Wrapper.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import RoutePicker from './RoutePicker.vue'
const rootPrefix = 'local-shadow'
const open = ref(false)
function toggle() { open.value = !open.value }
</script>
<template>
  <div :data-shadow="rootPrefix">
    <button class="open-picker" @click="toggle">Open</button>
    <RoutePicker v-if="open" />
  </div>
</template>`,
      '/src/pages/docs/index.vue': `<script setup lang="ts">
import Wrapper from '../../components/Wrapper.vue'
</script>
<template><Wrapper /></template>`,
    })

    const enPage = await compilePage({
      entryFile: '/src/pages/docs/index.vue',
      rootPrefix: '../../',
      i18n: I18N,
      pageContext: { locale: 'en', pathname: '/en/docs/', route: '/docs/' },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })

    const enDom = executeCompiledPageResult(enPage)
    enDom.doc.querySelector('.open-picker')!.click()
    const link = enDom.doc.querySelector('.dyn-link')!
    expect(link.getAttribute('href')).toBe('../../en/docs/intro.html')
    enDom.doc.querySelector('.next-slug')!.click()
    expect(link.getAttribute('href')).toBe('../../en/docs/guide.html')
  })
})
