import { describe, expect, it } from 'vitest'
import { checkSfc } from '../../src/index.js'
import { mountCompiledPage } from '../reliability/helpers/compile-runner.js'

const CHILD = `<script setup lang="ts">
const emit = defineEmits<{ close: [n: number] }>()
</script>
<template><button class="child" type="button" @click="emit('close', 7)">x</button></template>`

const MIDDLE = `<script setup lang="ts">
import Child from './Child.vue'
const emit = defineEmits<{ close: [n: number] }>()
</script>
<template><div class="mid"><Child @close="emit('close', $event)" /></div></template>`

function page(signal: boolean, body: string): string {
  return `<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
import Child from '../components/Child.vue'
import Middle from '../components/Middle.vue'
const log = ref('')
function handle(tag: string, v?: number) { log.value += tag + String(v ?? '') + ';' }
${signal ? 'watchEffect(() => {})' : ''}
</script>
<template><main>${body}<span class="log">{{ log }}</span></main></template>`
}

const codes = (source: string): string[] => checkSfc(source).errors.map((d) => d.code)

describe('component @event inline calls run on emit, not at init (S3)', () => {
  for (const signal of [false, true]) {
    it(`wraps call handlers and forwards $event (${signal ? 'signal' : 'erased'} parent)`, async () => {
      const app = await mountCompiledPage({
        '/src/components/Child.vue': CHILD,
        '/src/components/Middle.vue': MIDDLE,
        '/src/pages/index.vue': page(
          signal,
          `<Child @close="handle('a', $event)" /><Middle @close="handle('m', $event)" />`,
        ),
      })
      const log = () => app.doc.querySelector('.log')!.textContent
      expect(log()).toBe('')
      const [direct, nested] = app.doc.querySelectorAll('.child')
      direct!.click()
      expect(log()).toBe('a7;')
      nested!.click()
      expect(log()).toBe('a7;m7;')
    })
  }
})

describe('emit rewriting in templates (M1 + template literal names)', () => {
  it('rewrites calls through a custom emit variable and `emit(`evt`)`', async () => {
    const app = await mountCompiledPage({
      '/src/components/Child.vue': `<script setup lang="ts">
const fire = defineEmits<{ a: [v: number]; b: [] }>()
function emitB() { fire(\`b\`) }
</script>
<template><button class="fa" type="button" @click="fire('a', 1)">a</button><button class="fb" type="button" @click="emitB">b</button><button class="fc" type="button" @click="fire(\`a\`, 2)">c</button></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import Child from '../components/Child.vue'
const log = ref('')
function onA(v: number) { log.value += 'a' + v }
function onB() { log.value += 'b' }
</script>
<template><main><Child @a="onA" @b="onB" /><span class="log">{{ log }}</span></main></template>`,
    })
    for (const sel of ['.fa', '.fb', '.fc']) app.doc.querySelector(sel)!.click()
    expect(app.doc.querySelector('.log')!.textContent).toBe('a1ba2')
  })
})

describe('undeclared emit events are rejected at compile time (M2)', () => {
  it('reports $emit / emit of events missing from defineEmits', () => {
    expect(codes(`<template><button @click="$emit('a')">x</button></template>`)).toContain(
      'INVALID_DEFINE_EMITS',
    )
    const declared = `<script setup lang="ts">
const emit = defineEmits<{ b: [] }>()
function go() { emit('b') }
</script>
<template><button @click="$emit('b')">x</button><i @click="go">y</i></template>`
    expect(codes(declared)).toEqual([])
    expect(codes(declared.replace(`$emit('b')`, `$emit('a')`))).toEqual(['INVALID_DEFINE_EMITS'])
    expect(codes(declared.replace(`emit('b') }`, `emit('zz') }`))).toEqual(['INVALID_DEFINE_EMITS'])
  })

  it('accepts callback props and skips unresolvable imported emit types', () => {
    expect(
      codes(`<script setup lang="ts">
const { onA } = defineProps<{ onA?: () => void }>()
</script>
<template><button @click="$emit('a')">x</button></template>`),
    ).toEqual([])
    expect(
      codes(`<script setup lang="ts">
import type { Events } from './events'
const emit = defineEmits<Events>()
</script>
<template><button @click="emit('anything')">x</button></template>`),
    ).toEqual([])
  })
})

