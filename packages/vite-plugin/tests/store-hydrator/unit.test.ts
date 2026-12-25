import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  collectPageStoreHeadHydrations,
  renderStoreHeadScripts,
  scanStoreModule,
} from '../../src/hydrator/script.js'

interface MockDomResult {
  attrs: Map<string, string>
  setCalls: Array<[string, string]>
  removeCalls: string[]
}

function executeHeadScript(
  scriptTag: string,
  options: {
    initialAttrs?: Record<string, string>
    local?: Record<string, string> | 'throw'
    session?: Record<string, string> | 'throw'
  } = {},
): MockDomResult {
  const match = /^<script>([\s\S]*)<\/script>$/.exec(scriptTag.trim())
  expect(match?.[1], `Expected single inline <script>, got: ${scriptTag}`).toBeTruthy()
  const code = match![1]!

  const attrs = new Map<string, string>(Object.entries(options.initialAttrs ?? {}))
  const setCalls: Array<[string, string]> = []
  const removeCalls: string[] = []
  const doc = {
    documentElement: {
      setAttribute(name: string, value: string) {
        setCalls.push([name, value])
        attrs.set(name, value)
      },
      removeAttribute(name: string) {
        removeCalls.push(name)
        attrs.delete(name)
      },
    },
  }

  const makeStorage = (backing: Record<string, string> | 'throw' | undefined) => {
    if (backing === 'throw') {
      return {
        getItem() {
          throw new Error('SecurityError: storage denied')
        },
      }
    }
    const map = backing ?? {}
    return {
      getItem(k: string) {
        return Object.prototype.hasOwnProperty.call(map, k) ? map[k]! : null
      },
    }
  }

  const run = new Function('document', 'localStorage', 'sessionStorage', code) as (
    d: typeof doc,
    l: ReturnType<typeof makeStorage>,
    s: ReturnType<typeof makeStorage>,
  ) => void
  run(doc, makeStorage(options.local), makeStorage(options.session))
  return { attrs, setCalls, removeCalls }
}

