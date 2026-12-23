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
      `<script setup lang="ts">\nimport Child from './Child.vue'\nconst emit = defineEmits<{ close: [] }>()\nfunction wrap(x: unknown) { return x }\n</script>\n<template>${tpl}</template>`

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
        `<script setup lang="ts">\nimport Comp from './Comp.vue'\nconst emit = defineEmits<{ close: [] }>()\n</script>\n<template><Comp #default="{ emit }"><button @click="emit">x</button></Comp></template>`,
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

describe('emit callback parameter shadowing disambiguation (BUG #1)', () => {
  it('aliases colliding emit callback params in erased & reactive modes and executes without recursion', async () => {
    const erasedChild = `<script setup lang="ts">
const { value = 0 } = defineProps<{ value?: number }>()
const emit = defineEmits<{ inc: [step: number]; reset: [] }>()
function onInc() { emit('inc', 2) }
const onReset = () => { emit('reset') }
</script>
<template>
  <div>
    <button class="e-inc" type="button" @click="onInc">{{ value }}</button>
    <button class="e-tpl" type="button" @click="$emit('inc', 3)">+3</button>
    <button class="e-rst" type="button" @click="onReset">r</button>
  </div>
</template>`
    const reactiveChild = `<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
const { value = 0 } = defineProps<{ value?: number }>()
const emit = defineEmits<{ (e: 'inc', step: number): void }>()
const extra = ref(0)
watchEffect(() => {})
function onInc() {
  extra.value += 1
  emit('inc', extra.value)
}
</script>
<template>
  <div>
    <button class="r-inc" type="button" @click="onInc">{{ value }}:{{ extra }}</button>
    <button class="r-tpl" type="button" @click="$emit('inc', 5)">+5</button>
  </div>
</template>`
    const cleanChild = `<script setup lang="ts">
const emit = defineEmits<{ inc: [step: number] }>()
function handle() { emit('inc', 1) }
</script>
<template><button class="c-inc" type="button" @click="handle">c</button></template>`
    const collideAliasChild = `<script setup lang="ts">
const emit = defineEmits<{ inc: [step: number] }>()
const __emit_onInc = 1
function onInc() { emit('inc', __emit_onInc) }
</script>
<template><button class="a-inc" type="button" @click="onInc">a</button></template>`

    const app = await mountCompiledPage({
      '/src/components/ErasedChild.vue': erasedChild,
      '/src/components/ReactiveChild.vue': reactiveChild,
      '/src/components/CleanChild.vue': cleanChild,
      '/src/components/CollideAliasChild.vue': collideAliasChild,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import ErasedChild from '../components/ErasedChild.vue'
import ReactiveChild from '../components/ReactiveChild.vue'
import CleanChild from '../components/CleanChild.vue'
import CollideAliasChild from '../components/CollideAliasChild.vue'
const count = ref(1)
function handleInc(step: number) { count.value += step }
function handleReset() { count.value = 0 }
</script>
<template>
  <main>
    <ErasedChild :value="count" @inc="handleInc" @reset="handleReset" />
    <ReactiveChild :value="count" @inc="handleInc" />
    <CleanChild @inc="handleInc" />
    <CollideAliasChild @inc="handleInc" />
    <span class="total">{{ count }}</span>
  </main>
</template>`,
    })

    const erasedJs =
      app.pageResult.scripts.find((s) => s.fileName.includes('erased-child'))?.code ?? ''
    const reactiveJs =
      app.pageResult.scripts.find((s) => s.fileName.includes('reactive-child'))?.code ?? ''
    const cleanJs =
      app.pageResult.scripts.find((s) => s.fileName.includes('clean-child'))?.code ?? ''
    const aliasJs =
      app.pageResult.scripts.find((s) => s.fileName.includes('collide-alias-child'))?.code ?? ''

    expect(erasedJs).toContain('onInc: __emit_onInc')
    expect(erasedJs).toContain('onReset: __emit_onReset')
    expect(erasedJs).toContain('__emit_onInc?.(2)')
    expect(erasedJs).toContain('__emit_onInc?.(3)')
    expect(erasedJs).toContain('__emit_onReset?.()')

    expect(reactiveJs).toContain('onInc: __emit_onInc')
    expect(reactiveJs).toContain('__emit_onInc?.(extra.value)')
    expect(reactiveJs).toContain('__emit_onInc?.(5)')

    // No collision -> keep clean unaliased destructuring
    expect(cleanJs).toContain('{ onInc }')
    expect(cleanJs).not.toContain('__emit_onInc')

    // User already defines `__emit_onInc` -> allocates next suffix
    expect(aliasJs).toContain('onInc: __emit_onInc2')
    expect(aliasJs).toContain('__emit_onInc2?.(__emit_onInc)')

    const total = () => app.doc.querySelector('.total')!.textContent
    expect(total()).toBe('1')
    app.doc.querySelector('.e-inc')!.click()
    expect(total()).toBe('3')
    app.doc.querySelector('.e-tpl')!.click()
    expect(total()).toBe('6')
    app.doc.querySelector('.e-rst')!.click()
    expect(total()).toBe('0')
    app.doc.querySelector('.r-inc')!.click()
    expect(total()).toBe('1')
    app.doc.querySelector('.r-tpl')!.click()
    expect(total()).toBe('6')
    app.doc.querySelector('.c-inc')!.click()
    expect(total()).toBe('7')
    app.doc.querySelector('.a-inc')!.click()
    expect(total()).toBe('8')
  })

  it('disambiguates emit callback when shadowed by a template v-for variable', async () => {
    const pickList = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const emit = defineEmits<{ pick: [value: string] }>()
const items = ref(['alpha', 'beta'])
</script>
<template>
  <div>
    <button v-for="onPick in items" :key="onPick" class="pick-btn" @click="emit('pick', onPick)">
      {{ onPick }}
    </button>
  </div>
</template>
`
    const app = await mountCompiledPage({
      '/src/components/PickList.vue': pickList,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import PickList from '../components/PickList.vue'
const picked = ref('none')
function onSelect(val: string) { picked.value = val }
</script>
<template>
  <main>
    <PickList @pick="onSelect" />
    <span class="picked">{{ picked }}</span>
  </main>
</template>`,
    })
    const js = app.pageResult.scripts.find((s) => s.fileName.includes('pick-list'))?.code ?? ''
    expect(js).toContain('onPick: __emit_onPick')
    expect(js).toContain('__emit_onPick?.(onPick)')
    app.doc.querySelector('.pick-btn')!.click()
    expect(app.doc.querySelector('.picked')!.textContent).toBe('alpha')
  })
})
