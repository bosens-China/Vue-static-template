import { describe, expect, it } from 'vitest'
import { compilePage, nodeRuntime } from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'
import { mountCompiledPage } from '../reliability/helpers/compile-runner.js'

describe('static $slots edge cases (nested logical, dynamic blocks, inlined v-for)', () => {
  it('recurses through nested &&/|| in resolveStaticBranchCondition and rejects <slot> inside live reactive v-if', async () => {
    const threeTermSfc = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const open = ref(true)
const ready = ref(true)
</script>
<template>
  <div v-if="$slots.extra && open && ready" class="live">ON</div>
  <p>Base</p>
</template>`
    const pruned = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/src/components/Box.vue': threeTermSfc,
        '/src/pages/index.vue': `<script setup lang="ts">import Box from '../components/Box.vue'</script><template><Box /></template>`,
      }),
      runtime: nodeRuntime,
      format: false,
    })
    expect(pruned.scripts).toEqual([])
    expect(pruned.html).not.toContain('class="live"')

    const cardWithReactiveTitle = `<script setup lang="ts">
const { icon = '', title = '', subtitle = '' } = defineProps<{ icon?: string; title?: string; subtitle?: string }>()
</script>
<template>
  <section class="card">
    <header v-if="icon || title || subtitle || $slots.header || $slots.extra" class="hdr">
      <slot name="header"><span>{{ title }}</span></slot>
    </header>
    <div><slot /></div>
  </section>
</template>`
    const { doc } = await mountCompiledPage({
      '/src/components/Card.vue': cardWithReactiveTitle,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import Card from '../components/Card.vue'
const t = ref('Init')
</script>
<template><Card :title="t"><template #header><b class="custom-hdr">My Header</b></template>Body</Card></template>`,
    })
    expect(doc.querySelector('.custom-hdr')?.textContent).toBe('My Header')

    const slotInDynIf = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const open = ref(false)
</script>
<template><section v-if="open && $slots.extra"><slot name="extra" /></section></template>`
    await expect(
      compilePage({
        entryFile: '/src/pages/index.vue',
        resolver: createMemoryResolver({
          '/src/components/Bad.vue': slotInDynIf,
          '/src/pages/index.vue': `<script setup lang="ts">import Bad from '../components/Bad.vue'</script><template><Bad><template #extra>Hi</template></Bad></template>`,
        }),
        runtime: nodeRuntime,
      }),
    ).rejects.toThrow(/NO_COMPONENT_IN_DYNAMIC_BLOCK[\s\S]*<slot>[\s\S]*v-show/)
  })

  it('drops statically false branches and truncates after statically true branches in mixed dynamic v-if chains', async () => {
    const mixedSfc = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const open = ref(false)
function toggle() {
  open.value = !open.value
}
</script>
<template>
  <button class="tgl" @click="toggle">Toggle</button>
  <header v-if="$slots.header" class="slot-hdr"><slot name="header" /></header>
  <header v-else-if="open" class="dyn-hdr">Dynamic</header>
  <header v-else-if="$slots.fallback" class="fb-hdr">Fallback</header>
  <header v-else class="dead-hdr">Unreachable</header>
</template>`
    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/src/components/Mixed.vue': mixedSfc,
        '/src/pages/index.vue': `<script setup lang="ts">import Mixed from '../components/Mixed.vue'</script><template><Mixed><template #fallback>FB</template></Mixed></template>`,
      }),
      runtime: nodeRuntime,
      format: false,
    })
    const jsAll = res.scripts.map((s) => s.code).join('\n')
    expect(jsAll).not.toContain('slot-hdr')
    expect(jsAll).not.toContain('dead-hdr')
    expect(res.html).toContain('fb-hdr')
    expect(res.html).not.toContain('dead-hdr')
  })

  it('folds compound default-prop + $slots guards and partially dynamic v-if chains in inlined reactive v-for cards', async () => {
    const luLikeCard = `<script setup lang="ts">
const { icon = '', title = '', subtitle = '' } = defineProps<{ icon?: string; title?: string; subtitle?: string }>()
</script>
<template>
  <section class="c">
    <header v-if="icon || title || subtitle || $slots.header || $slots.extra" class="c-hdr">
      <span v-if="$slots.header" class="c-slot-hdr"><slot name="header" /></span>
      <span v-else-if="title" class="c-title">{{ title }}</span>
    </header>
    <div class="c-body"><slot /></div>
  </section>
</template>`
    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/src/components/LuCard.vue': luLikeCard,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import LuCard from '../components/LuCard.vue'
const items = ref(['A', 'B'])
const titled = ref([{ id: 1, t: 'One' }])
</script>
<template>
  <div class="bare"><LuCard v-for="it in items" :key="it">{{ it }}</LuCard></div>
  <div class="dyn"><LuCard v-for="x in titled" :key="x.id" :title="x.t">{{ x.t }}</LuCard></div>
</template>`,
      }),
      runtime: nodeRuntime,
      format: false,
    })
    const jsAll = res.scripts.map((s) => s.code).join('\n')
    expect(res.html).not.toContain('c-slot-hdr')
    expect(jsAll).not.toContain('c-slot-hdr')
    const bareSection = /class="bare">([\s\S]*?)<div class="dyn">/.exec(res.html)?.[1] ?? ''
    expect(bareSection).not.toContain('c-hdr')
    expect(res.html).toContain('c-title')
  })
})