describe('banned Vue API detection is binding-aware (M3)', () => {
  it('ignores local bindings and prototype keys but flags real Vue APIs', () => {
    expect(
      codes(`<script setup lang="ts">
const h = (x: number) => x * 2
const v = h(2)
function onMounted(cb: () => void) { cb() }
onMounted(() => {})
const s = toString()
</script>
<template><p>{{ v }}{{ s }}</p></template>`),
    ).toEqual([])
    expect(codes(`<script setup lang="ts">\nconst n = h('div')\n</script>`)).toEqual([
      'BANNED_VUE_API',
    ])
    expect(
      codes(`<script setup lang="ts">
import { reactive } from 'vite-plugin-vue-static'
const s = reactive({})
</script>`),
    ).toContain('BANNED_VUE_API')
  })

  it('suggests `import type` for type names imported as values without duplicating the hint', () => {
    const { errors } = checkSfc(`<script setup lang="ts">
import { ref, Ref } from '@vue-static-template/core'
const a: Ref<number> = ref(1)
</script>`)
    const diag = errors.find((d) => d.code === 'UNSUPPORTED_VUE_IMPORT')!
    expect(diag.message).toContain('`Ref`')
    expect(diag.hint).toContain('import type { Ref }')
    expect(diag.message).not.toContain(diag.hint!)
  })
})

describe('trailing semicolons and emit-as-value guards (R1, R2, R3)', () => {
  it('executes native and component @event handlers ending with a trailing semicolon (R1)', async () => {
    const app = await mountCompiledPage({
      '/src/components/Child.vue': `<script setup lang="ts">
const emit = defineEmits<{ close: [n: number] }>()
</script>
<template><button class="child" type="button" @click="emit('close', 3);">x</button></template>`,
      '/src/components/Middle.vue': `<script setup lang="ts">
import Child from './Child.vue'
const emit = defineEmits<{ close: [n: number] }>()
</script>
<template><div class="mid"><Child @close="emit('close', $event);" /></div></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
import Child from '../components/Child.vue'
import Middle from '../components/Middle.vue'
const count = ref(42)
const log = ref('')
function handle(tag: string, v?: number) { log.value += tag + String(v ?? '') + ';' }
function bare(v: number) { log.value += 'b' + v + ';' }
watchEffect(() => {})
</script>
<template>
  <main>
    <Child @close="handle('e', $event);" />
    <Middle @close="handle('c', count);" />
    <Child @close="bare;" />
    <span class="log">{{ log }}</span>
  </main>
</template>`,
    })
    const [c1, c2, c3] = app.doc.querySelectorAll('.child')
    c1!.click()
    c2!.click()
    c3!.click()
    expect(app.doc.querySelector('.log')!.textContent).toBe('e3;c42;b3;')
  })

  it('rejects emit / $emit passed as a value in templates while respecting v-for and #slot shadowing (R2, R3)', () => {
    const withEmit = (tpl: string) =>
      `<script setup lang="ts">\nconst emit = defineEmits<{ close: [] }>()\nfunction wrap(x: unknown) { return x }\n</script>\n<template>${tpl}</template>`

    expect(codes(withEmit(`<Child @close="emit" />`))).toEqual(['INVALID_DEFINE_EMITS'])
    expect(codes(withEmit(`<button @click="$emit">x</button>`))).toEqual(['INVALID_DEFINE_EMITS'])
    expect(codes(withEmit(`<button @click="wrap(emit)">x</button>`))).toEqual([
      'INVALID_DEFINE_EMITS',
    ])
    expect(codes(withEmit(`<Child :fn="emit" />`))).toEqual(['INVALID_DEFINE_EMITS'])
    expect(codes(withEmit(`<Child :emit />`))).toEqual(['INVALID_DEFINE_EMITS'])
    expect(codes(withEmit(`<p>{{ emit }}</p>`))).toEqual(['INVALID_DEFINE_EMITS'])
    expect(codes(withEmit(`<p>{{ $emit }}</p>`))).toEqual(['INVALID_DEFINE_EMITS'])

    // Shadowed by v-for or #slot bindings -> valid
    expect(
      codes(
        `<script setup lang="ts">\nconst emit = defineEmits<{ close: [] }>()\nconst fns = [() => {}]\n</script>\n<template><button v-for="emit in fns" @click="emit">{{ emit.name }}</button></template>`,
      ),
    ).toEqual([])
    expect(
      codes(
        `<script setup lang="ts">\nconst emit = defineEmits<{ close: [] }>()\n</script>\n<template><Comp #default="{ emit }"><button @click="emit">x</button></Comp></template>`,
      ),
    ).toEqual([])

    // R3: renamed destructured callback prop `const { onA: cb } = defineProps<...>()` does not bind `onA`
    expect(
      codes(
        `<script setup lang="ts">\nconst { onA: cb } = defineProps<{ onA?: () => void }>()\nvoid cb\n</script>\n<template><button @click="$emit('a')">x</button></template>`,
      ),
    ).toEqual(['INVALID_DEFINE_EMITS'])
  })
})
