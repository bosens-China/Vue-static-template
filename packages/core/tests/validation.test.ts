import { describe, expect, it } from 'vitest'
import { compileSfcBrowser } from '../src/browser.js'
import { VueStaticCompileError, compileSfc } from '../src/index.js'

async function expectCompileError(
  source: string,
  expectedCode?: string,
  runtime: 'node' | 'browser' = 'node',
): Promise<VueStaticCompileError> {
  try {
    if (runtime === 'browser') {
      await compileSfcBrowser(source, '/virtual/Test.vue')
    } else {
      await compileSfc(source, '/virtual/Test.vue')
    }
    throw new Error('Expected VueStaticCompileError, but compilation succeeded')
  } catch (err) {
    expect(err).toBeInstanceOf(VueStaticCompileError)
    const compileErr = err as VueStaticCompileError
    if (expectedCode) {
      expect(compileErr.diagnostic.code).toBe(expectedCode)
    }
    expect(compileErr.diagnostic.file).toBe('/virtual/Test.vue')
    // Must contain clear English explanation (no Chinese characters)
    expect(/[A-Za-z]/.test(compileErr.diagnostic.message)).toBe(true)
    expect(/[\u4e00-\u9fa5]/.test(compileErr.diagnostic.message)).toBe(false)
    return compileErr
  }
}

