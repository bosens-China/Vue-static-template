import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createServer } from 'vite'
import { checkSite } from '../../src/cli/check.js'
import { vueStatic } from '../../src/index.js'
import { createTempTracker, repoRoot } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const pluginDistEntry = path.resolve(import.meta.dirname, '../../dist/index.js')
const oxlintBin = path.join(repoRoot, 'node_modules/oxlint/bin/oxlint')
const oxlintPluginDist = path.resolve(import.meta.dirname, '../../dist/oxlint.js')

afterEach(cleanup)

describe('i18n dev 404, strictStatic logical matching, checkSite validations, and oxlint', () => {
  it('serves localized 404 fallback in dev server (including subpath base) and falls back to root 404', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>App</title></head><body></body></html>\n`,
      'src/pages/index.vue': `<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
const page = usePage()
</script>
<template><h1>Home {{ page.locale }}</h1></template>
`,
      'src/pages/404.vue': `<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
const page = usePage()
</script>
<template><h1>Not Found {{ page.locale }}</h1></template>
`,
    })

    const server = await createServer({
      root,
      base: '/sub/',
      configFile: false,
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
      resolve: { alias: { 'vite-plugin-vue-static': pluginDistEntry } },
      plugins: [
        vueStatic({
          i18n: {
            defaultLocale: 'zh',
            locales: ['zh', 'en'],
            htmlLangs: { zh: 'zh-CN', en: 'en-US' },
          },
          devtools: false,
        }),
      ],
    })
    try {
      await server.listen()
      const addr = server.httpServer?.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const baseUrl = `http://127.0.0.1:${port}`

      const enMissing = await fetch(`${baseUrl}/sub/en/does-not-exist`)
      expect(enMissing.status).toBe(404)
      const enMissingHtml = await enMissing.text()
      expect(enMissingHtml).toContain('Not Found en')
      expect(enMissingHtml).toContain('<html lang="en-US">')

      const zhMissing = await fetch(`${baseUrl}/sub/does-not-exist`)
      expect(zhMissing.status).toBe(404)
      const zhMissingHtml = await zhMissing.text()
      expect(zhMissingHtml).toContain('Not Found zh')
      expect(zhMissingHtml).toContain('<html lang="zh-CN">')

      const enDirect404 = await fetch(`${baseUrl}/sub/en/404.html`)
      expect(enDirect404.status).toBe(404)
    } finally {
      await server.close()
    }
  })

  it('matches strictStatic patterns against logical routes across all locales', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>App</title></head><body></body></html>\n`,
      'src/pages/index.vue': '<template><h1>Home</h1></template>\n',
      'src/pages/about.vue': `<script setup lang="ts">
import { ref, usePage } from 'vite-plugin-vue-static'
const page = usePage()
const count = ref(0)
function inc() { count.value++ }
</script>
<template>
  <button v-if="page.locale === 'en'" @click="inc">{{ count }}</button>
  <p v-else>Static ZH</p>
</template>
`,
    })

    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        resolve: { alias: { 'vite-plugin-vue-static': pluginDistEntry } },
        plugins: [
          vueStatic({
            i18n: { defaultLocale: 'zh', locales: ['zh', 'en'] },
            strictStatic: ['/about'],
            navigation: false,
          }),
        ],
      }),
    ).rejects.toThrow(/STRICT_STATIC_VIOLATION/)
  })

  it('validates layout locales, unknown locales, and warns on static lang in multi-locale pages in checkSite', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>App</title></head><body></body></html>\n`,
      'src/pages/layout.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ locales: ['zh'] })
</script>
<template><slot /></template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ title: 'Home', lang: 'zh-CN' })
</script>
<template><h1>Home</h1></template>
`,
      'src/pages/bad-locale.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ locales: ['zh', 'fr'] })
</script>
<template><h1>Bad</h1></template>
`,
      'src/pages/(grp)/about.vue': '<template><h1>About</h1></template>\n',
      'src/pages/en/about.vue': '<template><h1>About EN</h1></template>\n',
    })

    const res = await checkSite({
      root,
      configFile: false,
      pluginOptions: {
        i18n: { defaultLocale: 'zh', locales: ['zh', 'en'] },
      },
    })

    const codes = res.diagnostics.map((d) => d.code)
    expect(codes).not.toContain('ROUTE_CONFLICT')
    expect(codes).toContain('INVALID_PAGE_META')
    expect(codes).toContain('STATIC_LANG_ON_MULTILOCALE_PAGE')
    const unknownLocaleDiag = res.diagnostics.find(
      (d) => d.code === 'INVALID_PAGE_META' && d.message.includes('Unknown locale "fr"'),
    )
    expect(unknownLocaleDiag).toBeDefined()
    expect(unknownLocaleDiag?.line).toBe(3)
    expect(unknownLocaleDiag?.column).toBeGreaterThan(0)
    expect(unknownLocaleDiag?.frame).toContain("locales: ['zh', 'fr']")
    expect(unknownLocaleDiag?.hint).toBeTruthy()
    expect(unknownLocaleDiag?.docsUrl).toContain('#define-page-meta')

    const layoutDiag = res.diagnostics.find(
      (d) => d.code === 'INVALID_PAGE_META' && d.file.endsWith('layout.vue'),
    )
    expect(layoutDiag).toBeDefined()
    expect(layoutDiag?.line).toBe(3)
    expect(layoutDiag?.column).toBeGreaterThan(0)
    expect(layoutDiag?.frame).toContain("locales: ['zh']")
    expect(layoutDiag?.hint).toBeTruthy()
    expect(layoutDiag?.docsUrl).toContain('#define-page-meta')

    const staticLangDiag = res.diagnostics.find((d) => d.code === 'STATIC_LANG_ON_MULTILOCALE_PAGE')
    expect(staticLangDiag).toBeDefined()
    expect(staticLangDiag?.line).toBe(3)
    expect(staticLangDiag?.column).toBeGreaterThan(0)
    expect(staticLangDiag?.frame).toContain("lang: 'zh-CN'")
    expect(staticLangDiag?.hint).toBeTruthy()
    expect(staticLangDiag?.docsUrl).toContain('#define-page-meta')

    // Verify STATIC_LANG_ON_MULTILOCALE_PAGE is recognized by diagnostics.rules without UNKNOWN_DIAGNOSTIC_RULE
    const ruleRes = await checkSite({
      root,
      configFile: false,
      pluginOptions: {
        i18n: { defaultLocale: 'zh', locales: ['zh', 'en'] },
        diagnostics: { rules: { STATIC_LANG_ON_MULTILOCALE_PAGE: 'error' } },
      },
    })
    expect(ruleRes.diagnostics.map((d) => d.code)).not.toContain('UNKNOWN_DIAGNOSTIC_RULE')
    expect(
      ruleRes.diagnostics.find((d) => d.code === 'STATIC_LANG_ON_MULTILOCALE_PAGE')?.severity,
    ).toBe('error')
  })

  it('flags external href.locale usage and allows locally shadowed href in oxlint plugin', () => {
    const tmpDir = createTempProject({
      '.oxlintrc.json': JSON.stringify(
        {
          plugins: ['typescript', 'vue'],
          jsPlugins: [{ name: 'vue-static', specifier: oxlintPluginDist }],
          rules: { 'vue-static/no-external-compile-macro': 'error' },
        },
        null,
        2,
      ),
      'bad-ns.ts': `import * as vst from 'vite-plugin-vue-static'\nexport const u = vst.href.locale('en', '/')\n`,
      'bad-val.ts': `import { href } from 'vite-plugin-vue-static'\nexport const fn = href.locale\n`,
      'shadowed.vue': `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
function readParam(href: { locale: string }) {
  return href.locale
}
function destructureParam(href: { locale: string }) {
  const { locale } = href
  return locale
}
function localBinding(obj: { href: { locale: string } }) {
  const { href } = obj
  const { locale } = href
  return [href.locale, locale]
}
function catchAndLoop(items: Array<{ locale: string }>) {
  const out: string[] = []
  for (const href of items) out.push(href.locale)
  try {
    throw { locale: 'en' }
  } catch (href) {
    out.push((href as { locale: string }).locale)
  }
  return out
}
const ok = href('/')
</script>
<template><a :href="ok">{{ readParam({ locale: 'en' }) }}{{ destructureParam({ locale: 'zh' }) }}{{ localBinding({ href: { locale: 'en' } }) }}{{ catchAndLoop([]) }}</a></template>
`,
      'bad-vue.vue': `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
function leak() {
  {
    const href = { locale: 'en' }
    void href.locale
  }
  return href.locale
}
const { locale } = href
</script>
<template><p>{{ leak() }}{{ locale }}</p></template>
`,
    })

    const runOxlint = (file: string): { failed: boolean; output: string } => {
      try {
        const out = execFileSync(
          process.execPath,
          [oxlintBin, '--config', '.oxlintrc.json', file],
          {
            cwd: tmpDir,
            encoding: 'utf-8',
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        )
        return { failed: false, output: out }
      } catch (err) {
        const e = err as { status?: number | null; stdout?: string; stderr?: string }
        if (typeof e.status !== 'number') throw err
        return { failed: true, output: `${e.stdout ?? ''}\n${e.stderr ?? ''}` }
      }
    }

    const nsRes = runOxlint('bad-ns.ts')
    expect(nsRes.failed).toBe(true)
    expect(nsRes.output).toContain('EXTERNAL_COMPILE_ONLY_MACRO')

    const valRes = runOxlint('bad-val.ts')
    expect(valRes.failed).toBe(true)
    expect(valRes.output).toContain('INVALID_HREF_USAGE')
    expect(fs.existsSync(path.join(tmpDir, 'bad-val.ts'))).toBe(true)

    const shadowedRes = runOxlint('shadowed.vue')
    expect(shadowedRes.failed).toBe(false)
    expect(shadowedRes.output).not.toContain('INVALID_HREF_USAGE')

    const badVueRes = runOxlint('bad-vue.vue')
    expect(badVueRes.failed).toBe(true)
    expect(badVueRes.output).toContain('INVALID_HREF_USAGE')
  })
})
