import { RuleTester } from 'eslint'
import { describe, it } from 'vitest'
import { noExternalCompileMacroRule, validSfcRule, vueParser } from '../src/index.js'

const sfcRuleTester = new RuleTester({
  languageOptions: { parser: vueParser },
})

const scriptRuleTester = new RuleTester()

describe('valid-sfc RuleTester suggestions', () => {
  it('offers suggestions for flush: pre, lang="js", v-once, and v-memo', () => {
    sfcRuleTester.run('valid-sfc', validSfcRule, {
      valid: [],
      invalid: [
        {
          filename: 'src/JsLang.vue',
          code: `<script setup lang="js">
const msg = 'hi'
</script>
<template><p>{{ msg }}</p></template>
`,
          output: null,
          errors: [
            {
              messageId: 'diagnostic',
              line: 1,
              column: 15,
              endLine: 1,
              endColumn: 24,
              suggestions: [
                {
                  messageId: 'suggestion',
                  data: { desc: 'Change script language from `lang="js"` to `lang="ts"`.' },
                  output: `<script setup lang="ts">
const msg = 'hi'
</script>
<template><p>{{ msg }}</p></template>
`,
                },
              ],
            },
          ],
        },
        {
          filename: 'src/WatchFlushOnly.vue',
          code: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const count = ref(0)
watch(count, () => {}, { flush: 'pre' })
</script>
<template><p>{{ count }}</p></template>
`,
          output: null,
          errors: [
            {
              messageId: 'diagnostic',
              line: 4,
              column: 26,
              endLine: 4,
              endColumn: 38,
              suggestions: [
                {
                  messageId: 'suggestion',
                  data: {
                    desc: "Remove `flush: 'pre'` to use default `'post'` microtask batching.",
                  },
                  output: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const count = ref(0)
watch(count, () => {})
</script>
<template><p>{{ count }}</p></template>
`,
                },
                {
                  messageId: 'suggestion',
                  data: { desc: "Switch to `flush: 'sync'` for synchronous updates." },
                  output: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const count = ref(0)
watch(count, () => {}, { flush: 'sync' })
</script>
<template><p>{{ count }}</p></template>
`,
                },
              ],
            },
          ],
        },
        {
          filename: 'src/WatchFlushMulti.vue',
          code: `<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
const count = ref(0)
watchEffect(() => {
  void count.value
}, {
  flush: 'pre',
  deep: true,
})
</script>
<template><p>{{ count }}</p></template>
`,
          output: null,
          errors: [
            {
              messageId: 'diagnostic',
              line: 7,
              column: 3,
              endLine: 7,
              endColumn: 15,
              suggestions: [
                {
                  messageId: 'suggestion',
                  data: {
                    desc: "Remove `flush: 'pre'` to use default `'post'` microtask batching.",
                  },
                  output: `<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
const count = ref(0)
watchEffect(() => {
  void count.value
}, {
  deep: true,
})
</script>
<template><p>{{ count }}</p></template>
`,
                },
                {
                  messageId: 'suggestion',
                  data: { desc: "Switch to `flush: 'sync'` for synchronous updates." },
                  output: `<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
const count = ref(0)
watchEffect(() => {
  void count.value
}, {
  flush: 'sync',
  deep: true,
})
</script>
<template><p>{{ count }}</p></template>
`,
                },
              ],
            },
          ],
        },
        {
          filename: 'src/VOnce.vue',
          code: `<template><p v-once>hi</p></template>\n`,
          output: null,
          errors: [
            {
              messageId: 'diagnostic',
              line: 1,
              column: 14,
              endLine: 1,
              endColumn: 20,
              suggestions: [
                {
                  messageId: 'suggestion',
                  data: { desc: 'Remove redundant `v-once` directive.' },
                  output: `<template><p>hi</p></template>\n`,
                },
              ],
            },
          ],
        },
        {
          filename: 'src/VMemo.vue',
          code: `<template><p v-memo="[a]">hi</p></template>\n`,
          output: null,
          errors: [
            {
              messageId: 'diagnostic',
              line: 1,
              column: 14,
              endLine: 1,
              endColumn: 26,
              suggestions: [
                {
                  messageId: 'suggestion',
                  data: { desc: 'Remove redundant `v-memo` directive.' },
                  output: `<template><p>hi</p></template>\n`,
                },
              ],
            },
          ],
        },
      ],
    })
  })
})

describe('no-external-compile-macro RuleTester suggestions', () => {
  it('offers safe removal suggestions with accurate specifier ranges', () => {
    scriptRuleTester.run('no-external-compile-macro', noExternalCompileMacroRule, {
      valid: [
        {
          filename: 'src/composables/useCounter.ts',
          code: `import { ref } from '@vue-static-template/core/reactivity'\nexport function useCounter() { return ref(0) }\n`,
        },
      ],
      invalid: [
        {
          filename: 'src/utils/onlyMacro.js',
          code: `import { usePage } from 'vite-plugin-vue-static'\nexport const x = 1\n`,
          errors: [
            {
              messageId: 'diagnostic',
              line: 1,
              column: 10,
              endLine: 1,
              endColumn: 17,
              suggestions: [
                {
                  messageId: 'removeImport',
                  data: { symbol: 'usePage' },
                  output: `export const x = 1\n`,
                },
              ],
            },
          ],
        },
        {
          filename: 'src/utils/mixedMacro.js',
          code: `import { ref, useTemplateRef as tplRef } from '@vue-static-template/core'\nexport const x = ref(0)\n`,
          errors: [
            {
              messageId: 'diagnostic',
              line: 1,
              column: 15,
              endLine: 1,
              endColumn: 39,
              suggestions: [
                {
                  messageId: 'removeImport',
                  data: { symbol: 'useTemplateRef' },
                  output: `import { ref } from '@vue-static-template/core'\nexport const x = ref(0)\n`,
                },
              ],
            },
          ],
        },
      ],
    })
  })
})
