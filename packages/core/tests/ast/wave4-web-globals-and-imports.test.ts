import { describe, expect, it, vi } from 'vitest'
import {
  compilePage as compilePageBrowser,
  compileSfc as compileSfcBrowser,
} from '../../src/browser.js'
import { createScopedPageHref } from '../../src/compiler/routing/href.js'
import {
  compilePage,
  createComponentIdentityRegistry,
  type StaticDataResolver,
} from '../../src/index.js'
import { stripTypeScriptBrowser } from '../../src/runtime/ts-strip.js'
import {
  WebGlobalAccessError,
  evaluateWithWebGlobalTrap,
} from '../../src/utils/eval/web-globals.js'

function createMockResolver(
  files: Record<string, string>,
  modules: Record<string, Record<string, unknown>> = {},
  importMap: Record<string, string> = {},
): StaticDataResolver {
  return {
    resolveImport(specifier, importer) {
      const key = `${importer}::${specifier}`
      if (key in importMap) return importMap[key]!
      if (specifier in importMap) return importMap[specifier]!
      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        const dir = importer.slice(0, importer.lastIndexOf('/'))
        const parts = `${dir}/${specifier}`.split('/')
        const stack: string[] = []
        for (const p of parts) {
          if (!p || p === '.') continue
          if (p === '..') stack.pop()
          else stack.push(p)
        }
        const candidate = `/${stack.join('/')}`
        for (const ext of ['', '.ts', '.js', '.vue', '.css']) {
          if (`${candidate}${ext}` in files || `${candidate}${ext}` in modules) {
            return `${candidate}${ext}`
          }
        }
      }
      return null
    },
    readFile(filePath) {
      if (!(filePath in files)) throw new Error(`Missing file: ${filePath}`)
      return files[filePath]!
    },
    async loadStaticData(filePath) {
      return modules[filePath] ?? {}
    },
  }
}

