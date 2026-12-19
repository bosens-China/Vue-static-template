import { describe, expect, it } from 'vitest'
import { compileSfc as compileSfcNode } from '../../src/index.js'
import {
  VueStaticCompileError,
  compilePageBrowser,
  compileSfcBrowser,
  formatCode as formatBrowserCode,
} from '../../src/browser.js'
import { posixBasename, posixDirname, posixExtname, posixRelative } from '../../src/utils/path.js'
import { createMemoryResolver } from '../helpers.js'

describe('pure-JS POSIX path helpers', () => {
  it('matches Node POSIX behavior for dirname, basename, extname, and relative', () => {
    expect(posixDirname('assets/js/pages/docs/intro.js')).toBe('assets/js/pages/docs')
    expect(posixDirname('index.js')).toBe('.')
    expect(posixDirname('/root.vue')).toBe('/')

    expect(posixBasename('/project/src/components/MyCard.vue', '.vue')).toBe('MyCard')
    expect(posixBasename('C:\\repo\\pages\\docs\\[slug].vue', '.vue')).toBe('[slug]')
    expect(posixExtname('/project/Counter.vue')).toBe('.vue')
    expect(posixExtname('.gitignore')).toBe('')

    expect(posixRelative('assets/js/pages', 'assets/js/vendor')).toBe('../vendor')
    expect(posixRelative('assets/js/pages/docs', 'assets/js/components')).toBe('../../components')
    expect(posixRelative('assets/js/components', 'assets/js/components')).toBe('')
    expect(posixRelative('.', 'assets/js/vendor')).toBe('assets/js/vendor')
  })
})

