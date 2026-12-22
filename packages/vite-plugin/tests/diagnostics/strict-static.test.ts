import fs from 'node:fs'
import path from 'node:path'
import { build, type Logger } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { checkSite, vueStatic } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()

function createCaptureLogger(): { logger: Logger; warnings: string[]; infos: string[] } {
  const warnings: string[] = []
  const infos: string[] = []
  const noop = () => {}
  const logger: Logger = {
    hasWarned: false,
    info(msg) {
      infos.push(msg)
    },
    warn(msg) {
      this.hasWarned = true
      warnings.push(msg)
    },
    warnOnce(msg) {
      this.hasWarned = true
      warnings.push(msg)
    },
    error: noop,
    clearScreen: noop,
    hasErrorLogged: () => false,
  }
  return { logger, warnings, infos }
}

afterEach(cleanup)

describe('vite-plugin-vue-static client-JS attribution, reportStatic, and strictStatic gate', () => {
  it('passes strictStatic: true on 0 B JS multi-page static sites (even with navigation speculationrules) and logs concise report when reportStatic: true', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Zero JS</title></head><body><div id="app"></div></body></html>`,
      'src/components/StaticTag.vue': `<script setup lang="ts">
const { label } = defineProps<{ label: string }>()
</script>
<template><span class="tag">{{ label }}</span></template>
<style scoped>.tag { padding: 2px 6px; }</style>`,
      'src/pages/layout.vue': `<template><div class="shell"><header>Brand</header><main><slot /></main></div></template>`,
      'src/pages/index.vue': `<script setup lang="ts">
import StaticTag from '../components/StaticTag.vue'
</script>
<template><section><h1>Home</h1><StaticTag label="SSG" /></section></template>`,
      'src/pages/about.vue': `<template><section><h1>About</h1></section></template>`,
    })

    const { logger, infos } = createCaptureLogger()
    await build({
      root,
      configFile: false,
      logLevel: 'info',
      customLogger: logger,
      plugins: [vueStatic({ strictStatic: true, reportStatic: true })],
    })

    const distFiles = listFilesRecursive(path.join(root, 'dist'))
    expect(distFiles.filter((f) => f.endsWith('.js'))).toEqual([])
    const indexHtml = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf-8')
    expect(indexHtml).toContain('<script type="speculationrules">')

    const reportMsg = infos.find((m) => m.includes('Page client-JS attribution:'))
    expect(reportMsg).toBeDefined()
    expect(reportMsg).toContain('2 static (0 B JS), 0 interactive')
    expect(reportMsg).toContain('index.html (route "/"): 0 B JS')
    expect(reportMsg).toContain('about.html (route "/about"): 0 B JS')
  }, 30_000)

  it('attributes local zero-runtime component JS (ref + @click) with exact page -> component chain on strictStatic failure', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head></head><body><div id="app"></div></body></html>`,
      'src/components/DropdownMenu.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const open = ref(false)
function toggle() { open.value = !open.value }
</script>
<template>
  <div class="menu">
    <button type="button" @click="toggle">Menu</button>
    <ul v-show="open"><li>Item</li></ul>
  </div>
</template>`,
      'src/pages/index.vue': `<script setup lang="ts">
import DropdownMenu from '../components/DropdownMenu.vue'
</script>
<template><main><DropdownMenu /></main></template>`,
    })

    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic({ strictStatic: true })],
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err)
      expect(msg).toContain('[STRICT_STATIC_VIOLATION]')
      expect(msg).toContain('index.html')
      expect(msg).toContain('zero shared runtime')
      expect(msg).toContain('src/pages/index.vue -> src/components/DropdownMenu.vue')
      expect(msg).toContain('local reactive state (`ref`)')
      expect(msg).toContain('event handler (`@click`)')
      return true
    })
  }, 30_000)

  it('traces shared-reactivity runtime caused by a layout composable useXxx back to layout.vue -> child component', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head></head><body><div id="app"></div></body></html>`,
      'src/composables/useTheme.ts': `import { ref } from 'vite-plugin-vue-static/reactivity'
export function useTheme() {
  const mode = ref('light')
  const toggle = () => { mode.value = mode.value === 'light' ? 'dark' : 'light' }
  return { mode, toggle }
}
`,
      'src/components/ThemeToggle.vue': `<script setup lang="ts">
import { useTheme } from '../composables/useTheme'
const { mode, toggle } = useTheme()
</script>
<template><button type="button" @click="toggle">{{ mode }}</button></template>`,
      'src/pages/layout.vue': `<script setup lang="ts">
import ThemeToggle from '../components/ThemeToggle.vue'
</script>
<template><div class="layout"><ThemeToggle /><main><slot /></main></div></template>`,
      'src/pages/docs/intro.vue': `<template><article>Pure static prose</article></template>`,
    })

    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic({ strictStatic: true })],
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err)
      expect(msg).toContain('[STRICT_STATIC_VIOLATION]')
      expect(msg).toContain('docs/intro.html')
      expect(msg).toContain('shared reactivity runtime')
      expect(msg).toContain(
        'src/pages/docs/intro.vue -> src/pages/layout.vue -> src/components/ThemeToggle.vue',
      )
      expect(msg).toContain('external composable `useTheme` (src/composables/useTheme.ts)')
      expect(msg).toContain('[pulls shared reactivity runtime]')
      return true
    })

    // Also preserves exact .vue chain and composable source path under hash: 'all' + build.minify: true
    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        build: { minify: true },
        plugins: [vueStatic({ hash: 'all', strictStatic: true })],
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err)
      expect(msg).toContain('[STRICT_STATIC_VIOLATION]')
      expect(msg).toContain(
        'src/pages/docs/intro.vue -> src/pages/layout.vue -> src/components/ThemeToggle.vue',
      )
      expect(msg).toContain('external composable `useTheme` (src/composables/useTheme.ts)')
      expect(msg).toContain('[pulls shared reactivity runtime]')
      return true
    })
  }, 30_000)

  it('attributes watchEffect usage and supports selective strictStatic glob patterns (["minimal-*.html", "email/**"])', async () => {
    const baseFiles = {
      'index.html': `<!doctype html><html><head></head><body><div id="app"></div></body></html>`,
      'src/pages/minimal-button.vue': `<template><button type="button">Static Button</button></template>`,
      'src/pages/email/welcome.vue': `<template><table><tr><td>Welcome Email</td></tr></table></template>`,
      'src/pages/dashboard.vue': `<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
const count = ref(1)
watchEffect(() => {
  document.title = String(count.value)
})
</script>
<template><div>{{ count }}</div></template>`,
    }

    const passingRoot = createTempProject(baseFiles)
    await build({
      root: passingRoot,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ strictStatic: ['minimal-*.html', 'email/**'] })],
    })
    expect(fs.existsSync(path.join(passingRoot, 'dist/minimal-button.html'))).toBe(true)
    expect(fs.existsSync(path.join(passingRoot, 'dist/email/welcome.html'))).toBe(true)

    // Enforcing strictStatic across all pages catches dashboard.vue's watchEffect
    await expect(
      build({
        root: passingRoot,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic({ strictStatic: true })],
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err)
      expect(msg).toContain('[STRICT_STATIC_VIOLATION]')
      expect(msg).toContain('dashboard.html')
      expect(msg).toContain('src/pages/dashboard.vue')
      expect(msg).toContain('`watchEffect`')
      expect(msg).toContain('[pulls shared reactivity runtime]')
      return true
    })

    // Adding client JS inside email/** trips selective strictStatic: ['minimal-*.html', 'email/**']
    const failingEmailRoot = createTempProject({
      ...baseFiles,
      'src/pages/email/promo.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const claimed = ref(false)
function claim() { claimed.value = true }
</script>
<template><button @click="claim">{{ claimed }}</button></template>`,
    })

    await expect(
      build({
        root: failingEmailRoot,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic({ strictStatic: ['minimal-*.html', 'email/**'] })],
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err)
      expect(msg).toContain('[STRICT_STATIC_VIOLATION]')
      expect(msg).toContain('email/promo.html')
      expect(msg).not.toContain('dashboard.html')
      expect(msg).toContain('src/pages/email/promo.vue')
      return true
    })
  }, 30_000)

  it('ignores shell inline scripts in index.html consistently across vite build and check --full while catching executable page HTML scripts in both', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><script>document.documentElement.dataset.theme='dark'</script></head><body><div id="app"></div></body></html>`,
      'src/pages/minimal-button.vue': `<template><button type="button">Pure Static</button></template>`,
      'src/pages/about.vue': `<template><main><h1>About</h1></main></template>`,
    })

    const { logger, infos } = createCaptureLogger()
    await build({
      root,
      configFile: false,
      logLevel: 'info',
      customLogger: logger,
      plugins: [vueStatic({ strictStatic: ['minimal-button'], reportStatic: true })],
    })

    const minimalHtml = fs.readFileSync(path.join(root, 'dist/minimal-button.html'), 'utf-8')
    expect(minimalHtml).toContain("document.documentElement.dataset.theme='dark'")
    const reportMsg = infos.find((m) => m.includes('Page client-JS attribution:'))
    expect(reportMsg).toContain('minimal-button.html (route "/minimal-button"): 0 B JS')

    const checkPassed = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: { strictStatic: ['minimal-button'] },
    })
    expect(checkPassed.ok).toBe(true)
    expect(checkPassed.diagnostics.some((d) => d.code === 'STRICT_STATIC_VIOLATION')).toBe(false)

    // Executable <script> emitted inside page HTML itself MUST be caught by both vite build and check --full
    const rawScriptRoot = createTempProject({
      'index.html': `<!doctype html><html><head><script>document.documentElement.dataset.theme='dark'</script></head><body><div id="app"></div></body></html>`,
      'src/pages/minimal-button.vue': `<script setup lang="ts">
const rawSnippet = '<script>window.__injected = 1<' + '/script>'
</script>
<template><div v-html="rawSnippet"></div></template>`,
    })

    await expect(
      build({
        root: rawScriptRoot,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic({ strictStatic: ['minimal-button'] })],
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err)
      expect(msg).toContain('[STRICT_STATIC_VIOLATION]')
      expect(msg).toContain('minimal-button.html')
      expect(msg).toContain('raw <script> tag in page HTML')
      return true
    })

    const checkFailed = await checkSite({
      root: rawScriptRoot,
      configFile: false,
      full: true,
      pluginOptions: { strictStatic: ['minimal-button'] },
    })
    expect(checkFailed.ok).toBe(false)
    expect(checkFailed.diagnostics.some((d) => d.code === 'STRICT_STATIC_VIOLATION')).toBe(true)
  }, 30_000)
})
