import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  DIAGNOSTIC_CATALOG,
  checkSfc,
  compilePage,
  inspectPageMetaLocales,
  nodeRuntime,
} from '../../../src/index.js'
import {
  checkSfc as checkSfcBrowser,
  compilePageBrowser,
  inspectPageMetaLocales as inspectPageMetaLocalesBrowser,
} from '../../../src/browser.js'
import { createMemoryResolver } from '../../helpers.js'

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

describe('definePageMeta({ locales }), inspectPageMetaLocales, and i18n diagnostics', () => {
  it('inspectPageMetaLocales parses literal false, string arrays (incl. as const), and static lang in Node & Browser', () => {
    const optOut = `<script setup lang="ts">
import { definePageMeta } from '@vue-static-template/core'
definePageMeta({ title: 'Playground', locales: false })
</script><template><div /></template>`

    const subset = `<script setup lang="ts">
import { definePageMeta } from '@vue-static-template/core'
definePageMeta({ locales: ['zh', 'en'] as const, lang: 'zh-CN' })
</script><template><div /></template>`

    const dynamicLang = `<script setup lang="ts">
import { definePageMeta, usePage } from '@vue-static-template/core'
const { locale } = usePage()
definePageMeta({ locales: ['zh', 'en'], lang: locale === 'en' ? 'en-US' : 'zh-CN' })
</script><template><div /></template>`

    for (const inspect of [inspectPageMetaLocales, inspectPageMetaLocalesBrowser]) {
      const optOutRes = inspect(optOut, '/src/pages/playground.vue')
      expect(optOutRes.error).toBeUndefined()
      expect(optOutRes.locales).toBe(false)
      expect(optOutRes.localesLoc?.line).toBe(3)
      expect(optOutRes.localesLoc?.column).toBeGreaterThan(0)

      const subRes = inspect(subset, '/src/pages/guide.vue')
      expect(subRes.error).toBeUndefined()
      expect(subRes.locales).toEqual(['zh', 'en'])
      expect(subRes.localesLoc?.line).toBe(3)
      expect(subRes.staticLang).toBe('zh-CN')
      expect(subRes.staticLangLoc?.line).toBe(3)

      const dynRes = inspect(dynamicLang, '/src/pages/guide.vue')
      expect(dynRes.error).toBeUndefined()
      expect(dynRes.locales).toEqual(['zh', 'en'])
      expect(dynRes.localesLoc?.line).toBe(4)
      expect(dynRes.staticLang).toBeUndefined()
    }
  })

  it('rejects invalid definePageMeta({ locales }) and locales in layout.vue with INVALID_PAGE_META', () => {
    const badExprs = [
      'true',
      '[]',
      'myLocales',
      '[myLocale]',
      '[...base]',
      '["zh", 123]',
      '[""]',
      '["  "]',
      '`zh-${x}`',
    ]
    for (const expr of badExprs) {
      const src = `<script setup lang="ts">
import { definePageMeta } from '@vue-static-template/core'
const myLocales = ['zh']
const myLocale = 'zh'
const base = ['zh']
const x = 'cn'
definePageMeta({ locales: ${expr} })
</script><template><div /></template>`

      const inspected = inspectPageMetaLocales(src, '/src/pages/a.vue')
      expect(inspected.error?.code, `expr=${expr}`).toBe('INVALID_PAGE_META')
      expect(inspected.error?.frame).toBeTruthy()
      expect(inspected.error?.hint).toBeTruthy()

      const checked = checkSfc(src, { filename: '/src/pages/a.vue' })
      expect(checked.ok, `checkSfc expr=${expr}`).toBe(false)
      expect(checked.errors.some((e) => e.code === 'INVALID_PAGE_META')).toBe(true)
    }

    const layoutSrc = `<script setup lang="ts">
import { definePageMeta } from '@vue-static-template/core'
definePageMeta({ locales: ['zh'] })
</script><template><slot /></template>`

    const layoutInspect = inspectPageMetaLocales(layoutSrc, '/src/pages/layout.vue')
    expect(layoutInspect.error?.code).toBe('INVALID_PAGE_META')
    expect(layoutInspect.localesLoc?.line).toBe(3)
    expect(inspectPageMetaLocales(layoutSrc, '/src/pages/blog/layout.vue').error?.code).toBe(
      'INVALID_PAGE_META',
    )
    expect(
      checkSfc(layoutSrc, { filename: '/src/pages/layout.vue' }).errors.some(
        (e) => e.code === 'INVALID_PAGE_META',
      ),
    ).toBe(true)
  })

  it('allows i18n PageContext keys and validates destructured usePage() keys', () => {
    const valid = `<script setup lang="ts">
import { usePage } from '@vue-static-template/core'
const page = usePage()
const { locale, locales, defaultLocale, alternates } = usePage()
</script>
<template>
  <p>{{ page.locale }} {{ page.locales?.length }} {{ page.defaultLocale }} {{ page.alternates?.en }}</p>
  <p>{{ locale }} {{ locales?.length }} {{ defaultLocale }} {{ alternates?.zh }}</p>
</template>`
    expect(checkSfc(valid, { filename: 'I18nPage.vue' })).toEqual({
      ok: true,
      errors: [],
      warnings: [],
    })

    const badDestructure = `<script setup lang="ts">
import { usePage } from '@vue-static-template/core'
const { locale, langCode } = usePage()
</script>
<template><p>{{ locale }} {{ langCode }}</p></template>`
    const res = checkSfc(badDestructure, { filename: 'BadDestructure.vue' })
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.code === 'UNKNOWN_PAGE_PROPERTY')).toBe(true)

    expect(DIAGNOSTIC_CATALOG.UNKNOWN_PAGE_PROPERTY!.hint).toContain('locale')
    expect(DIAGNOSTIC_CATALOG.UNKNOWN_PAGE_PROPERTY!.hint).toContain('locales')
    expect(DIAGNOSTIC_CATALOG.UNKNOWN_PAGE_PROPERTY!.hint).toContain('defaultLocale')
    expect(DIAGNOSTIC_CATALOG.UNKNOWN_PAGE_PROPERTY!.hint).toContain('alternates')
  })

  it('forbids passing or aliasing href.locale as a value in script and template', () => {
    const badCases = [
      `<script setup lang="ts">
import { href } from '@vue-static-template/core'
const fn = href.locale
</script><template><p>{{ fn('en', '/') }}</p></template>`,
      `<script setup lang="ts">
import { href } from '@vue-static-template/core'
const { locale } = href
</script><template><p>{{ locale('en', '/') }}</p></template>`,
      `<script setup lang="ts">
import { href } from '@vue-static-template/core'
</script><template><button :data-fn="href.locale">x</button></template>`,
    ]
    for (const src of badCases) {
      for (const runCheck of [checkSfc, checkSfcBrowser]) {
        const res = runCheck(src, { filename: 'BadHref.vue' })
        expect(res.ok).toBe(false)
        expect(res.errors.some((e) => e.code === 'INVALID_HREF_USAGE')).toBe(true)
      }
    }

    const okDirect = `<script setup lang="ts">
import { href } from '@vue-static-template/core'
const url = href.locale('en', '/about')
</script><template><a :href="url">About</a></template>`
    expect(checkSfc(okDirect, { filename: 'OkHref.vue' }).ok).toBe(true)

    expect(DIAGNOSTIC_CATALOG.STATIC_LANG_ON_MULTILOCALE_PAGE?.hint).toBeTruthy()
    expect(DIAGNOSTIC_CATALOG.STATIC_LANG_ON_MULTILOCALE_PAGE?.docsPath).toBe(
      '/framework/api/page-macros.html#define-page-meta',
    )
    expect(DIAGNOSTIC_CATALOG.INVALID_HREF_USAGE?.hint).toContain('const { locale } = href')
    expect(DIAGNOSTIC_CATALOG.INVALID_HREF_USAGE?.hint).toContain('href(route, params?)')
  })

  it('does not false-positive INVALID_HREF_USAGE when href is shadowed by a prop or local binding', () => {
    const shadowedCases = [
      `<script setup lang="ts">
defineProps<{ href?: { locale: string } }>()
</script><template><span :data-loc="href?.locale">{{ href?.locale }}</span></template>`,
      `<script setup lang="ts">
interface LinkProps {
  href?: { locale: string }
}
defineProps<LinkProps>()
</script><template><span :data-loc="href?.locale" /></template>`,
      `<script setup lang="ts">
const { href } = defineProps<{ href: { locale: string } }>()
</script><template><span :data-loc="href.locale" /></template>`,
      `<script setup lang="ts">
const href = { locale: 'zh' }
</script><template><span :data-loc="href.locale" /></template>`,
    ]
    for (const src of shadowedCases) {
      for (const runCheck of [checkSfc, checkSfcBrowser]) {
        const res = runCheck(src, { filename: 'ShadowedHref.vue' })
        expect(res.errors.filter((e) => e.code === 'INVALID_HREF_USAGE')).toEqual([])
      }
    }
  })

  it('preserves meta.locales in compilePage and keeps dist/browser.js free of node:* imports', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/tool.vue': `<script setup lang="ts">
import { definePageMeta, usePage } from '@vue-static-template/core'
const { locale } = usePage()
definePageMeta({ title: 'Tool', locales: false })
</script><template><p>{{ locale }}</p></template>`,
    })
    const opts = {
      entryFile: '/src/pages/tool.vue',
      i18n: { defaultLocale: 'zh', locales: ['zh', 'en'] },
      resolver,
      format: false,
    } as const
    const nodeRes = await compilePage({ ...opts, runtime: nodeRuntime })
    const browserRes = await compilePageBrowser(opts)
    expect(nodeRes.meta?.locales).toBe(false)
    expect(browserRes.meta?.locales).toBe(false)
    expect(browserRes.html).toContain('<p>zh</p>')

    const browserBundle = fs.readFileSync(path.join(CORE_ROOT, 'dist/browser.js'), 'utf8')
    expect(browserBundle).not.toMatch(/['"]node:/)
  })
})
