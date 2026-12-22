import { Linter } from 'eslint'
import { describe, expect, it } from 'vitest'
import { version as pkgVersion } from '../package.json'
import vueStaticEslint, {
  configs,
  noExternalCompileMacroRule,
  rules,
  validSfcRule,
  vueParser,
} from '../src/index.js'

const linter = new Linter()

describe('@vue-static-template/eslint-plugin', () => {
  it('exports default and named plugin APIs with recommended flat configs', () => {
    expect(vueStaticEslint.rules).toBe(rules)
    expect(vueStaticEslint.vueParser).toBe(vueParser)
    expect(vueStaticEslint.configs).toBe(configs)
    expect(vueStaticEslint.rules['valid-sfc']).toBe(validSfcRule)
    expect(vueStaticEslint.rules['no-external-compile-macro']).toBe(noExternalCompileMacroRule)
    expect(configs.recommended.length).toBe(2)
    expect(vueStaticEslint.meta.version).toBe(pkgVersion)
    expect(vueParser.meta.version).toBe(pkgVersion)
  })

  it('passes valid zero-VDOM .vue SFCs with zero errors', () => {
    const code = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const count = ref(0)

function increment() {
  count.value++
}
</script>

<template>
  <button type="button" @click="increment">Count: {{ count }}</button>
</template>

<style scoped>
button {
  padding: 0.5rem 1rem;
}
</style>
`
    const messages = linter.verify(code, configs.recommended, {
      filename: 'src/components/Counter.vue',
    })
    expect(messages).toEqual([])
  })

  it('reports UNSUPPORTED_VUE_IMPORT when importing runtime symbols from vue', () => {
    const code = `<script setup lang="ts">
import { ref } from 'vue'
const count = ref(0)
</script>
<template>
  <p>{{ count }}</p>
</template>
`
    const messages = linter.verify(code, configs.recommended, {
      filename: 'src/components/BadImport.vue',
    })
    expect(messages.length).toBeGreaterThan(0)
    expect(messages.some((m) => m.message.includes('[UNSUPPORTED_VUE_IMPORT]'))).toBe(true)
    expect(messages.some((m) => m.message.includes('Hint:'))).toBe(true)
    const diag = messages.find((m) => m.message.includes('[UNSUPPORTED_VUE_IMPORT]'))
    expect(diag?.line).toBe(2)
    expect(diag?.ruleId).toBe('vue-static/valid-sfc')
  })

  it('reports NO_LIFECYCLE_HOOK for onMounted usage with full call span', () => {
    const code = `<script setup lang="ts">
import { onMounted } from 'vite-plugin-vue-static'
onMounted(() => {})
</script>
<template>
  <div>Hello</div>
</template>
`
    const messages = linter.verify(code, configs.recommended, {
      filename: 'src/components/Lifecycle.vue',
    })
    const diag = messages.find((m) => m.message.includes('[NO_LIFECYCLE_HOOK]'))
    expect(diag).toBeDefined()
    expect(diag?.line).toBe(3)
    expect(diag?.column).toBe(1)
    expect(diag?.endLine).toBe(3)
    expect(diag?.endColumn).toBe(20)
  })

  it('reports NO_CSS_V_BIND with full v-bind(...) span', () => {
    const code = `<script setup lang="ts">
const color = 'red'
</script>
<template>
  <div class="box">{{ color }}</div>
</template>
<style scoped>
.box {
  color: v-bind(color);
}
</style>
`
    const messages = linter.verify(code, configs.recommended, {
      filename: 'src/components/CssVBind.vue',
    })
    const diag = messages.find((m) => m.message.includes('[NO_CSS_V_BIND]'))
    expect(diag).toBeDefined()
    expect(diag?.line).toBe(9)
    expect(diag?.column).toBe(10)
    expect(diag?.endLine).toBe(9)
    expect(diag?.endColumn).toBe(23)
  })

  it('deduplicates NO_MULTI_DECLARATOR_MACRO per statement even when unfixable', () => {
    const fixable = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const a = ref(0), b = ref(1)
</script>
<template><p>{{ a }}{{ b }}</p></template>
`
    const fixableMsgs = linter.verify(fixable, configs.recommended, {
      filename: 'src/components/MultiDecl.vue',
    })
    const multiFixable = fixableMsgs.filter((m) =>
      m.message.includes('[NO_MULTI_DECLARATOR_MACRO]'),
    )
    expect(multiFixable).toHaveLength(1)
    expect(multiFixable[0]?.fix).toBeDefined()

    const unfixable = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const a = ref(0), /* keep */ b = ref(1)
</script>
<template><p>{{ a }}{{ b }}</p></template>
`
    const unfixableMsgs = linter.verify(unfixable, configs.recommended, {
      filename: 'src/components/MultiDeclComment.vue',
    })
    const multiUnfixable = unfixableMsgs.filter((m) =>
      m.message.includes('[NO_MULTI_DECLARATOR_MACRO]'),
    )
    expect(multiUnfixable).toHaveLength(1)
    expect(multiUnfixable[0]?.fix).toBeUndefined()
  })

  it('reports NO_INLINE_EVENT_ASSIGNMENT for @click="count++"', () => {
    const code = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
</script>
<template>
  <button @click="count++">{{ count }}</button>
</template>
`
    const messages = linter.verify(code, configs.recommended, {
      filename: 'src/components/InlineEvent.vue',
    })
    const diag = messages.find((m) => m.message.includes('[NO_INLINE_EVENT_ASSIGNMENT]'))
    expect(diag).toBeDefined()
    expect(diag?.line).toBe(6)
    expect(diag?.message).toContain('Hint:')
  })

  it('works with a custom .vue parser via context.sourceCode.text', () => {
    const customParser: Linter.Parser = {
      parseForESLint(code: string) {
        const lines = code.split(/\r?\n/)
        return {
          ast: {
            type: 'Program',
            body: [],
            sourceType: 'module',
            comments: [],
            tokens: [],
            range: [0, code.length],
            loc: {
              start: { line: 1, column: 0 },
              end: {
                line: Math.max(1, lines.length),
                column: lines[lines.length - 1]?.length ?? 0,
              },
            },
          },
          services: {},
          scopeManager: null,
          visitorKeys: { Program: [] },
        }
      },
    }

    const code = `<script setup lang="ts">
import { ref } from 'vue'
</script>
<template><p>x</p></template>
`
    const messages = linter.verify(
      code,
      [
        {
          files: ['**/*.vue'],
          languageOptions: { parser: customParser },
          plugins: { 'vue-static': vueStaticEslint },
          rules: { 'vue-static/valid-sfc': 'error' },
        },
      ],
      { filename: 'src/components/CustomParser.vue' },
    )
    expect(messages.some((m) => m.message.includes('[UNSUPPORTED_VUE_IMPORT]'))).toBe(true)
  })

  it('reports EXTERNAL_COMPILE_ONLY_MACRO in external .ts/.js modules with accurate line/col', () => {
    const code = `import { ref, usePage, href, definePageMeta } from 'vite-plugin-vue-static'

export function helper() {
  return ref(0)
}
export { usePage, href, definePageMeta }
`
    const messages = linter.verify(code, configs.recommended, {
      filename: 'src/utils/helper.js',
    })
    expect(messages.length).toBe(3)
    for (const macro of ['usePage', 'href', 'definePageMeta']) {
      const diag = messages.find((m) => m.message.includes(`\`${macro}\``))
      expect(diag).toBeDefined()
      expect(diag?.ruleId).toBe('vue-static/no-external-compile-macro')
      expect(diag?.message).toContain('[EXTERNAL_COMPILE_ONLY_MACRO]')
      expect(diag?.message).toContain('Hint:')
      expect(diag?.line).toBe(1)
    }
    const usePageDiag = messages.find((m) => m.message.includes('`usePage`'))
    expect(usePageDiag?.column).toBe(code.indexOf('usePage') + 1)
  })

  it('reports aliased macro imports and ignores reactivity runtime imports in external modules', () => {
    const badCode = `import { useTemplateRef as tplRef, useId } from '@vue-static-template/core'
export { tplRef, useId }
`
    const badMessages = linter.verify(badCode, configs.recommended, {
      filename: 'src/composables/useDom.mjs',
    })
    expect(badMessages.length).toBe(2)
    expect(badMessages.some((m) => m.message.includes('`useTemplateRef`'))).toBe(true)
    expect(badMessages.some((m) => m.message.includes('`useId`'))).toBe(true)

    const goodCode = `import { ref, computed, watch } from '@vue-static-template/core/reactivity'
export function useCounter() {
  const count = ref(0)
  const doubled = computed(() => count.value * 2)
  watch(count, () => {})
  return { count, doubled }
}
`
    const goodMessages = linter.verify(goodCode, configs.recommended, {
      filename: 'src/composables/useCounter.ts',
    })
    expect(goodMessages).toEqual([])
  })

  it('ignores non-matching files and .d.ts declarations', () => {
    const dts = `import { usePage } from 'vite-plugin-vue-static'\nexport const x = usePage\n`
    const messages = linter.verify(dts, configs.recommended, {
      filename: 'src/types/env.d.ts',
    })
    expect(messages).toEqual([])
  })

  it('allows pure type-only imports from vue in .vue files', () => {
    const code = `<script setup lang="ts">
import type { PropType } from 'vue'
import { ref } from 'vite-plugin-vue-static'

const label = ref('ok')
type Check = PropType<string>
const _unused: Check | null = null
</script>
<template>
  <span>{{ label }}</span>
</template>
`
    const messages = linter.verify(code, configs.recommended, {
      filename: 'src/components/TypeOnly.vue',
    })
    expect(messages).toEqual([])
  })

  it('reports syntax-free macro imports in .ts modules using type imports cleanly when parsed with valid JS/TS', () => {
    const code = `import { defineProps, defineEmits, defineSlots } from '@vue-static-template/node'\nexport { defineProps, defineEmits, defineSlots }\n`
    const messages = linter.verify(code, configs.recommended, {
      filename: 'src/utils/macros.mts',
    })
    expect(messages.length).toBe(3)
    expect(messages.every((m) => m.message.includes('[EXTERNAL_COMPILE_ONLY_MACRO]'))).toBe(true)
  })
})