describe('store head hydrator: static AST scan & script execution', () => {
  it('scans persist: local/session, custom key, aliases, namespace, consts, and TS wrappers', () => {
    const mod = scanStoreModule(
      '/app/src/stores/all.ts',
      `
import { defineStore, defineStore as createStore } from '@vue-static-template/use'
import * as vstUse from '@vue-static-template/use'
import type { DefineStoreOptions } from '@vue-static-template/use'

const THEME_ID = 'theme'
const CUSTOM_KEY = 'app:' + THEME_ID
const SHARED_ATTRS = { compact: 'data-compact' } as const

export const useThemeStore = defineStore(
  THEME_ID,
  () => ({ mode: 'light' }),
  { persist: 'local', htmlAttrs: { mode: 'data-theme' } } as const,
)

export const useSessionStore = createStore(
  'prefs',
  () => ({ compact: false, density: 'normal' }),
  {
    persist: 'session' as const,
    key: CUSTOM_KEY,
    htmlAttrs: { ...SHARED_ATTRS, density: 'data-density' },
  } satisfies Record<string, unknown>,
)

export const useNsStore = vstUse.defineStore(
  'lang',
  () => ({ locale: 'en' }),
  { persist: 'local', htmlAttrs: { locale: 'lang' } },
)
`,
    )

    expect(mod.stores).toEqual([
      {
        id: 'theme',
        storage: 'local',
        key: 'vst:store:theme',
        htmlAttrs: [['mode', 'data-theme']],
        exportedNames: ['useThemeStore'],
      },
      {
        id: 'prefs',
        storage: 'session',
        key: 'app:theme',
        htmlAttrs: [
          ['compact', 'data-compact'],
          ['density', 'data-density'],
        ],
        exportedNames: ['useSessionStore'],
      },
      {
        id: 'lang',
        storage: 'local',
        key: 'vst:store:lang',
        htmlAttrs: [['locale', 'lang']],
        exportedNames: ['useNsStore'],
      },
    ])
  })

  it('skips omitted/false persist, custom serializer, dynamic persist/key, missing htmlAttrs, and pick/omit exclusions', () => {
    const mod = scanStoreModule(
      '/app/src/stores/skipped.ts',
      `
import { defineStore } from '@vue-static-template/use'

const customSerializer = { read: JSON.parse, write: JSON.stringify }
const dynamicKey = globalThis.location?.pathname ?? 'k'
const dynamicPersist = Math.random() > 0.5 ? 'local' : 'session'

export const useDefaultPersist = defineStore('a0', () => ({}), {
  htmlAttrs: { mode: 'data-theme' },
})
export const useNoPersist = defineStore('a', () => ({}), {
  persist: false,
  htmlAttrs: { mode: 'data-theme' },
})
export const useCustomSer = defineStore('b', () => ({}), {
  persist: 'local',
  serializer: customSerializer,
  htmlAttrs: { mode: 'data-theme' },
})
export const useDynKey = defineStore('c', () => ({}), {
  persist: 'local',
  key: dynamicKey,
  htmlAttrs: { mode: 'data-theme' },
})
export const useDynPersist = defineStore('d', () => ({}), {
  persist: dynamicPersist,
  htmlAttrs: { mode: 'data-theme' },
})
export const useNoAttrs = defineStore('e', () => ({}), {
  persist: 'local',
})
export const useOmittedAll = defineStore('f', () => ({}), {
  persist: 'local',
  omit: ['mode'],
  htmlAttrs: { mode: 'data-theme' },
})
export const usePickedPartial = defineStore('g', () => ({}), {
  persist: 'local',
  pick: ['mode'],
  htmlAttrs: { mode: 'data-theme', hidden: 'data-hidden' },
})
export const useInvalidAttr = defineStore('h', () => ({}), {
  persist: 'local',
  htmlAttrs: { bad: 'data-theme="x"><script>', ok: 'data-ok' },
})
export const useDynamicPick = defineStore('i', () => ({}), {
  persist: 'local',
  pick: globalThis.dynamicKeys as string[],
  htmlAttrs: { mode: 'data-theme' },
})
export const useDynamicOmit = defineStore('j', () => ({}), {
  persist: 'local',
  omit: globalThis.dynamicOmit as string[],
  htmlAttrs: { mode: 'data-theme' },
})
`,
    )

    expect(mod.stores).toEqual([
      {
        id: 'g',
        storage: 'local',
        key: 'vst:store:g',
        htmlAttrs: [['mode', 'data-theme']],
        exportedNames: ['usePickedPartial'],
      },
      {
        id: 'h',
        storage: 'local',
        key: 'vst:store:h',
        htmlAttrs: [['ok', 'data-ok']],
        exportedNames: ['useInvalidAttr'],
      },
    ])
  })

  it('selectively traces barrel re-exports and transitive local imports', () => {
    const files: Record<string, string> = {
      '/app/src/stores/theme.ts': `
        import { defineStore } from '@vue-static-template/use'
        export const useThemeStore = defineStore('theme', () => ({}), {
          persist: 'local',
          htmlAttrs: { mode: 'data-theme' },
        })
      `,
      '/app/src/stores/density.ts': `
        import { defineStore } from '@vue-static-template/use'
        export const useDensityStore = defineStore('density', () => ({}), {
          persist: 'local',
          htmlAttrs: { density: 'data-density' },
        })
      `,
      '/app/src/stores/index.ts': `
        export { useThemeStore } from './theme'
        export { useDensityStore } from './density'
      `,
      '/app/src/composables/useUi.ts': `
        import { useThemeStore } from '../stores'
        export function useUi() { return useThemeStore() }
      `,
    }

    const resolveImport = (spec: string, importer: string): string | null => {
      if (!spec.startsWith('.')) return null
      const base = path.posix.normalize(path.posix.join(path.posix.dirname(importer), spec))
      for (const candidate of [base, `${base}.ts`, `${base}/index.ts`]) {
        if (candidate in files) return candidate
      }
      return null
    }

    const { entries, trackedFiles } = collectPageStoreHeadHydrations({
      result: {
        scripts: [
          {
            fileName: 'assets/js/pages/index.js',
            code: `import { useUi } from '../composables/use-ui.js'\nuseUi()\n`,
          },
        ],
        localModules: [
          {
            fileName: 'assets/js/composables/use-ui.js',
            sourcePath: '/app/src/composables/useUi.ts',
          },
        ],
      },
      resolveImport,
      readFile: (p) => files[p]!,
    })

    expect(entries).toEqual([
      {
        storage: 'local',
        key: 'vst:store:theme',
        htmlAttrs: [['mode', 'data-theme']],
      },
    ])
    expect(trackedFiles).toContain('/app/src/composables/useUi.ts')
    expect(trackedFiles).toContain('/app/src/stores/index.ts')
    expect(trackedFiles).toContain('/app/src/stores/theme.ts')
    expect(trackedFiles).not.toContain('/app/src/stores/density.ts')
  })

  it('applies attribute set/remove semantics, ignores missing keys, handles invalid JSON and SecurityError, and escapes XSS keys', () => {
    expect(renderStoreHeadScripts([])).toEqual([])

    const evilKey = '</script><img src=x onerror=alert(1)><!--\u2028\u2029'
    const scripts = renderStoreHeadScripts([
      {
        storage: 'local',
        key: 'vst:store:broken',
        htmlAttrs: [['mode', 'data-broken']],
      },
      {
        storage: 'local',
        key: evilKey,
        htmlAttrs: [
          ['mode', 'data-theme'],
          ['compact', 'data-compact'],
          ['removed', 'data-removed'],
          ['missing', 'data-keep-ssr'],
          ['zero', 'data-zero'],
          ['empty', 'data-empty'],
        ],
      },
      {
        storage: 'session',
        key: 'vst:store:sess',
        htmlAttrs: [['tab', 'data-tab']],
      },
    ])

    expect(scripts).toHaveLength(1)
    const tag = scripts[0]!
    expect(tag).not.toContain('</script><img')
    expect(tag).not.toContain('<!--')
    expect(tag).not.toContain('\u2028')
    expect(tag).not.toContain('\u2029')
    expect(tag).toContain('\\u003c/script\\u003e')

    const res = executeHeadScript(tag, {
      initialAttrs: {
        'data-removed': 'old',
        'data-keep-ssr': 'ssr-default',
        'data-broken': 'untouched',
      },
      local: {
        'vst:store:broken': '{not valid json',
        [evilKey]: JSON.stringify({
          mode: 'dark',
          compact: true,
          removed: false,
          zero: 0,
          empty: '',
        }),
      },
      session: {
        'vst:store:sess': JSON.stringify({ tab: 'billing' }),
      },
    })

    expect(res.attrs.get('data-broken')).toBe('untouched')
    expect(res.attrs.get('data-theme')).toBe('dark')
    expect(res.attrs.get('data-compact')).toBe('true')
    expect(res.attrs.has('data-removed')).toBe(false)
    expect(res.attrs.get('data-keep-ssr')).toBe('ssr-default')
    expect(res.attrs.get('data-zero')).toBe('0')
    expect(res.attrs.get('data-empty')).toBe('')
    expect(res.attrs.get('data-tab')).toBe('billing')

    // Non-object JSON and SecurityError must never throw and must preserve SSR attributes
    const nonObjRes = executeHeadScript(tag, {
      initialAttrs: { 'data-theme': 'light', 'data-tab': 'home' },
      local: { [evilKey]: JSON.stringify(['not', 'an', 'object']) },
      session: 'throw',
    })
    expect(nonObjRes.attrs.get('data-theme')).toBe('light')
    expect(nonObjRes.attrs.get('data-tab')).toBe('home')
  })
})
