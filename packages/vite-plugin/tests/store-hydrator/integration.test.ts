import fs from 'node:fs'
import path from 'node:path'
import { build, createServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { vueStatic } from '../../src/index.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()

const MOCK_USE_PACKAGE_FILES: Record<string, string> = {
  'node_modules/@vue-static-template/use/package.json': JSON.stringify({
    name: '@vue-static-template/use',
    type: 'module',
    main: './index.js',
    exports: { '.': './index.js' },
  }),
  'node_modules/@vue-static-template/use/index.js': `
export function defineStore(id, setup) {
  let instance
  return function useStore() {
    if (!instance) instance = { $id: id, ...setup() }
    return instance
  }
}
`,
}

function extractHeadSection(html: string): string {
  const match = /<head[^>]*>([\s\S]*?)<\/head>/i.exec(html)
  expect(match?.[1], `Expected <head> in HTML:\n${html}`).toBeTruthy()
  return match![1]!
}

function extractInlineHeadScripts(html: string): string[] {
  const head = extractHeadSection(html)
  const scripts: string[] = []
  const re = /<script(?![^>]*\b(?:src|type)\s*=)[^>]*>([\s\S]*?)<\/script>/gi
  let m = re.exec(head)
  while (m !== null) {
    scripts.push(m[1] ?? '')
    m = re.exec(head)
  }
  return scripts
}

async function startDevServer(root: string) {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: { '@': path.join(root, 'src') } },
    plugins: [vueStatic({ format: false })],
    server: { port: 0, host: '127.0.0.1', hmr: false },
  })
  await server.listen()
  const addr = server.httpServer?.address()
  const port = typeof addr === 'object' && addr ? addr.port : 0
  return { server, origin: `http://127.0.0.1:${port}` }
}

afterEach(cleanup)

