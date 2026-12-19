import { describe, expect, it } from 'vitest'
import { VueStaticCompileError, compilePage, compileSfc } from '../../src/index.js'
import { compilePageBrowser, compileSfcBrowser } from '../../src/browser.js'
import { createMemoryResolver } from '../helpers.js'

const PAGE_COMPILERS = [
  ['node', compilePage],
  ['browser', compilePageBrowser],
] as const

const SFC_COMPILERS = [
  ['node', compileSfc],
  ['browser', compileSfcBrowser],
] as const

async function expectCompileError(fn: () => Promise<unknown>, expectedCode: string) {
  let caught: unknown
  try {
    await fn()
  } catch (err) {
    caught = err
  }
  expect(caught).toBeInstanceOf(VueStaticCompileError)
  const err = caught as VueStaticCompileError
  expect(err.diagnostic.code).toBe(expectedCode)
  return err
}

describe('defineProps<T>() and defineEmits<T>() type resolution', () => {
  it('resolves same-file interface, extends, intersection, utility types, and call-signature emits in Node and Browser', async () => {
    const resolver = createMemoryResolver({
      '/project/src/components/RichField.vue': `
<script setup lang="ts">
interface BaseProps {
  id: string
  internal?: boolean
}
interface FieldProps extends BaseProps {
  label?: string
  placeholder?: string
  hint?: string
}
type EffectiveProps = Partial<Omit<FieldProps, 'internal'>> & {
  size?: 'sm' | 'md'
}
interface BaseEmits {
  (e: 'focus' | 'blur'): void
}
interface FieldEmits extends BaseEmits {
  (e: 'change', value: string): void
}

const { id = 'f1', label = '' } = defineProps<EffectiveProps>()
const emit = defineEmits<FieldEmits>()

function handleChange(ev: Event) {
  emit('change', (ev.target as HTMLInputElement).value)
}
function handleFocus() {
  emit('focus')
}
</script>
<template>
  <label :for="id" :data-size="size">
    <span>{{ label }}</span>
    <input :id="id" :placeholder="placeholder" @change="handleChange" @focus="handleFocus" />
  </label>
</template>
`,
      '/project/src/pages/index.vue': `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import RichField from '../components/RichField.vue'

const latest = ref('')
const focused = ref(false)
function onFieldChange(val: string) {
  latest.value = val
}
function onFieldFocus() {
  focused.value = true
}
</script>
<template>
  <main>
    <RichField
      id="email"
      label="Email"
      placeholder="a@b.com"
      size="md"
      class="extra-field"
      @change="onFieldChange"
      @focus="onFieldFocus"
    />
    <p>{{ latest }} {{ focused }}</p>
  </main>
</template>
`,
    })

    for (const [, runCompile] of PAGE_COMPILERS) {
      const res = await runCompile({
        entryFile: '/project/src/pages/index.vue',
        resolver,
      })

      expect(res.html).toContain('for="email"')
      expect(res.html).toContain('placeholder="a@b.com"')
      expect(res.html).toContain('data-size="md"')
      expect(res.html).toContain('class="extra-field"')
      // Inherited/utility props must not fall through as raw attributes onto <label>
      expect(res.html).not.toMatch(/<label[^>]*\splaceholder=/)
      expect(res.html).not.toMatch(/<label[^>]*\ssize=/)

      const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
      expect(pageJs).toContain('onChange: onFieldChange')
      expect(pageJs).toContain('onFocus: onFieldFocus')
      expect(pageJs).not.toContain("addEventListener('change'")
      expect(pageJs).not.toContain("addEventListener('focus'")

      const compJs =
        res.scripts.find((s) => s.fileName === 'assets/js/components/rich-field.js')?.code ?? ''
      expect(compJs).toContain('onChange')
      expect(compJs).toContain('onFocus')
      expect(compJs).toContain('onBlur')
    }
  })

  it('supports Pick<T, K>, intersection emits, and TSFunctionType defineEmits in standalone SFC compilation', async () => {
    const sfc = `
<script setup lang="ts">
interface Full {
  title: string
  subtitle?: string
  ignored?: number
}
type HeaderProps = Pick<Full, 'title' | 'subtitle'>
type ClickEmit = (e: 'select', id: string) => void

defineProps<HeaderProps>()
const emit = defineEmits<ClickEmit>()

function trigger() {
  emit('select', 'ok')
}
</script>
<template>
  <button type="button" @click="trigger">{{ title }} - {{ subtitle }}</button>
</template>
`

    for (const [, runSfc] of SFC_COMPILERS) {
      const res = await runSfc(sfc, 'Header.vue', {
        props: { title: 'Docs', subtitle: 'API' },
      })
      expect(res.html).toContain('Docs - API')
      expect(res.hasInteraction).toBe(true)
      expect(res.js).toContain('onSelect?.')
    }
  })

  it('resolves cross-file import type, re-exports, @/ aliases, .d.ts, and v-model + @change in Node and Browser', async () => {
    const resolver = createMemoryResolver({
      '/src/shared/base.d.ts': `
export interface BaseControlProps {
  disabled?: boolean
}
`,
      '/src/shared/reexport.ts': `
export type { BaseControlProps } from './base'
export interface BaseControlEmits {
  change: [value: string]
}
`,
      '/project/src/components/types.ts': `
import type { BaseControlEmits, BaseControlProps } from '@/shared/reexport'

export interface LuInputProps extends BaseControlProps {
  modelValue?: string
  placeholder?: string
}

export interface LuInputEmits extends BaseControlEmits {
  'update:modelValue': [value: string]
}
`,
      '/project/src/components/LuInput.vue': `
<script setup lang="ts">
import type { LuInputProps, LuInputEmits } from './types'

const { modelValue = '', placeholder = '' } = defineProps<LuInputProps>()
const emit = defineEmits<LuInputEmits>()

function onInput(ev: Event) {
  const val = (ev.target as HTMLInputElement).value
  emit('update:modelValue', val)
  emit('change', val)
}
</script>
<template>
  <div class="lu-input">
    <input :value="modelValue" :placeholder="placeholder" :disabled="disabled" @input="onInput" />
  </div>
</template>
`,
      '/project/src/pages/index.vue': `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuInput from '../components/LuInput.vue'

const keyword = ref('init')
const committed = ref('')
function handleChange(val: string) {
  committed.value = val
}
</script>
<template>
  <main>
    <LuInput v-model="keyword" placeholder="Search" disabled class="wide" @change="handleChange" />
    <p>{{ keyword }} | {{ committed }}</p>
  </main>
</template>
`,
    })

    for (const [, runCompile] of PAGE_COMPILERS) {
      const res = await runCompile({
        entryFile: '/project/src/pages/index.vue',
        resolver,
      })

      expect(res.html).toContain('class="lu-input wide"')
      expect(res.html).toContain('value="init"')
      expect(res.html).toContain('placeholder="Search"')
      expect(res.html).toMatch(/<input[^>]*\bdisabled\b/)
      expect(res.html).not.toMatch(/<div[^>]*\bdisabled\b/)

      const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
      expect(pageJs).toContain('onUpdateModelValue:')
      expect(pageJs).toContain('onChange: handleChange')
      expect(pageJs).not.toContain("addEventListener('change'")

      const compJs =
        res.scripts.find((s) => s.fileName === 'assets/js/components/lu-input.js')?.code ?? ''
      expect(compJs).toContain('onUpdateModelValue')
      expect(compJs).toContain('onChange')

      expect(res.usedFiles).toContain('/project/src/components/types.ts')
      expect(res.usedFiles).toContain('/src/shared/reexport.ts')
      expect(res.usedFiles).toContain('/src/shared/base.d.ts')
    }
  })

  it('invalidates cached external type files across compilations so updated types take effect immediately', async () => {
    const compSource = `
<script setup lang="ts">
import { type PanelEmits } from './types'
const emit = defineEmits<PanelEmits>()
function ping() {
  emit('open')
}
</script>
<template><button type="button" @click="ping">Go</button></template>
`
    const pageSource = `
<script setup lang="ts">
import Panel from '../components/Panel.vue'
function onEvent() {}
</script>
<template><Panel @open="onEvent" @close="onEvent" /></template>
`

    const first = await compilePage({
      entryFile: '/project/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/project/src/components/types.ts': `export interface PanelEmits { open: [] }`,
        '/project/src/components/Panel.vue': compSource,
        '/project/src/pages/index.vue': pageSource,
      }),
    })
    const firstCompJs =
      first.scripts.find((s) => s.fileName === 'assets/js/components/panel.js')?.code ?? ''
    expect(firstCompJs).toContain('onOpen')
    expect(firstCompJs).not.toContain('onClose')

    const second = await compilePage({
      entryFile: '/project/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/project/src/components/types.ts': `export interface PanelEmits { open: []; close: [] }`,
        '/project/src/components/Panel.vue': compSource,
        '/project/src/pages/index.vue': pageSource,
      }),
    })
    const secondCompJs =
      second.scripts.find((s) => s.fileName === 'assets/js/components/panel.js')?.code ?? ''
    expect(secondCompJs).toContain('onOpen')
    expect(secondCompJs).toContain('onClose')
  })

  it('throws clear VueStaticCompileError on unresolvable, missing, external, or invalid macro types', async () => {
    for (const [, runSfc] of SFC_COMPILERS) {
      const unknownProp = await expectCompileError(
        () =>
          runSfc(
            `<script setup lang="ts">defineProps<MissingLocalProps>()</script><template><div /></template>`,
            'Bad.vue',
          ),
        'INVALID_DEFINE_PROPS',
      )
      expect(unknownProp.message).toContain('defineProps')

      const unknownEmit = await expectCompileError(
        () =>
          runSfc(
            `<script setup lang="ts">const emit = defineEmits<MissingLocalEmits>()</script><template><div /></template>`,
            'Bad.vue',
          ),
        'INVALID_DEFINE_EMITS',
      )
      expect(unknownEmit.message).toContain('defineEmits')

      const noResolver = await expectCompileError(
        () =>
          runSfc(
            `<script setup lang="ts">
import type { LuInputEmits } from './types'
const emit = defineEmits<LuInputEmits>()
</script>
<template><div /></template>`,
            'NoResolver.vue',
          ),
        'INVALID_DEFINE_EMITS',
      )
      expect(noResolver.message).toContain('StaticDataResolver')

      await expectCompileError(
        () =>
          runSfc(
            `<script setup lang="ts">defineProps<string>()</script><template><div /></template>`,
            'Primitive.vue',
          ),
        'INVALID_DEFINE_PROPS',
      )

      await expectCompileError(
        () =>
          runSfc(
            `<script setup lang="ts">defineEmits<{ (e: 'change'): void; submit: [] }>()</script><template><div /></template>`,
            'Mixed.vue',
          ),
        'INVALID_DEFINE_EMITS',
      )
    }

    for (const [, runCompile] of PAGE_COMPILERS) {
      await expectCompileError(
        () =>
          runCompile({
            entryFile: '/project/src/pages/index.vue',
            resolver: createMemoryResolver({
              '/project/src/pages/index.vue': `
<script setup lang="ts">
import type { ExternalEmits } from 'non-existent-ui-pkg'
const emit = defineEmits<ExternalEmits>()
</script>
<template><div /></template>
`,
            }),
          }),
        'INVALID_DEFINE_EMITS',
      )

      await expectCompileError(
        () =>
          runCompile({
            entryFile: '/project/src/pages/index.vue',
            resolver: createMemoryResolver({
              '/project/src/pages/types.ts': `export interface OtherProps { a: string }`,
              '/project/src/pages/index.vue': `
<script setup lang="ts">
import type { MissingSymbol } from './types'
const { a } = defineProps<MissingSymbol>()
</script>
<template><div>{{ a }}</div></template>
`,
            }),
          }),
        'INVALID_DEFINE_PROPS',
      )
    }
  })
})