describe('Wave 4 root-cause fixes (M2, H2, L1, L3)', () => {
  it('M2: intercepts Node 22/24 navigator & unlisted Web globals via sentinel and demotes to browser runtime identically in Node and Browser', async () => {
    const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator')

    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { detectMac, checkObservers } from './env'
const isMac = detectMac()
const hasObs = checkObservers()
const directRo = typeof ResizeObserver !== 'undefined'
const label = ref((isMac ? 'Cmd' : 'Ctrl') + ':' + String(hasObs) + ':' + String(directRo))
</script>
<template>
  <div class="info">{{ label }}</div>
</template>`

    const envModule = {
      detectMac: () => navigator.userAgent.includes('Macintosh'),
      checkObservers: () =>
        typeof ResizeObserver !== 'undefined' ||
        typeof IntersectionObserver !== 'undefined' ||
        typeof visualViewport !== 'undefined' ||
        typeof indexedDB !== 'undefined',
    }

    const resolver = createMockResolver(
      { '/app/src/pages/index.vue': sfc, '/app/src/pages/env.ts': 'export {}' },
      { '/app/src/pages/env.ts': envModule },
    )

    const nodeRes = await compilePage({ entryFile: '/app/src/pages/index.vue', resolver })
    // Must NOT silently fold Node's `navigator.userAgent` ("Node.js/24" -> false) into 0 B static HTML!
    expect(nodeRes.scripts.length).toBeGreaterThan(0)
    expect(nodeRes.scripts[0]!.code).toContain('detectMac()')
    expect(nodeRes.scripts[0]!.code).toContain('checkObservers()')
    expect(Object.getOwnPropertyDescriptor(globalThis, 'navigator')).toEqual(origNavDesc)

    // Simulate non-configurable host browser globals in compilePageBrowser / compileSfcBrowser
    const fakeHostKey = 'visualViewport'
    Object.defineProperty(globalThis, fakeHostKey, {
      value: { width: 9999 },
      configurable: true,
    })
    try {
      const browserRes = await compilePageBrowser({
        entryFile: '/app/src/pages/index.vue',
        resolver,
      })
      expect(browserRes.scripts.length).toBeGreaterThan(0)
      expect(browserRes.scripts[0]!.code).toContain('detectMac()')

      const sfcBrowser = await compileSfcBrowser(
        `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const w = ref(typeof visualViewport !== 'undefined' ? visualViewport.width : 0)
</script><template><span>{{ w }}</span></template>`,
      )
      expect(sfcBrowser.hasInteraction).toBe(true)
      expect(sfcBrowser.js).toContain('visualViewport')
      expect(sfcBrowser.html).not.toContain('9999')
    } finally {
      delete (globalThis as Record<string, unknown>)[fakeHostKey]
    }
  })

  it('H2: evaluates resolvable node_modules subpath static data to 0 B JS and marks runtime external modules with isExternalPackage', async () => {
    const iconSfc = `<script setup lang="ts">
import { ICON_MAP } from '@pkg/ui/utils/icons'
const { name = 'star' } = defineProps<{ name?: string }>()
const pathData = ICON_MAP[name] ?? ''
</script>
<template><svg class="ic"><path :d="pathData" /></svg></template>`

    const cmdSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { filterCmds } from '@pkg/ui/utils/cmd'
const q = ref('')
function run() { q.value = filterCmds(q.value) }
</script>
<template><button @click="run">{{ q }}</button></template>`

    const pageSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuIcon from '@pkg/ui/LuIcon.vue'
import LuCmd from '@pkg/ui/LuCmd.vue'
import { fmtLocal } from '../utils/local'
const n = ref('a')
function tap() { n.value = fmtLocal(n.value) }
</script>
<template>
  <LuIcon name="star" />
  <LuCmd />
  <button @click="tap">{{ n }}</button>
</template>`

    const resolver = createMockResolver(
      {
        '/app/src/pages/index.vue': pageSfc,
        '/app/src/utils/local.ts': 'export const fmtLocal = (s: string) => s.toUpperCase()',
        '/app/node_modules/@pkg/ui/LuIcon.vue': iconSfc,
        '/app/node_modules/@pkg/ui/LuCmd.vue': cmdSfc,
      },
      {
        '/app/node_modules/@pkg/ui/dist/utils/icons.js': { ICON_MAP: { star: 'M1 2L3 4' } },
      },
      {
        '@pkg/ui/LuIcon.vue': '/app/node_modules/@pkg/ui/LuIcon.vue',
        '@pkg/ui/LuCmd.vue': '/app/node_modules/@pkg/ui/LuCmd.vue',
        '@pkg/ui/utils/icons': '/app/node_modules/@pkg/ui/dist/utils/icons.js',
        '@pkg/ui/utils/cmd': '/app/node_modules/@pkg/ui/dist/utils/cmd.js',
      },
    )

    const registry = createComponentIdentityRegistry({ rootDir: '/app' })
    const res = await compilePage({
      entryFile: '/app/src/pages/index.vue',
      resolver,
      identityRegistry: registry,
    })

    // LuIcon folded ICON_MAP statically and emitted 0 B component JS & 0 icons localModule!
    expect(res.html).toContain('d="M1 2L3 4"')
    expect(res.scripts.some((s) => s.fileName.includes('lu-icon'))).toBe(false)
    expect(res.localModules?.some((m) => m.sourcePath.includes('icons.js'))).toBe(false)

    // LuCmd's runtime utility is marked isExternalPackage: true, while /app/src/utils/local.ts is not!
    const extMod = res.localModules?.find((m) => m.sourcePath.includes('cmd.js'))
    const localMod = res.localModules?.find((m) => m.sourcePath.includes('local.ts'))
    expect(extMod?.isExternalPackage).toBe(true)
    expect(localMod?.isExternalPackage).toBeUndefined()
  })

  it('L1: populates explicit baseFileName on component and shared style assets (preserving numeric suffixes like Step-2.vue and theme-1.css)', async () => {
    const step2Sfc = `<template><div class="step2">2</div></template><style scoped>.step2 { color: red; }</style>`
    const pageSfc = `<script setup lang="ts">
import '../styles/theme-1.css'
import '../other/theme-1.css'
import Step2 from '../components/Step-2.vue'
</script>
<template><Step2 /></template>`

    const resolver = createMockResolver({
      '/app/src/pages/index.vue': pageSfc,
      '/app/src/components/Step-2.vue': step2Sfc,
      '/app/src/styles/theme-1.css': '.t1 { color: blue; }',
      '/app/src/other/theme-1.css': '.t1b { color: green; }',
    })

    const res = await compilePage({ entryFile: '/app/src/pages/index.vue', resolver })
    const stepStyle = res.styles.find((s) => s.sourceFile?.endsWith('Step-2.vue'))!
    const themeA = res.styles.find((s) => s.sourceFile === '/app/src/styles/theme-1.css')!
    const themeB = res.styles.find((s) => s.sourceFile === '/app/src/other/theme-1.css')!

    expect(stepStyle.fileName).toBe('assets/css/components/step-2.css')
    expect(stepStyle.baseFileName).toBe('assets/css/components/step-2.css')
    expect(themeA.fileName).toBe('assets/css/shared/theme-1.css')
    expect(themeA.baseFileName).toBe('assets/css/shared/theme-1.css')
    expect(themeB.fileName).toBe('assets/css/shared/theme-1-2.css')
    expect(themeB.baseFileName).toBe('assets/css/shared/theme-1.css')
  })

  it('L3: strips multiline empty/default-with-empty type imports via top-level AST spans without mutating template literal strings', () => {
    const input = [
      'import Def, {',
      '  type OnlyType,',
      '}',
      "from 'pkg-a'",
      'import {',
      '  type T1,',
      '  type T2,',
      "} from 'pkg-b'",
      'export type { OnlyType }',
      'const snippet = `',
      "import {} from 'keep-me'",
      "import D, {} from 'keep-me-too'",
      'export {}',
      '`',
    ].join('\n')

    const out = stripTypeScriptBrowser(input, 'sample.ts')
    expect(out).toContain("import Def from 'pkg-a'")
    expect(out).not.toContain('pkg-b')
    // Template literal content must remain 100% intact!
    expect(out).toContain("import {} from 'keep-me'")
    expect(out).toContain("import D, {} from 'keep-me-too'")
    expect(out).toContain('export {}\n`')
  })
})