describe('@vue-static-template/core/browser', () => {
  it('compiles a pure static SFC to HTML + scoped CSS with zero JS', async () => {
    const sfc = `
<script setup lang="ts">
const { title = 'Hello', items = ['A', 'B'] } = defineProps<{
  title?: string
  items?: string[]
}>()
const heading = title.toUpperCase()
</script>
<template>
  <section class="card">
    <h2>{{ heading }}</h2>
    <ul>
      <li v-for="item in items" :key="item">{{ item }}</li>
    </ul>
  </section>
</template>
<style scoped>
.card { padding: 16px; }
</style>
`
    const res = await compileSfcBrowser(sfc, 'Card.vue', { props: { title: 'Browser' } })
    expect(res.hasInteraction).toBe(false)
    expect(res.js).toBe('')
    expect(res.html).toContain('BROWSER')
    expect(res.html).toContain('<li>A</li>')
    expect(res.html).toContain('<li>B</li>')
    expect(res.html).toContain('data-v-card')
    expect(res.css).toContain('.card[data-v-card]')
  })

  it('compiles interactive TypeScript SFCs and strips TS syntax cleanly in browser', async () => {
    const sfc = `
<script setup lang="ts">
import type { Ref } from 'vue'
import { ref, computed, useTemplateRef } from 'vite-plugin-vue-static'
import { debounce, type DebouncedFunc } from 'lodash-es'

interface StepConfig {
  step: number
}
type Mode = 'inc' | 'dec'

const { initial = 1 } = defineProps<{ initial?: number }>()
const emit = defineEmits<{ change: [value: number] }>()

const count = ref<number>(initial)
const doubled = computed<number>(() => count.value * 2)
const inputEl = useTemplateRef<HTMLInputElement>('box')
const note = ref('')

function adjust(mode: Mode, cfg?: StepConfig): void {
  const delta = (cfg?.step ?? 1) as unknown as number
  count.value = mode === 'inc' ? count.value + delta : count.value - delta
  emit('change', count.value)
}

const syncFocus = debounce((label?: string): void => {
  const el = inputEl.value!
  if (el && label) el.setAttribute('aria-label', label satisfies string)
}, 50)
</script>
<template>
  <div class="counter">
    <p>{{ count }} / {{ doubled }}</p>
    <input ref="box" v-model="note" />
    <button @click="adjust('inc')">+1</button>
    <button @click="syncFocus('note')">Focus</button>
  </div>
</template>
<style scoped>
.counter { display: grid; gap: 8px; }
</style>
`
    const res = await compileSfcBrowser(sfc, 'Counter.vue', { props: { initial: 3 } })
    expect(res.hasInteraction).toBe(true)
    expect(res.usedNpmPackages).toEqual(['lodash-es'])
    expect(res.html).toContain('>3</span> / <span')
    expect(res.html).toContain('>6</span>')
    expect(res.js).toContain("import { debounce } from '../vendor/lodash-es.js'")
    expect(res.js).not.toContain('DebouncedFunc')
    expect(res.js).not.toContain('interface StepConfig')
    expect(res.js).not.toContain('type Mode')
    expect(res.js).not.toContain(': Mode')
    expect(res.js).not.toContain(': StepConfig')
    expect(res.js).not.toContain('as unknown')
    expect(res.js).not.toContain('satisfies')
    expect(res.js).toContain('let count = initial')
    expect(res.js).toContain('getDoubled')
    expect(res.js).toContain('onChange?.(count)')
    expect(res.js).toContain('updateCount()')

    // Ensure generated JS has valid JavaScript syntax (no leftover TS tokens)
    const strippedForFn = res.js.replace(/^import .+$/gm, '')
    expect(() => new Function(strippedForFn)).not.toThrow()
  })

  it('enforces the same compile validation diagnostics as the Node entry', async () => {
    const cases: Array<[string, string]> = [
      [
        '<script setup lang="ts">export default { data() { return {} } }</script><template><div /></template>',
        'NO_OPTIONS_API',
      ],
      [
        '<script setup lang="ts">const el = <div>hi</div></script><template><p /></template>',
        'NO_JSX',
      ],
      [
        `<script setup lang="ts">import { ref } from 'vue'\nconst n = ref(0)</script><template><p>{{ n }}</p></template>`,
        'UNSUPPORTED_VUE_IMPORT',
      ],
      [
        `<script setup lang="ts">import { onMounted } from 'vue'</script><template><p /></template>`,
        'UNSUPPORTED_VUE_IMPORT',
      ],
      [
        `<script setup lang="ts">import 'vue'</script><template><p /></template>`,
        'UNSUPPORTED_VUE_IMPORT',
      ],
      [
        `<script setup lang="ts">onMounted(() => {})</script><template><p /></template>`,
        'NO_LIFECYCLE_HOOK',
      ],
      [
        `<script setup lang="ts">const s = reactive({})</script><template><p /></template>`,
        'BANNED_VUE_API',
      ],
      [
        `<script setup lang="ts">const p = defineProps(['title'])</script><template><p /></template>`,
        'INVALID_DEFINE_PROPS',
      ],
      [
        `<script setup lang="ts">const e = defineEmits(['change'])</script><template><p /></template>`,
        'INVALID_DEFINE_EMITS',
      ],
      [
        `<script setup lang="ts">withDefaults(defineProps<{ a?: string }>(), { a: '1' })</script><template><p /></template>`,
        'NO_WITH_DEFAULTS',
      ],
    ]

    for (const [source, expectedCode] of cases) {
      let caught: unknown
      try {
        await compileSfcBrowser(source, 'Invalid.vue')
      } catch (err) {
        caught = err
      }
      expect(caught).toBeInstanceOf(VueStaticCompileError)
      expect((caught as VueStaticCompileError).diagnostic.code).toBe(expectedCode)
    }
  })

  it('formats HTML, CSS, and JS cleanly in browser and isolates concurrent Node + Browser calls', async () => {
    const formattedHtml = await formatBrowserCode(
      '<div><h1>Title</h1><p><span>Hi</span></p></div>',
      'html',
    )
    expect(formattedHtml).toBe('<div>\n  <h1>Title</h1>\n  <p><span>Hi</span></p>\n</div>\n')

    const formattedCss = await formatBrowserCode('.a{color:red;padding:4px;}.b{margin:0}', 'css')
    expect(formattedCss).toContain('.a {\n  color:red;\n  padding:4px;\n}')

    const sfc = `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const n = ref<number>(1)
const inc = (step?: number): void => { n.value += step ?? 1 }
</script>
<template><button @click="inc()">{{ n }}</button></template>
`
    const [nodeRes, browserRes] = await Promise.all([
      compileSfcNode(sfc, 'Dual.vue'),
      compileSfcBrowser(sfc, 'Dual.vue'),
    ])
    expect(nodeRes.hasInteraction).toBe(true)
    expect(browserRes.hasInteraction).toBe(true)
    expect(nodeRes.html).toContain('1')
    expect(browserRes.html).toContain('1')
    expect(browserRes.js).not.toContain('?: number')
  })

  it('compiles multi-component pages with compilePageBrowser', async () => {
    const resolver = createMemoryResolver({
      '/project/src/components/Badge.vue': `
<script setup lang="ts">
const { label } = defineProps<{ label: string }>()
</script>
<template><span class="badge">{{ label }}</span></template>
<style scoped>.badge { font-weight: 600; }</style>
`,
      '/project/src/pages/index.vue': `
<script setup lang="ts">
import Badge from '../components/Badge.vue'
</script>
<template><main><Badge label="Live" /></main></template>
`,
    })

    const res = await compilePageBrowser({
      entryFile: '/project/src/pages/index.vue',
      resolver,
    })

    expect(res.html).toContain('Live')
    expect(res.styles.some((s) => s.fileName === 'assets/css/components/badge.css')).toBe(true)
    expect(res.scripts).toEqual([])
  })

  it('produces identical lightweight-formatted HTML/CSS in Node and Browser and supports custom format callbacks', async () => {
    const sfc = `
<template><section class="box"><h2>Hi</h2><p><span>A</span> <span>B</span></p></section></template>
<style scoped>.box { padding: 8px; background: url(data:image/svg+xml;utf8,<svg/>); }</style>
`
    const [nodeRes, browserRes] = await Promise.all([
      compileSfcNode(sfc, 'Parity.vue'),
      compileSfcBrowser(sfc, 'Parity.vue'),
    ])
    expect(nodeRes.html).toBe(browserRes.html)
    expect(nodeRes.css).toBe(browserRes.css)
    expect(nodeRes.html).toContain('<span>A</span> <span>B</span>')
    expect(nodeRes.css).toContain('url(data:image/svg+xml;utf8,<svg/>);')

    const seenParsers: string[] = []
    const customRes = await compileSfcNode(sfc, 'Parity.vue', {
      format: (code, parser) => {
        seenParsers.push(parser)
        return `/*custom:${parser}*/${code}`
      },
    })
    expect(seenParsers).toEqual(['html', 'css'])
    expect(customRes.html.startsWith('/*custom:html*/')).toBe(true)
    expect(customRes.css.startsWith('/*custom:css*/')).toBe(true)
  })
})
