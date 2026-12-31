import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  compilePage,
  nodeRuntime,
  type HasRegisteredLocales,
  type PageContext,
  type PageI18nConfig,
} from '../../../src/index.js'
import { createMemoryResolver } from '../../helpers.js'
import { executeCompiledPageResult } from '../../reliability/helpers/compile-runner.js'

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

const I18N: PageI18nConfig = {
  defaultLocale: 'zh',
  locales: ['zh', 'en'],
  prefixDefaultLocale: false,
}

const THEME_UI_DATA = {
  getThemeUi: (locale: string) =>
    locale === 'en'
      ? {
          mobileAuto: 'Auto',
          mobileLight: 'Light',
          mobileDark: 'Dark',
          desktopHint: 'Desktop theme toggle',
          heading: 'Appearance',
          footer: 'Saved locally',
          extra: 'Unused key',
        }
      : {
          mobileAuto: '跟随系统',
          mobileLight: '浅色',
          mobileDark: '深色',
          desktopHint: '桌面端主题切换',
          heading: '外观',
          footer: '本地保存',
          extra: '未使用的键',
        },
}

const LOCAL_HREF_DATA = {
  href: (slug: string) => `/custom-local/${slug}`,
}

function createResolver(files: Record<string, string>) {
  const staticModules: Record<string, Record<string, unknown>> = {
    '/src/data/theme-ui.ts': THEME_UI_DATA,
    '/src/data/local-href.ts': LOCAL_HREF_DATA,
  }
  const base = createMemoryResolver({
    '/src/data/theme-ui.ts': 'export {}',
    '/src/data/local-href.ts': 'export {}',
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

describe('localeDerivedConsts property-access pruning, local href shadowing, and conditional TS narrowing', () => {
  it('prunes unaccessed keys from plain-object localeDerivedConsts while preserving dot, bracket, and template reads', async () => {
    const resolver = createResolver({
      '/src/components/ThemeToggle.vue': `<script setup lang="ts">
import { computed, ref, usePage } from '@vue-static-template/core'
import { getThemeUi } from '../data/theme-ui'
const { locale } = usePage()
const themeUi = getThemeUi(locale ?? 'zh')
const mode = ref<'auto' | 'light' | 'dark'>('auto')
const label = computed(() =>
  mode.value === 'auto'
    ? themeUi.mobileAuto
    : mode.value === 'light'
      ? themeUi['mobileLight']
      : themeUi.mobileDark,
)
function cycle() {
  mode.value = mode.value === 'auto' ? 'light' : mode.value === 'light' ? 'dark' : 'auto'
}
</script>
<template>
  <button class="tt" :title="themeUi.heading" @click="cycle">{{ label }}</button>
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

    const zhEntry = zhPage.scripts.find((s) => s.fileName.startsWith('assets/js/pages/'))!
    const enEntry = enPage.scripts.find((s) => s.fileName.startsWith('assets/js/pages/'))!

    // Only the 3 runtime-read keys are serialized into entry JS; unused keys are pruned
    expect(zhEntry.code).toContain('mobileAuto')
    expect(zhEntry.code).toContain('mobileLight')
    expect(zhEntry.code).toContain('mobileDark')
    expect(zhEntry.code).not.toContain('desktopHint')
    expect(zhEntry.code).not.toContain('heading')
    expect(zhEntry.code).not.toContain('footer')
    expect(zhEntry.code).not.toContain('extra')
    expect(enEntry.code).not.toContain('Desktop theme toggle')
    expect(enEntry.code).not.toContain('Unused key')

    // Compile-time static HTML attribute still got heading
    expect(zhPage.html).toContain('title="外观"')
    expect(enPage.html).toContain('title="Appearance"')

    // Shared component JS stays identical across locales
    const zhComp = zhPage.scripts.find(
      (s) => s.fileName === 'assets/js/components/theme-toggle.js',
    )!
    const enComp = enPage.scripts.find(
      (s) => s.fileName === 'assets/js/components/theme-toggle.js',
    )!
    expect(zhComp.code).toBe(enComp.code)

    // Runtime execution verifies all 3 states in both locales
    const enDom = executeCompiledPageResult(enPage)
    const btn = enDom.doc.querySelector('.tt')!
    expect(btn.textContent).toBe('Auto')
    btn.click()
    expect(btn.textContent).toBe('Light')
    btn.click()
    expect(btn.textContent).toBe('Dark')
  })

  it('safely falls back to serializing the full object when a localeDerivedConst escapes as a whole or uses dynamic indexing', async () => {
    const escapeCases = [
      {
        name: 'dynamic computed indexing',
        scriptBody: `const key = ref<'mobileAuto' | 'extra'>('mobileAuto')
const label = computed(() => themeUi[key.value])
function flip() { key.value = 'extra' }`,
        expectedAfterClick: 'Unused key',
      },
      {
        name: 'passing as function argument',
        scriptBody: `const read = (o: Record<string, string>) => o.extra
const shown = ref(false)
const label = computed(() => (shown.value ? read(themeUi) : themeUi.mobileAuto))
function flip() { shown.value = true }`,
        expectedAfterClick: 'Unused key',
      },
      {
        name: 'object spread',
        scriptBody: `const shown = ref(false)
const label = computed(() => (shown.value ? ({ ...themeUi }).extra : themeUi.mobileAuto))
function flip() { shown.value = true }`,
        expectedAfterClick: 'Unused key',
      },
      {
        name: 'rest destructuring',
        scriptBody: `const shown = ref(false)
const label = computed(() => {
  const { mobileAuto, ...rest } = themeUi
  return shown.value ? rest.extra : mobileAuto
})
function flip() { shown.value = true }`,
        expectedAfterClick: 'Unused key',
      },
    ]

    for (const c of escapeCases) {
      const resolver = createResolver({
        '/src/components/EscapeBox.vue': `<script setup lang="ts">
import { computed, ref, usePage } from '@vue-static-template/core'
import { getThemeUi } from '../data/theme-ui'
const { locale } = usePage()
const themeUi = getThemeUi(locale ?? 'zh')
${c.scriptBody}
</script>
<template><button class="eb" @click="flip">{{ label }}</button></template>`,
        '/src/pages/index.vue': `<script setup lang="ts">
import EscapeBox from '../components/EscapeBox.vue'
</script>
<template><EscapeBox /></template>`,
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

      const enEntry = enPage.scripts.find((s) => s.fileName.startsWith('assets/js/pages/'))!
      expect(enEntry.code, c.name).toContain('desktopHint')
      expect(enEntry.code, c.name).toContain('extra')

      const dom = executeCompiledPageResult(enPage)
      const btn = dom.doc.querySelector('.eb')!
      expect(btn.textContent, c.name).toBe('Auto')
      btn.click()
      expect(btn.textContent, c.name).toBe(c.expectedAfterClick)
    }
  })

  it('does not falsely lift a locally declared or locally imported non-macro href() function', async () => {
    const resolver = createResolver({
      '/src/components/LocalHrefComp.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import { href } from '../data/local-href'
const target = href('guide')
const active = ref(false)
function toggle() { active.value = !active.value }
</script>
<template>
  <a class="lnk" :href="active ? target : '/fallback'" @click.prevent="toggle">{{ target }}</a>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import LocalHrefComp from '../components/LocalHrefComp.vue'
</script>
<template><LocalHrefComp /></template>`,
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

    const compScript = enPage.scripts.find(
      (s) => s.fileName === 'assets/js/components/local-href-comp.js',
    )!
    expect(compScript.code).not.toContain('__vstI18n')
    expect(compScript.code).not.toContain('__vstLocale')
    expect(enPage.html).toContain('/custom-local/guide')

    const dom = executeCompiledPageResult(enPage)
    const link = dom.doc.querySelector('.lnk')!
    link.click()
    expect(link.getAttribute('href')).toBe('/custom-local/guide')
  })

  it('narrows PageContext i18n fields and PageMeta.locales only when VueStaticRouteRegistry declares locales', () => {
    // Unaugmented single-locale baseline (current package compilation)
    const noLocales: HasRegisteredLocales = false
    expect(noLocales).toBe(false)
    const singleCtx: PageContext = {
      pathname: '/',
      route: '/',
      params: {},
      rootPrefix: './',
      base: '/',
      frontmatter: {},
      headings: [],
    }
    expect(singleCtx.locale).toBeUndefined()

    // Augmented multi-locale verification via tsc against built dist/index.d.ts and client.d.ts
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-core-i18n-types-'))
    try {
      const distIndex = path.join(CORE_ROOT, 'dist/index.d.ts').replace(/\\/g, '/')
      const clientDts = path.join(CORE_ROOT, 'client.d.ts').replace(/\\/g, '/')
      fs.writeFileSync(
        path.join(tmpDir, 'routes.d.ts'),
        `declare global {
  interface VueStaticRouteRegistry {
    routes: { '/': {}; '/about': {} }
    locales: 'zh' | 'en'
  }
}
export {}
`,
      )
      fs.writeFileSync(
        path.join(tmpDir, 'check.ts'),
        `import type {
  HasRegisteredLocales,
  PageContext,
  PageMeta,
  RegisteredLocale,
} from '${distIndex}'
import type {
  HasRegisteredLocales as ClientHasLocales,
  PageContext as ClientPageContext,
  PageMeta as ClientPageMeta,
} from '${clientDts}'

const _has: HasRegisteredLocales = true
const _clientHas: ClientHasLocales = true
const _loc: RegisteredLocale = 'en'
declare const ctx: PageContext
declare const clientCtx: ClientPageContext
const l1: 'zh' | 'en' = ctx.locale
const l2: readonly ('zh' | 'en')[] = ctx.locales
const l3: 'zh' | 'en' = ctx.defaultLocale
const l4: Partial<Record<'zh' | 'en', string>> = ctx.alternates
const c1: 'zh' | 'en' = clientCtx.locale
const c2: readonly ('zh' | 'en')[] = clientCtx.locales
const c3: 'zh' | 'en' = clientCtx.defaultLocale
const c4: Partial<Record<'zh' | 'en', string>> = clientCtx.alternates

const okMeta: PageMeta = { locales: ['zh', 'en'] }
const okMetaFalse: PageMeta = { locales: false }
const okClientMeta: ClientPageMeta = { locales: ['en'] }

// @ts-expect-error invalid locale must be rejected when locales are registered
const badMeta: PageMeta = { locales: ['typo'] }
// @ts-expect-error invalid locale must be rejected in client.d.ts too
const badClientMeta: ClientPageMeta = { locales: ['typo'] }

export { _has, _clientHas, _loc, l1, l2, l3, l4, c1, c2, c3, c4, okMeta, okMetaFalse, okClientMeta, badMeta, badClientMeta }
`,
      )
      fs.writeFileSync(
        path.join(tmpDir, 'tsconfig.json'),
        JSON.stringify({
          compilerOptions: {
            strict: true,
            noEmit: true,
            module: 'ESNext',
            moduleResolution: 'Bundler',
            skipLibCheck: true,
          },
          include: ['routes.d.ts', 'check.ts'],
        }),
      )

      const tscBin = path.join(CORE_ROOT, 'node_modules/.bin/tsc')
      execFileSync(tscBin, ['-p', path.join(tmpDir, 'tsconfig.json')], { stdio: 'pipe' })
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })
})
