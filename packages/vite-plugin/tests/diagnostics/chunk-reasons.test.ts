import { build, type Logger } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { inspectEmittedVueChunk } from '../../src/assets/report/chunk-reasons.js'
import { vueStatic } from '../../src/index.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
afterEach(cleanup)

const VITE_PRELOAD_SNIPPET = `
var scriptRel = "modulepreload";
var seen = {};
var __vitePreload = function preload(baseModule, deps) {
  let promise = Promise.resolve();
  if (deps && deps.length > 0) {
    const link = document.createElement("link");
    link.addEventListener("load", () => {});
    link.addEventListener("error", () => {});
  }
  function handlePreloadError(err) {
    const e = new Event("vite:preloadError", { cancelable: true });
    window.dispatchEvent(e);
    if (!e.defaultPrevented) throw err;
  }
  return promise.then(() => baseModule().catch(handlePreloadError));
};
`

function createCaptureLogger(): { logger: Logger; infos: string[] } {
  const infos: string[] = []
  const noop = () => {}
  return {
    infos,
    logger: {
      hasWarned: false,
      info(msg) {
        infos.push(msg)
      },
      warn: noop,
      warnOnce: noop,
      error: noop,
      clearScreen: noop,
      hasErrorLogged: () => false,
    },
  }
}

describe('inspectEmittedVueChunk __vitePreload filtering', () => {
  it('excludes Vite inlined __vitePreload load/error listeners and keeps forwarding-only detection', () => {
    const code = `import { initPanel } from "../components/panel.js";\n${VITE_PRELOAD_SNIPPET}\ninitPanel(document.querySelector('[data-c="panel-1"]'));\nexport { __vitePreload };`
    const inspected = inspectEmittedVueChunk({
      chunkFileName: 'assets/js/pages/hooks.js',
      code,
      absVueFile: undefined,
      chunkImportsByFile: new Map([
        ['assets/js/pages/hooks.js', ['assets/js/components/panel.js']],
      ]),
      localSourceByChunk: new Map(),
      vueCache: new Map(),
    })
    expect(inspected.reasons).toEqual([])
    expect(inspected.isForwardingOnly).toBe(true)
  })

  it('still reports real user @load and @error listeners even when __vitePreload is inlined or minified', () => {
    const unminified = `import { initPanel } from "../components/panel.js";\n${VITE_PRELOAD_SNIPPET}\nconst img = document.querySelector("img");\nimg.addEventListener("load", () => {});\n`
    const res1 = inspectEmittedVueChunk({
      chunkFileName: 'assets/js/pages/gallery.js',
      code: unminified,
      absVueFile: undefined,
      chunkImportsByFile: new Map([
        ['assets/js/pages/gallery.js', ['assets/js/components/panel.js']],
      ]),
      localSourceByChunk: new Map(),
      vueCache: new Map(),
    })
    expect(res1.isForwardingOnly).toBe(false)
    expect(res1.reasons).toContain('event handler (`@load`)')
    expect(res1.reasons.join(',')).not.toContain('@error')

    // Minified multi-declarator var where __vitePreload is mangled to `r`, next to user listener
    const minified = `var s="modulepreload",r=function(e,t){const l=document.createElement("link");l.addEventListener("load",()=>{}),l.addEventListener("error",()=>{});const n=new Event("vite:preloadError",{cancelable:!0});window.dispatchEvent(n);return e()},u=document.querySelector("img");u.addEventListener("load",()=>{});`
    const res2 = inspectEmittedVueChunk({
      chunkFileName: 'assets/js/pages/minified.js',
      code: minified,
      absVueFile: undefined,
      chunkImportsByFile: new Map(),
      localSourceByChunk: new Map(),
      vueCache: new Map(),
    })
    expect(res2.reasons).toContain('event handler (`@load`)')
    expect(res2.reasons.join(',')).not.toContain('@error')
  })

  it('does not misattribute @load/@error in reportStatic for lazy-hydrated pages while still attributing real user @load', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head></head><body><div id="app"></div></body></html>`,
      'src/components/LazyBox.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const clicks = ref(0)
function inc() { clicks.value++ }
</script>
<template><button type="button" @click="inc">{{ clicks }}</button></template>`,
      'src/components/HostPanel.vue': `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnInteraction } from 'vite-plugin-vue-static'
const LazyBox = defineAsyncComponent({
  loader: () => import('./LazyBox.vue'),
  hydrate: hydrateOnInteraction('click'),
})
</script>
<template><section><LazyBox /></section></template>`,
      'src/pages/hooks.vue': `<script setup lang="ts">
import HostPanel from '../components/HostPanel.vue'
</script>
<template><main><HostPanel /></main></template>`,
      'src/pages/photo.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const loaded = ref(false)
function onImgLoad() { loaded.value = true }
</script>
<template><img src="/pic.png" alt="pic" @load="onImgLoad" /><span>{{ loaded }}</span></template>`,
      'public/pic.png': 'fake-png',
    })

    const { logger, infos } = createCaptureLogger()
    await build({
      root,
      configFile: false,
      logLevel: 'info',
      customLogger: logger,
      plugins: [vueStatic({ reportStatic: true })],
    })

    const report = infos.find((m) => m.includes('Page client-JS attribution:'))
    expect(report).toBeDefined()
    const hooksSection = report!.split('  - photo.html')[0]!
    expect(hooksSection).toContain('hooks.html')
    expect(hooksSection).not.toContain('@load')
    expect(hooksSection).not.toContain('@error')

    const photoSection = report!.slice(report!.indexOf('  - photo.html'))
    expect(photoSection).toContain('event handler (`@load`)')
  }, 30_000)
})
