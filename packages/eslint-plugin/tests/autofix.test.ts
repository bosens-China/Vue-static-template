import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { RuleTester } from 'eslint'
import { afterAll, describe, expect, it } from 'vitest'
import { detectFrameworkPackage } from '../src/fixers/detect-package.js'
import { validSfcRule, vueParser } from '../src/index.js'

const tempDirs: string[] = []

function makeTempProject(deps: Record<string, string>, devDeps?: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-eslint-'))
  tempDirs.push(dir)
  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({
      name: 'tmp-project',
      ...(Object.keys(deps).length > 0 ? { dependencies: deps } : {}),
      ...(devDeps ? { devDependencies: devDeps } : {}),
    }),
  )
  return dir
}

afterAll(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('detectFrameworkPackage', () => {
  it('prefers vite-plugin-vue-static > node > core with fallback', () => {
    const dirAll = makeTempProject({
      '@vue-static-template/core': '^0.14.0',
      '@vue-static-template/node': '^0.14.0',
      'vite-plugin-vue-static': '^0.14.0',
    })
    expect(detectFrameworkPackage(path.join(dirAll, 'src/A.vue'))).toBe('vite-plugin-vue-static')

    const dirNode = makeTempProject({
      '@vue-static-template/core': '^0.14.0',
      '@vue-static-template/node': '^0.14.0',
    })
    expect(detectFrameworkPackage(path.join(dirNode, 'src/B.vue'))).toBe(
      '@vue-static-template/node',
    )

    const dirCore = makeTempProject({}, { '@vue-static-template/core': '^0.14.0' })
    expect(detectFrameworkPackage(path.join(dirCore, 'src/C.vue'))).toBe(
      '@vue-static-template/core',
    )

    const dirNone = makeTempProject({ lodash: '^4.0.0' })
    expect(detectFrameworkPackage(path.join(dirNone, 'src/D.vue'))).toBe('vite-plugin-vue-static')
  })
})

const sfcRuleTester = new RuleTester({
  languageOptions: { parser: vueParser },
})

const nodeProjectDir = makeTempProject({ '@vue-static-template/node': '^0.14.0' })

describe('valid-sfc RuleTester autofix', () => {
  it('auto-fixes imports, script lang, directives, and multi-declarators', () => {
    sfcRuleTester.run('valid-sfc', validSfcRule, {
      valid: [
        {
          filename: 'src/Valid.vue',
          code: `<script setup lang="ts">
import { ref, computed } from 'vite-plugin-vue-static'
import type { PropType } from 'vue'
const count = ref(0)
const doubled = computed(() => count.value * 2)
type T = PropType<string>
const _unused: T | null = null
</script>
<template><p>{{ doubled }}</p></template>
`,
        },
      ],
      invalid: [
        {
          filename: path.join(nodeProjectDir, 'src/SimpleImport.vue'),
          code: `<script setup lang="ts">
import { ref, computed } from 'vue';
const count = ref(0);
const doubled = computed(() => count.value * 2);
</script>
<template><p>{{ doubled }}</p></template>
`,
          output: `<script setup lang="ts">
import { ref, computed } from '@vue-static-template/node';
const count = ref(0);
const doubled = computed(() => count.value * 2);
</script>
<template><p>{{ doubled }}</p></template>
`,
          errors: [{ messageId: 'diagnostic', line: 2, column: 1, endLine: 2, endColumn: 37 }],
        },
        {
          filename: path.join(nodeProjectDir, 'src/MixedType.vue'),
          code: `<script setup lang="ts">
import { ref, type Ref } from "vue"
const count: Ref<number> = ref(0)
</script>
<template><p>{{ count }}</p></template>
`,
          output: `<script setup lang="ts">
import { ref } from "@vue-static-template/node"
import type { Ref } from "vue"
const count: Ref<number> = ref(0)
</script>
<template><p>{{ count }}</p></template>
`,
          errors: [{ messageId: 'diagnostic', line: 2, column: 1, endLine: 2, endColumn: 36 }],
        },
        {
          filename: path.join(nodeProjectDir, 'src/MixedUnsupported.vue'),
          code: `<script setup lang="ts">
import { ref, type Ref, onMounted } from 'vue'
const count: Ref<number> = ref(0)
</script>
<template><p>{{ count }}</p></template>
`,
          output: `<script setup lang="ts">
import { ref } from '@vue-static-template/node'
import { type Ref, onMounted } from 'vue'
const count: Ref<number> = ref(0)
</script>
<template><p>{{ count }}</p></template>
`,
          errors: [{ messageId: 'diagnostic', line: 2, column: 1, endLine: 2, endColumn: 47 }],
        },
        {
          filename: path.join(nodeProjectDir, 'src/OnlyUnsupported.vue'),
          code: `<script setup lang="ts">
import { onMounted } from 'vue'
</script>
<template><p>ok</p></template>
`,
          output: null,
          errors: [{ messageId: 'diagnostic', line: 2, column: 1, endLine: 2, endColumn: 32 }],
        },
        {
          filename: path.join(nodeProjectDir, 'src/AliasedImport.vue'),
          code: `<script setup lang="ts">
import { ref, computed as c } from 'vue'
const count = ref(0)
const doubled = c(() => count.value * 2)
</script>
<template><p>{{ doubled }}</p></template>
`,
          output: `<script setup lang="ts">
import { ref } from '@vue-static-template/node'
import { computed as c } from 'vue'
const count = ref(0)
const doubled = c(() => count.value * 2)
</script>
<template><p>{{ doubled }}</p></template>
`,
          errors: [{ messageId: 'diagnostic', line: 2, column: 1 }],
        },
        {
          filename: 'src/MissingLang.vue',
          code: `<script setup>
const msg = 'hi'
</script>
<template><p>{{ msg }}</p></template>
`,
          output: `<script setup lang="ts">
const msg = 'hi'
</script>
<template><p>{{ msg }}</p></template>
`,
          errors: [{ messageId: 'diagnostic', line: 1, column: 1, endLine: 1, endColumn: 15 }],
        },
        {
          filename: 'src/PlainScript.vue',
          code: `<script>
export default { name: 'Foo' }
</script>
<template><p>hi</p></template>
`,
          output: null,
          errors: [{ messageId: 'diagnostic', line: 1, column: 1, endLine: 1, endColumn: 9 }],
        },
        {
          filename: path.join(nodeProjectDir, 'src/MultiFix.vue'),
          code: `<script setup lang="ts">
import { ref } from 'vue'
const a = ref(0), b = ref(1);
function inc() {
  a.value++
}
</script>
<template>
  <button v-bind:title="String(b)" v-on:click.prevent="inc">{{ a }}</button>
  <Card><template v-slot:header>Hi</template></Card>
</template>
`,
          output: `<script setup lang="ts">
import { ref } from '@vue-static-template/node'
const a = ref(0);
const b = ref(1);
function inc() {
  a.value++
}
</script>
<template>
  <button :title="String(b)" @click.prevent="inc">{{ a }}</button>
  <Card><template #header>Hi</template></Card>
</template>
`,
          errors: [
            { messageId: 'diagnostic', line: 2, column: 1 },
            { messageId: 'diagnostic', line: 3, column: 1, endLine: 3, endColumn: 30 },
            { messageId: 'diagnostic', line: 9, column: 11 },
            { messageId: 'diagnostic', line: 9, column: 36 },
            { messageId: 'diagnostic', line: 10, column: 19 },
          ],
        },
        {
          filename: 'src/BareVSlot.vue',
          code: `<template><Card><template v-slot="p">{{ p }}</template></Card></template>\n`,
          output: `<template><Card><template #default="p">{{ p }}</template></Card></template>\n`,
          errors: [{ messageId: 'diagnostic', line: 1, column: 27, endLine: 1, endColumn: 37 }],
        },
        {
          filename: 'src/VOnObject.vue',
          code: `<template><button v-on="handlers">hi</button></template>\n`,
          output: null,
          errors: [
            { messageId: 'diagnostic', line: 1, column: 19, endLine: 1, endColumn: 34 },
            { messageId: 'diagnostic', line: 1, column: 19, endLine: 1, endColumn: 34 },
          ],
        },
        {
          filename: 'src/DynamicVBind.vue',
          code: `<template><div v-bind:[key]="val">hi</div></template>\n`,
          output: null,
          errors: [
            { messageId: 'diagnostic', line: 1, column: 16 },
            { messageId: 'diagnostic', line: 1, column: 16, endLine: 1, endColumn: 28 },
          ],
        },
        {
          filename: 'src/GlobalMacroInVueImport.vue',
          code: `<script setup lang="ts">
import { ref, defineProps } from 'vue'
const { label } = defineProps<{ label: string }>()
const count = ref(0)
</script>
<template><p>{{ label }} {{ count }}</p></template>
`,
          output: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { defineProps } from 'vue'
const { label } = defineProps<{ label: string }>()
const count = ref(0)
</script>
<template><p>{{ label }} {{ count }}</p></template>
`,
          errors: [{ messageId: 'diagnostic', line: 2, column: 1 }],
        },
        {
          filename: 'src/MultiDeclaratorWithComment.vue',
          code: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const label = 1, /* ; const a = 1, */ count = ref(0)
</script>
<template><p>{{ label }} {{ count }}</p></template>
`,
          output: null,
          errors: [{ messageId: 'diagnostic', line: 3, column: 1 }],
        },
        {
          filename: 'src/MultiDeclaratorComparison.vue',
          code: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const x = 1
const y = 2
const a = ref(0), b = x < 10
const c = y > 5
let m = 1, n = 2
</script>
<template><p>{{ a }} {{ b }} {{ c }} {{ m }} {{ n }}</p></template>
`,
          output: null,
          errors: [{ messageId: 'diagnostic', line: 5, column: 7 }],
        },
      ],
    })
  })
})
