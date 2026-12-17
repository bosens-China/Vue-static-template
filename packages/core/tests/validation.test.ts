import { describe, expect, it } from 'vitest'
import { VueStaticCompileError, compileSfc } from '../src/index.js'

async function expectCompileError(
  source: string,
  expectedCode?: string,
): Promise<VueStaticCompileError> {
  try {
    await compileSfc(source, '/virtual/Test.vue')
    throw new Error('Expected VueStaticCompileError, but compilation succeeded')
  } catch (err) {
    expect(err).toBeInstanceOf(VueStaticCompileError)
    const compileErr = err as VueStaticCompileError
    if (expectedCode) {
      expect(compileErr.diagnostic.code).toBe(expectedCode)
    }
    expect(compileErr.diagnostic.file).toBe('/virtual/Test.vue')
    // Must contain Chinese explanation
    expect(/[\u4e00-\u9fa5]/.test(compileErr.diagnostic.message)).toBe(true)
    return compileErr
  }
}

describe('SFC & syntax validation', () => {
  it('rejects Options API export default with line and column', async () => {
    const err = await expectCompileError(
      `<script>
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
      `<script lang="tsx">const el = <div>hi</div></script>
<template><div>hi</div></template>`,
      'NO_JSX',
    )
    await expectCompileError(
      `<script>const el = <div>hi</div></script>
<template><div>hi</div></template>`,
      'NO_JSX',
    )
  })

  it('rejects redundant directive aliases: v-bind:attr, v-on:event, v-slot:name, v-text', async () => {
    await expectCompileError(
      `<template><a v-bind:href="url">link</a></template>`,
      'NO_V_BIND_ALIAS',
    )
    await expectCompileError(
      `<template><button v-on:click="handleClick">go</button></template>`,
      'NO_V_ON_ALIAS',
    )
    await expectCompileError(
      `<template><Card><template v-slot:header>hi</template></Card></template>`,
      'NO_V_SLOT_ALIAS',
    )
    await expectCompileError(`<template><p v-text="msg"></p></template>`, 'NO_V_TEXT')
  })

  it('rejects withDefaults and runtime defineProps/defineEmits', async () => {
    await expectCompileError(
      `<script>
const props = withDefaults(defineProps<{ title?: string }>(), { title: 'hi' })
</script>
<template><h1>{{ props.title }}</h1></template>`,
      'NO_WITH_DEFAULTS',
    )
    await expectCompileError(
      `<script>
const props = defineProps(['title'])
</script>
<template><h1>{{ props.title }}</h1></template>`,
      'INVALID_DEFINE_PROPS',
    )
    await expectCompileError(
      `<script>
const emit = defineEmits(['change'])
</script>
<template><button>go</button></template>`,
      'INVALID_DEFINE_EMITS',
    )
  })

  it('rejects inline event assignments and anonymous arrow handlers', async () => {
    await expectCompileError(
      `<script>const count = ref(0)</script>
<template><button @click="count++">add</button></template>`,
      'NO_INLINE_EVENT_ASSIGNMENT',
    )
    await expectCompileError(
      `<script>const count = ref(0)</script>
<template><button @click="() => count++">add</button></template>`,
      'NO_ANONYMOUS_EVENT_HANDLER',
    )
  })

  it('rejects reactive, watch, watchEffect, lifecycles, provide/inject', async () => {
    await expectCompileError(
      `<script>const state = reactive({ a: 1 })</script>
<template><div>hi</div></template>`,
      'BANNED_VUE_API',
    )
    await expectCompileError(
      `<script>
const count = ref(0)
watch(count, () => {})
</script>
<template><div>{{ count }}</div></template>`,
      'BANNED_VUE_API',
    )
    await expectCompileError(
      `<script>watchEffect(() => {})</script>
<template><div>hi</div></template>`,
      'BANNED_VUE_API',
    )
    await expectCompileError(
      `<script>onMounted(() => {})</script>
<template><div>hi</div></template>`,
      'NO_LIFECYCLE_HOOK',
    )
    await expectCompileError(
      `<script>provide('k', 1)</script>
<template><div>hi</div></template>`,
      'BANNED_VUE_API',
    )
    await expectCompileError(
      `<script>const v = inject('k')</script>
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
