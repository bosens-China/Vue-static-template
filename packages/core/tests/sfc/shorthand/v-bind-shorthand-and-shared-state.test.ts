import { describe, expect, it } from 'vitest'
import {
  compilePage,
  compileSfc,
  computed,
  ref,
  toValue,
  type MaybeRefOrGetter,
  type StaticDataResolver,
} from '../../../src/index.js'
import * as domRuntime from '../../../src/runtime/dom/index.js'
import * as reactivityRuntime from '../../../src/runtime/reactivity.js'
import { createMemoryResolver } from '../../helpers.js'
import { MiniDocument } from '../../reliability/dom-harness.js'
import { mountCompiledSfc } from '../../reliability/helpers/compile-runner.js'

function executeCompiledPageWithModules(
  page: Awaited<ReturnType<typeof compilePage>>,
  localModuleImpls: Record<string, Record<string, unknown>>,
): MiniDocument {
  const doc = new MiniDocument(page.html)
  const exportsByPath = new Map<string, Record<string, unknown>>()
  for (const [key, mod] of Object.entries(localModuleImpls)) {
    exportsByPath.set(key, mod)
  }

  const evalMod = (fileName: string, code: string): void => {
    const imported: Record<string, unknown> = {}
    const stripped = code
      .replace(
        /^\s*import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]\s*;?\s*$/gm,
        (_m, specs: string, spec: string) => {
          const normalized = spec.replace(/^(?:\.\.\/)+|^\.\//, '')
          const mod = spec.includes('@vue-static-template/core/reactivity')
            ? (reactivityRuntime as unknown as Record<string, unknown>)
            : spec.includes('@vue-static-template/core/dom')
              ? (domRuntime as unknown as Record<string, unknown>)
              : (exportsByPath.get(normalized) ?? {})
          for (const part of specs.split(',')) {
            const [rawName, rawAlias] = part.trim().split(/\s+as\s+/)
            const name = rawName!.trim()
            imported[(rawAlias ?? name).trim()] = mod[name]
          }
          return ''
        },
      )
      .replace(/export\s+function\s+([A-Za-z_$][\w$]*)/g, 'const $1 = __exports.$1 = function $1')
      .replace(/export\s+const\s+([A-Za-z_$][\w$]*)/g, 'const $1 = __exports.$1')

    const __exports: Record<string, unknown> = {}
    const fn = new Function('document', 'console', '__exports', ...Object.keys(imported), stripped)
    fn(doc, console, __exports, ...Object.values(imported))
    exportsByPath.set(fileName.replace(/^assets\/js\//, ''), __exports)
    exportsByPath.set(fileName.replace(/^assets\/js\/components\//, 'components/'), __exports)
    exportsByPath.set(fileName.replace(/^assets\/js\/components\//, ''), __exports)
  }

  for (const s of page.scripts.filter((x) => x.fileName.startsWith('assets/js/components/'))) {
    evalMod(s.fileName, s.code)
  }
  const pageScript = page.scripts.find((x) => x.fileName.startsWith('assets/js/pages/'))
  if (pageScript) evalMod(pageScript.fileName, pageScript.code)
  return doc
}

describe('Vue 3.4 v-bind shorthand matrix (:title, :user-name, <slot :name>, dynamic :key)', () => {
  it('supports static and reactive :title and :user-name camelCase shorthands', async () => {
    const staticSfc = `<script setup lang="ts">
const title = 'Static Guide'
const userName = 'ada-lovelace'
</script>
<template>
  <article :title :user-name>Static</article>
</template>`
    const staticRes = await compileSfc(staticSfc, '/src/StaticShorthand.vue', { format: false })
    expect(staticRes.hasInteraction).toBe(false)
    expect(staticRes.html).toContain('title="Static Guide"')
    expect(staticRes.html).toContain('user-name="ada-lovelace"')

    const reactiveSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const title = ref('Draft')
const userName = ref('alice')

function rename() {
  title.value = 'Published'
  userName.value = 'bob'
}
</script>
<template>
  <section>
    <div class="card" :title :user-name>Body</div>
    <button class="btn" type="button" @click="rename">Rename</button>
  </section>
</template>`
    const { doc, html } = await mountCompiledSfc(reactiveSfc, '/src/ReactiveShorthand.vue')
    expect(html).toContain('title="Draft"')
    expect(html).toContain('user-name="alice"')

    const card = doc.querySelector('.card')!
    expect(card.getAttribute('title')).toBe('Draft')
    expect(card.getAttribute('user-name')).toBe('alice')

    doc.querySelector('.btn')!.click()
    expect(card.getAttribute('title')).toBe('Published')
    expect(card.getAttribute('user-name')).toBe('bob')
  })

  it('supports static <slot :name> shorthand and rejects reactive <slot :name>', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Panel.vue': `<script setup lang="ts">
const { name } = defineProps<{ name: string }>()
</script>
<template>
  <div class="panel"><slot :name>fallback</slot></div>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import Panel from '../components/Panel.vue'
</script>
<template>
  <Panel name="summary">
    <template #summary><strong>Matched Summary</strong></template>
  </Panel>
</template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(page.html).toContain('<div class="panel"><strong>Matched Summary</strong></div>')
    expect(page.scripts).toEqual([])

    const reactiveSlotSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const name = ref('summary')
</script>
<template><slot :name /></template>`
    await expect(compileSfc(reactiveSlotSfc, '/src/BadSlot.vue')).rejects.toMatchObject({
      diagnostic: { code: 'NO_DYNAMIC_SLOT_NAME' },
    })
  })

  it('preserves real DOM row nodes with Vue 3.4 dynamic :key shorthand in v-for', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const keys = ref(['alpha', 'beta'])

function reverse() {
  keys.value = [...keys.value].reverse()
}
</script>
<template>
  <div>
    <ul>
      <li v-for="key in keys" :key class="row">{{ key }}</li>
    </ul>
    <button class="rev" type="button" @click="reverse">Reverse</button>
  </div>
</template>`

    const { doc } = await mountCompiledSfc(sfc, '/src/KeyShorthand.vue')
    const before = doc.querySelectorAll('.row')
    expect(before.map((el) => el.textContent)).toEqual(['alpha', 'beta'])
    const [alphaNode, betaNode] = before

    doc.querySelector('.rev')!.click()
    const after = doc.querySelectorAll('.row')
    expect(after.map((el) => el.textContent)).toEqual(['beta', 'alpha'])
    expect(after[0]).toBe(betaNode)
    expect(after[1]).toBe(alphaNode)
  })
})

describe('cross-component shared top-level ref state and toValue prop-getter composable', () => {
  it('shares a module-level ref across sibling components and probes initial HTML', async () => {
    const sharedCount = ref(1)
    const useSharedCounter = () => ({
      count: sharedCount,
      inc: () => {
        sharedCount.value++
      },
    })

    const base = createMemoryResolver({
      '/src/composables/useSharedCounter.ts': 'export function useSharedCounter() {}',
      '/src/components/CounterA.vue': `<script setup lang="ts">
import { useSharedCounter } from '../composables/useSharedCounter'
const { count, inc } = useSharedCounter()
</script>
<template>
  <div class="a">
    <span class="a-val">{{ count }}</span>
    <button class="a-inc" type="button" @click="inc">+A</button>
  </div>
</template>`,
      '/src/components/CounterB.vue': `<script setup lang="ts">
import { useSharedCounter } from '../composables/useSharedCounter'
const { count } = useSharedCounter()
</script>
<template>
  <div class="b">
    <span class="b-val">{{ count }}</span>
  </div>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import CounterA from '../components/CounterA.vue'
import CounterB from '../components/CounterB.vue'
</script>
<template>
  <main><CounterA /><CounterB /></main>
</template>`,
    })

    const resolver: StaticDataResolver = {
      resolveImport: base.resolveImport,
      readFile: base.readFile,
      async loadStaticData(filePath) {
        if (filePath === '/src/composables/useSharedCounter.ts') {
          return { useSharedCounter }
        }
        return base.loadStaticData(filePath)
      },
    }

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(page.html).toMatch(/<span class="a-val"[^>]*>1<\/span>/)
    expect(page.html).toMatch(/<span class="b-val"[^>]*>1<\/span>/)

    const doc = executeCompiledPageWithModules(page, {
      'composables/use-shared-counter.js': { useSharedCounter },
    })

    expect(doc.querySelector('.a-val')!.textContent).toBe('1')
    expect(doc.querySelector('.b-val')!.textContent).toBe('1')

    doc.querySelector('.a-inc')!.click()
    expect(doc.querySelector('.a-val')!.textContent).toBe('2')
    expect(doc.querySelector('.b-val')!.textContent).toBe('2')
  })

  it('tracks parent reactive prop changes via a toValue(getter) composable inside child', async () => {
    const useDoubleLabel = (source: MaybeRefOrGetter<number>) =>
      computed(() => `Total: ${toValue(source) * 2}`)

    const resolver = createMemoryResolver({
      '/src/composables/useDoubleLabel.ts': 'export function useDoubleLabel() {}',
      '/src/components/ScoreBadge.vue': `<script setup lang="ts">
import { useDoubleLabel } from '../composables/useDoubleLabel'

const { score } = defineProps<{ score: number }>()
const label = useDoubleLabel(() => score)
</script>
<template>
  <span class="badge">{{ label }}</span>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import ScoreBadge from '../components/ScoreBadge.vue'

const score = ref(3)
function bump() {
  score.value += 2
}
</script>
<template>
  <main>
    <ScoreBadge :score="score" />
    <button class="bump" type="button" @click="bump">+2</button>
  </main>
</template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const doc = executeCompiledPageWithModules(page, {
      'composables/use-double-label.js': { useDoubleLabel },
    })

    expect(doc.querySelector('.badge')!.textContent).toBe('Total: 6')
    doc.querySelector('.bump')!.click()
    expect(doc.querySelector('.badge')!.textContent).toBe('Total: 10')
  })
})
