import { describe, expect, it } from 'vitest'
import { checkSfc, compileSfc } from '../../../src/index.js'

describe('canonical Vue 3 v-pre directive', () => {
  it('emits raw mustaches, directives, and custom tags verbatim with 0 B JS and strips v-pre', async () => {
    const source = `<template>
  <div v-pre class="demo">
    <p>{{ count }}</p>
    <span @click="handleClick" v-if="show" :class="cls">hi</span>
    <CustomTag :x="1"></CustomTag>
    <br>
  </div>
</template>`

    const checked = checkSfc(source, { filename: 'Demo.vue' })
    expect(checked.errors).toEqual([])

    const res = await compileSfc(source, 'Demo.vue')
    expect(res.hasInteraction).toBe(false)
    expect(res.js.trim()).toBe('')
    expect(res.html).not.toContain('v-pre')
    expect(res.html).toContain('class="demo"')
    expect(res.html).toContain('{{ count }}')
    expect(res.html).toContain('@click="handleClick"')
    expect(res.html).toContain('v-if="show"')
    expect(res.html).toContain(':class="cls"')
    expect(res.html).toContain('<CustomTag :x="1"></CustomTag>')
    expect(res.html).toContain('<br>')
  })

  it('keeps reactive siblings working while skipping reactivity inside v-pre', async () => {
    const source = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const count = ref(1)
const inc = () => {
  count.value++
}
</script>
<template>
  <button @click="inc">{{ count }}</button>
  <code v-pre>{{ count }}</code>
</template>`

    const checked = checkSfc(source, { filename: 'Mixed.vue' })
    expect(checked.errors).toEqual([])

    const res = await compileSfc(source, 'Mixed.vue')
    expect(res.hasInteraction).toBe(true)
    expect(res.html).toContain('>1</button>')
    expect(res.html).toContain('<code>{{ count }}</code>')
    expect(res.html).not.toContain('v-pre')
  })

  it('does not treat unimported tags or expressions inside v-pre as errors in checkSfc', () => {
    const source = `<template>
  <pre v-pre><code class="lang-vue">&lt;span&gt;{{ msg }}&lt;/span&gt;<UnimportedComp @bad="() => {}" v-else /></code></pre>
</template>`

    const checked = checkSfc(source, { filename: 'CodeBlock.vue' })
    expect(checked.errors).toEqual([])
  })

  it('does not expand imported components inside v-pre and scopes only the matching host element', async () => {
    const source = `<template>
  <div v-pre class="box"><span>{{ raw }}</span></div>
  <p v-pre class="plain">{{ raw2 }}</p>
</template>
<style scoped>
.box { padding: 8px; }
</style>`

    const res = await compileSfc(source, 'ScopedPre.vue')
    expect(res.html).toMatch(/<div class="box" data-v-[^>]+>/)
    expect(res.html).toContain('<p class="plain">{{ raw2 }}</p>')
    expect(res.html).not.toMatch(/<span[^>]*data-v-/)
    expect(res.html).not.toContain('v-pre')
    expect(res.css).toContain('.box[data-v-')
  })

  it('does not confuse data-v-pre or v-prefix with v-pre', () => {
    const dataAttr = checkSfc(
      '<script setup lang="ts">\nconst x = 1\n</script>\n<template><div data-v-pre>{{ ok }}</div></template>',
      { filename: 'DataAttr.vue' },
    )
    expect(dataAttr.ok).toBe(false)
    expect(dataAttr.errors.length).toBeGreaterThan(0)

    const badDir = checkSfc('<template><div v-prefix></div></template>', {
      filename: 'BadDir.vue',
    })
    expect(badDir.errors.some((d) => d.code === 'NO_CUSTOM_DIRECTIVE')).toBe(true)
  })

  it('skips imported component expansion, typecheck, and template refs inside v-pre', async () => {
    const { compilePage, generateVirtualTsForSfc } = await import('../../../src/index.js')
    const { createMemoryResolver } = await import('../../helpers.js')

    const source = `<script setup lang="ts">
import ImportedButton from './ImportedButton.vue'
</script>
<template>
  <div v-pre><ImportedButton @click="missing" /><span ref="rawRef">{{ nope }}</span></div>
</template>`

    const ts = generateVirtualTsForSfc(source, 'PreComp.vue')
    expect(ts.code).not.toContain('ImportedButton(')
    expect(ts.code).not.toContain('missing')

    const res = await compilePage({
      entryFile: '/src/PreComp.vue',
      resolver: createMemoryResolver({
        '/src/PreComp.vue': source,
        '/src/ImportedButton.vue': `<template><button>EXPANDED</button></template>`,
      }),
    })
    expect(res.scripts).toEqual([])
    expect(res.html).toContain('<ImportedButton @click="missing"></ImportedButton>')
    expect(res.html).not.toContain('EXPANDED')
    expect(res.html).not.toContain('data-ref')
    expect(res.html).toContain('ref="rawRef"')
  })

  it('emits v-pre safely inside dynamic v-if without setAttribute("@click", ...)', async () => {
    const source = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const open = ref(false)
const toggle = () => {
  open.value = !open.value
}
</script>
<template>
  <button @click="toggle">Toggle</button>
  <div v-if="open"><div v-pre class="code"><span @click="fn" :class="cls">{{ raw }}</span></div></div>
</template>`

    const res = await compileSfc(source, 'DynToggle.vue')
    expect(res.hasInteraction).toBe(true)
    expect(res.js).not.toContain("setAttribute('@click'")
    expect(res.js).not.toContain('setAttribute("@click"')
    expect(res.js).not.toContain("setAttribute(':class'")
    expect(res.js).not.toContain('setAttribute(":class"')
    expect(res.js).toContain("document.createElement('template')")
    expect(res.js).toContain('innerHTML')
    expect(res.js).not.toContain('v-pre')
  })

  it('preserves leading newline for nested <pre> inside v-pre', async () => {
    const { serializeVPreElementHtml } = await import('../../../src/utils/html.js')
    const html = serializeVPreElementHtml({
      type: 1,
      tag: 'div',
      children: [
        {
          type: 1,
          tag: 'pre',
          children: [{ type: 2, content: '\ncode' }],
        },
      ],
    })
    expect(html).toBe('<div><pre>\n\ncode</pre></div>')
  })

  it('does not emit __roots.appendChild for top-level v-pre inside keyed dynamic v-for', async () => {
    const source = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const items = ref([{ id: 1, label: 'a' }])
const add = () => {
  items.value.push({ id: 2, label: 'b' })
}
</script>
<template>
  <button @click="add">Add</button>
  <ul>
    <template v-for="item in items" :key="item.id">
      <li>{{ item.label }}</li>
      <li v-pre>{{ raw }}</li>
    </template>
  </ul>
</template>`

    const res = await compileSfc(source, 'KeyedVPre.vue')
    expect(res.hasInteraction).toBe(true)
    expect(res.js).not.toContain('__roots.appendChild')
    expect(res.js).toContain("document.createElement('template')")
    expect(res.js).toContain('{{ raw }}')
  })
})