describe('evaluateWithWebGlobalTrap fast path & selective trapping', () => {
  it('skips globalThis trap installation for pure framework href() helper', async () => {
    const pureHref = createScopedPageHref({ rootPrefix: './', cleanUrls: false })
    const globalDefProps: PropertyKey[] = []
    const origDefineProperty = Object.defineProperty
    const defPropSpy = vi.spyOn(Object, 'defineProperty').mockImplementation((obj, prop, desc) => {
      if (obj === globalThis) globalDefProps.push(prop)
      return origDefineProperty(obj, prop, desc)
    })
    try {
      const out = evaluateWithWebGlobalTrap(
        `href('/posts/[slug]', { slug: 'hello' })`,
        { href: pureHref },
        new Set(['href']),
      )
      expect(out).toBe('./posts/hello.html')
      expect(globalDefProps).toHaveLength(0)

      const pageSfc = `<script setup lang="ts">
import { href } from '@vue-static-template/core'
const items = ['a', 'b', 'c']
</script>
<template>
  <nav><a v-for="s in items" :key="s" :href="href('/docs/[slug]', { slug: s })">{{ s }}</a></nav>
</template>`
      const resolver = createMockResolver({ '/app/src/pages/index.vue': pageSfc })
      const res = await compilePage({ entryFile: '/app/src/pages/index.vue', resolver })
      expect(res.html).toContain('href="./docs/a.html"')
      expect(res.html).toContain('href="./docs/c.html"')
      expect(res.scripts).toHaveLength(0)
      expect(globalDefProps).toHaveLength(0)
    } finally {
      defPropSpy.mockRestore()
    }
  })

  it('traps all WEB_RUNTIME_GLOBALS unconditionally for non-pure callables including 2-hop typeof/globalThis/BroadcastChannel checks', async () => {
    const pureUserFn = (x: number) => x * 2
    const trappedNames: string[] = []
    const origDefineProperty = Object.defineProperty
    const spy = vi.spyOn(Object, 'defineProperty').mockImplementation((obj, prop, desc) => {
      if (obj === globalThis && typeof prop === 'string') trappedNames.push(prop)
      return origDefineProperty(obj, prop, desc)
    })
    try {
      expect(
        evaluateWithWebGlobalTrap('pureUserFn(21)', { pureUserFn }, new Set(['pureUserFn'])),
      ).toBe(42)
      // Must trap both present (navigator, fetch, BroadcastChannel) and absent (document, ResizeObserver) web globals
      expect(trappedNames).toContain('document')
      expect(trappedNames).toContain('ResizeObserver')
      expect(trappedNames).toContain('navigator')
      expect(trappedNames).toContain('fetch')
      expect(trappedNames).toContain('BroadcastChannel')
      expect(trappedNames).toContain('WebSocket')
    } finally {
      spy.mockRestore()
    }

    // User-defined `href` (not framework pure helper) still traps web globals
    const userHrefNav = () => navigator.userAgent
    expect(() =>
      evaluateWithWebGlobalTrap('href()', { href: userHrefNav }, new Set(['href'])),
    ).toThrow(WebGlobalAccessError)

    // 2-hop helpers checking typeof document, globalThis.window?.innerWidth, 'localStorage' in globalThis, and BroadcastChannel/WebSocket
    const innerTitle = () => (typeof document !== 'undefined' ? document.title : 'ssr-fallback')
    const readTitle = () => innerTitle()
    const innerWin = () =>
      (globalThis as { window?: { innerWidth?: number } }).window?.innerWidth ?? 0
    const readWidth = () => innerWin()
    const innerStorage = () =>
      'localStorage' in globalThis
        ? (globalThis as { localStorage: Storage }).localStorage.length
        : -1
    const readStorage = () => innerStorage()
    const innerChannel = () => new BroadcastChannel('x')
    const openChannel = () => innerChannel()

    expect(() =>
      evaluateWithWebGlobalTrap('readTitle()', { readTitle }, new Set(['readTitle'])),
    ).toThrow(WebGlobalAccessError)
    expect(() =>
      evaluateWithWebGlobalTrap('readWidth()', { readWidth }, new Set(['readWidth'])),
    ).toThrow(WebGlobalAccessError)
    expect(() =>
      evaluateWithWebGlobalTrap('readStorage()', { readStorage }, new Set(['readStorage'])),
    ).toThrow(WebGlobalAccessError)
    expect(() =>
      evaluateWithWebGlobalTrap('openChannel()', { openChannel }, new Set(['openChannel'])),
    ).toThrow(WebGlobalAccessError)

    // End-to-end compilePage parity: 2-hop helpers are demoted to client runtime, never baked as SSR fallbacks
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { readTitle, readWidth, openChannel } from './env2'
const t = ref(readTitle())
const w = ref(readWidth())
const c = ref(String(openChannel()))
</script>
<template><div>{{ t }} {{ w }} {{ c }}</div></template>`
    const resolver = createMockResolver(
      { '/app/src/pages/index.vue': sfc, '/app/src/pages/env2.ts': 'export {}' },
      { '/app/src/pages/env2.ts': { readTitle, readWidth, openChannel } },
    )
    const res = await compilePage({ entryFile: '/app/src/pages/index.vue', resolver })
    expect(res.scripts.length).toBeGreaterThan(0)
    expect(res.scripts[0]!.code).toContain('readTitle()')
    expect(res.scripts[0]!.code).toContain('readWidth()')
    expect(res.scripts[0]!.code).toContain('openChannel()')
    expect(res.scripts[0]!.code).not.toContain('ssr-fallback')
  })
})