describe('SFC & syntax validation', () => {
  it('enforces <script setup lang="ts"> as the only script syntax (Node and Browser)', async () => {
    const invalidCases: Array<[string, string]> = [
      [
        `<script>\nconst count = 1\n</script>\n<template><div>{{ count }}</div></template>`,
        'REQUIRE_SCRIPT_SETUP_TS',
      ],
      [
        `<script setup>\nconst count = 1\n</script>\n<template><div>{{ count }}</div></template>`,
        'REQUIRE_SCRIPT_SETUP_TS',
      ],
      [
        `<script lang="ts">\nconst count = 1\n</script>\n<template><div>{{ count }}</div></template>`,
        'REQUIRE_SCRIPT_SETUP_TS',
      ],
      [
        `<script setup lang="js">\nconst count = 1\n</script>\n<template><div>{{ count }}</div></template>`,
        'REQUIRE_SCRIPT_SETUP_TS',
      ],
      [
        `<script>\nconst a = 1\n</script>\n<script setup lang="ts">\nconst b = 2\n</script>\n<template><div>{{ b }}</div></template>`,
        'DUPLICATE_SCRIPT_BLOCK',
      ],
    ]

    for (const runtime of ['node', 'browser'] as const) {
      for (const [source, expectedCode] of invalidCases) {
        const err = await expectCompileError(source, expectedCode, runtime)
        expect(err.diagnostic.message).toContain('<script setup lang="ts">')
      }
      // Components without any <script> block remain valid
      const res =
        runtime === 'browser'
          ? await compileSfcBrowser(`<template><p>Static only</p></template>`, '/virtual/Pure.vue')
          : await compileSfc(`<template><p>Static only</p></template>`, '/virtual/Pure.vue')
      expect(res.hasInteraction).toBe(false)
      expect(res.html).toContain('Static only')
    }
  })

  it('rejects Options API export default with line and column', async () => {
    const err = await expectCompileError(
      `<script setup lang="ts">
export default {
  data() {
    return { count: 0 }
  },
}
</script>
<template><div>hi</div></template>`,
      'NO_OPTIONS_API',
    )
    expect(err.diagnostic.line).toBeGreaterThanOrEqual(2)
  })

  it('rejects <style lang="scss"> and <style lang="less">', async () => {
    await expectCompileError(
      `<template><div class="a">hi</div></template>
<style lang="scss">.a { color: red; }</style>`,
      'NO_STYLE_PREPROCESSOR',
    )
    await expectCompileError(
      `<template><div class="a">hi</div></template>
<style lang="less">.a { color: red; }</style>`,
      'NO_STYLE_PREPROCESSOR',
    )
  })

  it('rejects JSX / TSX in script block', async () => {
    await expectCompileError(
      `<script setup lang="tsx">const el = <div>hi</div></script>
<template><div>hi</div></template>`,
      'NO_JSX',
    )
    await expectCompileError(
      `<script setup lang="ts">const el = <div>hi</div></script>
<template><div>hi</div></template>`,
      'NO_JSX',
    )
  })

  it('allows compiling redundant directive aliases (v-bind:, v-on:, v-slot:) while still rejecting uncompilable v-on="obj", slot="...", and v-text', async () => {
    const bindRes = await compileSfc(
      `<script setup lang="ts">\nconst url = '/home'\n</script>\n<template><a v-bind:href="url">link</a></template>`,
      '/virtual/BindAlias.vue',
    )
    expect(bindRes.html).toContain('href="/home"')

    const onRes = await compileSfc(
      `<script setup lang="ts">\nfunction handleClick() {}\n</script>\n<template><button v-on:click="handleClick">go</button></template>`,
      '/virtual/OnAlias.vue',
    )
    expect(onRes.hasInteraction).toBe(true)

    await expectCompileError(
      `<template><button v-on="handlers">go</button></template>`,
      'NO_V_ON_ALIAS',
    )
    await expectCompileError(
      `<template><Card><div slot="header">hi</div></Card></template>`,
      'NO_V_SLOT_ALIAS',
    )
    await expectCompileError(`<template><p v-text="msg"></p></template>`, 'NO_V_TEXT')
  })

  it('rejects withDefaults and runtime defineProps/defineEmits', async () => {
    await expectCompileError(
      `<script setup lang="ts">
const props = withDefaults(defineProps<{ title?: string }>(), { title: 'hi' })
</script>
<template><h1>{{ props.title }}</h1></template>`,
      'NO_WITH_DEFAULTS',
    )
    await expectCompileError(
      `<script setup lang="ts">
const props = defineProps(['title'])
</script>
<template><h1>{{ props.title }}</h1></template>`,
      'INVALID_DEFINE_PROPS',
    )
    await expectCompileError(
      `<script setup lang="ts">
const emit = defineEmits(['change'])
</script>
<template><button>go</button></template>`,
      'INVALID_DEFINE_EMITS',
    )
  })

  it('rejects inline event assignments and anonymous arrow handlers', async () => {
    await expectCompileError(
      `<script setup lang="ts">const count = ref(0)</script>
<template><button @click="count++">add</button></template>`,
      'NO_INLINE_EVENT_ASSIGNMENT',
    )
    await expectCompileError(
      `<script setup lang="ts">const count = ref(0)</script>
<template><button @click="() => count++">add</button></template>`,
      'NO_ANONYMOUS_EVENT_HANDLER',
    )
  })

  it('rejects reactive, watchPostEffect, watchSyncEffect, lifecycles, provide/inject', async () => {
    await expectCompileError(
      `<script setup lang="ts">const state = reactive({ a: 1 })</script>
<template><div>hi</div></template>`,
      'BANNED_VUE_API',
    )
    await expectCompileError(
      `<script setup lang="ts">
const count = ref(0)
watchPostEffect(() => { console.log(count.value) })
</script>
<template><div>{{ count }}</div></template>`,
      'BANNED_VUE_API',
    )
    await expectCompileError(
      `<script setup lang="ts">watchSyncEffect(() => {})</script>
<template><div>hi</div></template>`,
      'BANNED_VUE_API',
    )
    await expectCompileError(
      `<script setup lang="ts">onMounted(() => {})</script>
<template><div>hi</div></template>`,
      'NO_LIFECYCLE_HOOK',
    )
    await expectCompileError(
      `<script setup lang="ts">provide('k', 1)</script>
<template><div>hi</div></template>`,
      'BANNED_VUE_API',
    )
    await expectCompileError(
      `<script setup lang="ts">const v = inject('k')</script>
<template><div>hi</div></template>`,
      'BANNED_VUE_API',
    )
  })

  it('rejects built-in runtime components and unsupported directives', async () => {
    for (const tag of ['KeepAlive', 'Transition', 'TransitionGroup', 'Teleport', 'Suspense']) {
      await expectCompileError(
        `<template><${tag}><div>hi</div></${tag}></template>`,
        'NO_BUILTIN_COMPONENT',
      )
    }

    await expectCompileError(
      `<template><component :is="curr" /></template>`,
      'NO_DYNAMIC_COMPONENT',
    )
    await expectCompileError(
      `<template><div v-custom="1">hi</div></template>`,
      'NO_CUSTOM_DIRECTIVE',
    )
    await expectCompileError(`<template><div v-memo="[a]">hi</div></template>`, 'NO_V_MEMO')
    await expectCompileError(`<template><div v-once>hi</div></template>`, 'NO_V_ONCE')
    await expectCompileError(
      `<template><button @[evt]="handleClick">hi</button></template>`,
      'NO_DYNAMIC_DIRECTIVE_ARG',
    )
  })
})