describe('vite-plugin-vue-static store zero-flash <head> hydrator (build + dev)', () => {
  it('injects zero-flash <head> script per page for local/session/custom key, skips persist:false, and emits 0 B on unused strictStatic pages', async () => {
    const root = createTempProject({
      ...MOCK_USE_PACKAGE_FILES,
      'index.html': `<!doctype html><html><head><title>Store Test</title></head><body><div id="app"></div></body></html>`,
      'src/stores/theme.ts': `import { ref } from 'vite-plugin-vue-static/reactivity'
import { defineStore } from '@vue-static-template/use'

export const useThemeStore = defineStore(
  'theme',
  () => {
    const mode = ref('light')
    const toggle = () => { mode.value = mode.value === 'light' ? 'dark' : 'light' }
    return { mode, toggle }
  },
  { persist: 'local', htmlAttrs: { mode: 'data-theme' } },
)
`,
      'src/stores/session.ts': `import { ref } from 'vite-plugin-vue-static/reactivity'
import { defineStore } from '@vue-static-template/use'

export const usePrefsStore = defineStore(
  'prefs',
  () => {
    const density = ref('comfortable')
    return { density }
  },
  { persist: 'session', key: 'custom:prefs', htmlAttrs: { density: 'data-density' } },
)
`,
      'src/stores/ephemeral.ts': `import { ref } from 'vite-plugin-vue-static/reactivity'
import { defineStore } from '@vue-static-template/use'

export const useEphemeralStore = defineStore(
  'ephemeral',
  () => {
    const open = ref(false)
    return { open }
  },
  { htmlAttrs: { open: 'data-open' } },
)
`,
      'src/composables/useThemeBridge.ts': `import { useThemeStore } from '@/stores/theme'
export function useThemeBridge() {
  return useThemeStore()
}
`,
      'src/components/ThemeButton.vue': `<script setup lang="ts">
import { useThemeBridge } from '@/composables/useThemeBridge'
const { mode, toggle } = useThemeBridge()
</script>
<template><button type="button" @click="toggle">{{ mode }}</button></template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import ThemeButton from '@/components/ThemeButton.vue'
import { useThemeStore } from '@/stores/theme'
const { mode } = useThemeStore()
</script>
<template><main><h1>{{ mode }}</h1><ThemeButton /></main></template>
`,
      'src/pages/session-page.vue': `<script setup lang="ts">
import { usePrefsStore } from '@/stores/session'
const { density } = usePrefsStore()
</script>
<template><main>{{ density }}</main></template>
`,
      'src/pages/ephemeral-page.vue': `<script setup lang="ts">
import { useEphemeralStore } from '@/stores/ephemeral'
const { open } = useEphemeralStore()
</script>
<template><main>{{ open }}</main></template>
`,
      'src/pages/pure-static.vue': `<template><article><h1>Pure Static Page</h1></article></template>
`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(root, 'src') } },
      plugins: [vueStatic({ strictStatic: ['pure-static.html'] })],
    })

    const readDist = (rel: string) => fs.readFileSync(path.join(root, 'dist', rel), 'utf-8')

    // 1. index.html: persist: 'local', deduplicated across page + child component -> transitive bridge
    const indexHtml = readDist('index.html')
    const indexHeadScripts = extractInlineHeadScripts(indexHtml)
    expect(indexHeadScripts).toHaveLength(1)
    expect(indexHeadScripts[0]).toContain('[0,"vst:store:theme",[["mode","data-theme"]]]')
    expect(indexHeadScripts[0]!.match(/vst:store:theme/g)).toHaveLength(1)

    // 2. session-page.html: persist: 'session' + custom key
    const sessionHtml = readDist('session-page.html')
    const sessionHeadScripts = extractInlineHeadScripts(sessionHtml)
    expect(sessionHeadScripts).toHaveLength(1)
    expect(sessionHeadScripts[0]).toContain('[1,"custom:prefs",[["density","data-density"]]]')
    expect(sessionHeadScripts[0]).not.toContain('vst:store:theme')

    // 3. ephemeral-page.html: omitted persist (default false) -> NO <head> inline script
    const ephemeralHtml = readDist('ephemeral-page.html')
    expect(extractInlineHeadScripts(ephemeralHtml)).toEqual([])

    // 4. pure-static.html: 0 extra bytes, 0 executable scripts, strictStatic passed
    const staticHtml = readDist('pure-static.html')
    expect(extractInlineHeadScripts(staticHtml)).toEqual([])
    expect(staticHtml).not.toContain('localStorage')
    expect(staticHtml).not.toContain('sessionStorage')
    expect(staticHtml).not.toContain('<script type="module"')
  }, 30_000)

  it('injects matching zero-flash <head> script in vite dev (including layout stores) and updates after store edit', async () => {
    const root = createTempProject({
      ...MOCK_USE_PACKAGE_FILES,
      'index.html': `<!doctype html><html><head><title>Dev Store</title></head><body><div id="app"></div></body></html>`,
      'src/stores/theme.ts': `import { ref } from 'vite-plugin-vue-static/reactivity'
import { defineStore } from '@vue-static-template/use'

export const useThemeStore = defineStore(
  'theme',
  () => {
    const mode = ref('light')
    return { mode }
  },
  { persist: 'local', htmlAttrs: { mode: 'data-theme' } },
)
`,
      'src/composables/useThemeFromLayout.ts': `import { useThemeStore } from '@/stores/theme'
export function useThemeFromLayout() {
  return useThemeStore()
}
`,
      'src/pages/layout.vue': `<script setup lang="ts">
import { useThemeFromLayout } from '@/composables/useThemeFromLayout'
const { mode } = useThemeFromLayout()
</script>
<template><div class="shell" :data-mode="mode"><slot /></div></template>
`,
      'src/pages/index.vue': `<template><main><h1>Home</h1></main></template>
`,
      'src/pages/plain/index.vue': `<template><main><h1>Sub</h1></main></template>
`,
    })

    const { server, origin } = await startDevServer(root)
    try {
      const html1 = await (await fetch(`${origin}/`)).text()
      const scripts1 = extractInlineHeadScripts(html1)
      expect(scripts1).toHaveLength(1)
      expect(scripts1[0]).toContain('[0,"vst:store:theme",[["mode","data-theme"]]]')

      // Nested page inheriting layout.vue also gets the zero-flash head script
      const subHtml = await (await fetch(`${origin}/plain/`)).text()
      const subScripts = extractInlineHeadScripts(subHtml)
      expect(subScripts).toHaveLength(1)
      expect(subScripts[0]).toContain('[0,"vst:store:theme",[["mode","data-theme"]]]')

      // Editing the store file invalidates the cached store scan and emits the updated head script
      const storeFile = path.join(root, 'src/stores/theme.ts')
      fs.writeFileSync(
        storeFile,
        `import { ref } from 'vite-plugin-vue-static/reactivity'
import { defineStore } from '@vue-static-template/use'

export const useThemeStore = defineStore(
  'theme',
  () => {
    const mode = ref('light')
    return { mode }
  },
  { persist: 'session', key: 'updated:theme', htmlAttrs: { mode: 'data-color-scheme' } },
)
`,
        'utf-8',
      )
      // Trigger handleHotUpdate directly as Vite watcher does on transitive store file save
      const mod = server.moduleGraph.getModuleById(storeFile)
      for (const plugin of server.config.plugins) {
        if (
          plugin.name === 'vite-plugin-vue-static' &&
          typeof plugin.handleHotUpdate === 'function'
        ) {
          await plugin.handleHotUpdate({
            file: storeFile,
            timestamp: Date.now(),
            modules: mod ? [mod] : [],
            read: () => fs.readFileSync(storeFile, 'utf-8'),
            server,
          })
        }
      }

      const html2 = await (await fetch(`${origin}/`)).text()
      const scripts2 = extractInlineHeadScripts(html2)
      expect(scripts2).toHaveLength(1)
      expect(scripts2[0]).toContain('[1,"updated:theme",[["mode","data-color-scheme"]]]')
    } finally {
      await server.close()
    }
  }, 30_000)

  it('escapes XSS-hostile custom keys safely through build HTML formatting and isolates barrel re-exports per page', async () => {
    const root = createTempProject({
      ...MOCK_USE_PACKAGE_FILES,
      'index.html': `<!doctype html><html><head><title>Escape + Barrel</title></head><body><div id="app"></div></body></html>`,
      'src/stores/evil.ts': `import { ref } from 'vite-plugin-vue-static/reactivity'
import { defineStore } from '@vue-static-template/use'

export const useEvilStore = defineStore(
  'evil',
  () => ({ mode: ref('light') }),
  {
    persist: 'local',
    key: '</script><img src=x onerror=alert(1)><!--',
    htmlAttrs: { mode: 'data-theme' },
  },
)
`,
      'src/stores/other.ts': `import { ref } from 'vite-plugin-vue-static/reactivity'
import { defineStore } from '@vue-static-template/use'

export const useOtherStore = defineStore(
  'other',
  () => ({ density: ref('compact') }),
  { persist: 'local', htmlAttrs: { density: 'data-density' } },
)
`,
      'src/stores/index.ts': `export { useEvilStore } from './evil'
export { useOtherStore } from './other'
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { useEvilStore } from '@/stores'
const { mode } = useEvilStore()
</script>
<template><main>{{ mode }}</main></template>
`,
      'src/pages/other.vue': `<script setup lang="ts">
import { useOtherStore } from '@/stores'
const { density } = useOtherStore()
</script>
<template><main>{{ density }}</main></template>
`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(root, 'src') } },
      plugins: [vueStatic()],
    })

    const indexHtml = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf-8')
    expect(indexHtml).not.toContain('</script><img')
    expect(indexHtml).not.toContain('<!--')
    expect(indexHtml).toContain('\\u003c/script\\u003e')
    expect(indexHtml).not.toContain('data-density')

    const otherHtml = fs.readFileSync(path.join(root, 'dist/other.html'), 'utf-8')
    const otherScripts = extractInlineHeadScripts(otherHtml)
    expect(otherScripts).toHaveLength(1)
    expect(otherScripts[0]).toContain('[0,"vst:store:other",[["density","data-density"]]]')
    expect(otherScripts[0]).not.toContain('data-theme')
  }, 30_000)

  it('emits 0 extra <head> scripts in vite dev on pages without persistent htmlAttrs stores', async () => {
    const root = createTempProject({
      ...MOCK_USE_PACKAGE_FILES,
      'index.html': `<!doctype html><html><head><title>Dev Static</title></head><body><div id="app"></div></body></html>`,
      'src/pages/index.vue': `<template><main><h1>Zero Store</h1></main></template>
`,
    })

    const { server, origin } = await startDevServer(root)
    try {
      const html = await (await fetch(`${origin}/`)).text()
      expect(extractInlineHeadScripts(html)).toEqual([])
      expect(html).not.toContain('localStorage')
      expect(html).not.toContain('sessionStorage')
    } finally {
      await server.close()
    }
  }, 30_000)

  it('retains transitive store HMR tracking across pure CSS HMR edits in vite dev', async () => {
    const root = createTempProject({
      ...MOCK_USE_PACKAGE_FILES,
      'index.html': `<!doctype html><html><head><title>CSS</title></head><body><div id="app"></div></body></html>`,
      'src/stores/theme.ts': `import { ref } from 'vite-plugin-vue-static/reactivity'\nimport { defineStore } from '@vue-static-template/use'\nexport const useThemeStore = defineStore('theme', () => ({ mode: ref('light') }), { persist: 'local', htmlAttrs: { mode: 'data-theme' } })\n`,
      'src/composables/useTheme.ts': `import { useThemeStore } from '../stores/theme'\nexport function useTheme() { return useThemeStore() }\n`,
      'src/pages/index.vue': `<script setup lang="ts">\nimport { useTheme } from '../composables/useTheme'\nconst { mode } = useTheme()\n</script>\n<template><main>{{ mode }}</main></template>\n<style scoped>main { color: red; }</style>\n`,
    })
    const { server, origin } = await startDevServer(root)
    try {
      expect(extractInlineHeadScripts(await (await fetch(`${origin}/`)).text())[0]).toContain(
        '"data-theme"',
      )
      const triggerHmr = async (file: string) => {
        const mod = server.moduleGraph.getModuleById(file)
        for (const plugin of server.config.plugins) {
          if (
            plugin.name === 'vite-plugin-vue-static' &&
            typeof plugin.handleHotUpdate === 'function'
          ) {
            await plugin.handleHotUpdate({
              file,
              timestamp: Date.now(),
              modules: mod ? [mod] : [],
              read: () => fs.readFileSync(file, 'utf-8'),
              server,
            })
          }
        }
      }
      const pagePath = path.join(root, 'src/pages/index.vue')
      fs.writeFileSync(pagePath, fs.readFileSync(pagePath, 'utf-8').replace('red;', 'blue;'))
      await triggerHmr(pagePath)

      const storePath = path.join(root, 'src/stores/theme.ts')
      fs.writeFileSync(
        storePath,
        fs.readFileSync(storePath, 'utf-8').replace("'data-theme'", "'data-appearance'"),
      )
      await triggerHmr(storePath)

      const script = extractInlineHeadScripts(await (await fetch(`${origin}/`)).text())[0]
      expect(script).toContain('"data-appearance"')
      expect(script).not.toContain('"data-theme"')
    } finally {
      await server.close()
    }
  }, 30_000)
})
