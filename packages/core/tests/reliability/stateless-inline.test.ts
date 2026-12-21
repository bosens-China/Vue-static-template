import { describe, expect, it } from 'vitest'
import { forceSignalSfc, mountCompiledPage } from './helpers/compile-runner.js'

const TAG_BADGE = `<script setup lang="ts">
const { label = 'STD', tone = 'info' } = defineProps<{ label?: string; tone?: string }>()
</script>
<template>
  <span class="tag-badge" :data-tone="tone">{{ label }}</span>
</template>
<style scoped>
.tag-badge { border-radius: 4px; }
</style>`

const PRODUCT_CARD = `<script setup lang="ts">
import TagBadge from './TagBadge.vue'
const {
  id,
  title,
  price = 0,
  badge = 'STD',
} = defineProps<{
  id: string
  title: string
  price?: number
  badge?: string
}>()
const emit = defineEmits<{ buy: [id: string, price: number]; refund: [id: string] }>()
function handleRefund() {
  emit('refund', id)
}
</script>
<template>
  <article class="product-card" :data-sku="id">
    <header class="hdr">
      <h3 class="title">{{ title }}</h3>
      <TagBadge :label="badge" />
    </header>
    <p class="price">\${{ price }}</p>
    <div class="slot-box"><slot>No extras</slot></div>
    <button class="buy-btn" type="button" @click="emit('buy', id, price)">Buy</button>
    <button class="ref-btn" type="button" @click="handleRefund">Refund</button>
  </article>
</template>
<style scoped>
.product-card { padding: 8px; }
.title { font-weight: 700; }
:slotted(.qty-in) { width: 48px; }
</style>`

describe('Item 16: Stateless component inlining in dynamic v-if & keyed/unkeyed v-for', () => {
  it('inlines nested stateless components in keyed v-for with <style scoped>, defaults, slots, event forwarding, and real DOM reuse', async () => {
    const events: string[] = []
    const pageSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import ProductCard from '../components/ProductCard.vue'

interface Product {
  id: string
  title: string
  price?: number
  badge?: string
  qty: string
}

const items = ref<Product[]>([
  { id: 'p1', title: 'Keyboard', price: 0, qty: '1' },
  { id: 'p2', title: 'Monitor', price: 299, badge: 'PRO', qty: '2' },
])
const taxNote = ref('incl. VAT')

function onBuy(id: string, price: number) {
  events.push('buy:' + id + ':' + price)
}
function onRefund(id: string) {
  events.push('refund:' + id)
}
function onNativeCardClick(id: string) {
  events.push('card:' + id)
}
function updatePriceAndAppend() {
  items.value[1]!.price = 249
  items.value.push({ id: 'p3', title: 'Mouse', badge: 'NEW', qty: '1' })
}
function reverseAll() {
  items.value.reverse()
}
</script>
<template>
  <main class="catalog">
    <ProductCard
      v-for="item in items"
      :key="item.id"
      :id="item.id"
      :title="item.title"
      :price="item.price"
      :badge="item.badge"
      class="card-extra"
      @click="onNativeCardClick(item.id)"
      @buy="onBuy"
      @refund="onRefund($event)"
    >
      <input class="qty-in" v-model="item.qty" />
      <small class="tax">{{ taxNote }}</small>
    </ProductCard>
    <button class="b-upd" @click="updatePriceAndAppend">upd</button>
    <button class="b-rev" @click="reverseAll">rev</button>
  </main>
</template>
<style scoped>
.card-extra { margin-bottom: 12px; }
.title { color: red; }
</style>`

    const app = await mountCompiledPage(
      {
        '/src/components/TagBadge.vue': TAG_BADGE,
        '/src/components/ProductCard.vue': PRODUCT_CARD,
        '/src/pages/index.vue': pageSfc,
      },
      '/src/pages/index.vue',
      { events },
    )

    // 1. Both inlined child component CSS files are emitted in styles, with 0 extra component JS files
    const styleFiles = app.pageResult.styles.map((s) => s.fileName)
    expect(styleFiles).toContain('assets/css/components/product-card.css')
    expect(styleFiles).toContain('assets/css/components/tag-badge.css')
    expect(
      app.pageResult.scripts.filter((s) => s.fileName.startsWith('assets/js/components/')),
    ).toEqual([])

    // 2. Scoped CSS isolation: root gets BOTH data-v-product-card & data-v-index; inner .title gets ONLY data-v-product-card (not data-v-index); slotted input gets data-v-product-card-s!
    const cards = app.doc.querySelectorAll('.product-card')
    expect(cards).toHaveLength(2)
    const card2 = cards[1]!
    expect(card2.hasAttribute('data-v-product-card')).toBe(true)
    expect(card2.hasAttribute('data-v-index')).toBe(true)
    expect(card2.getAttribute('class')).toContain('product-card')
    expect(card2.getAttribute('class')).toContain('card-extra')

    const innerTitle2 = card2.querySelector('.title')!
    expect(innerTitle2.hasAttribute('data-v-product-card')).toBe(true)
    expect(innerTitle2.hasAttribute('data-v-index')).toBe(false)
    const badge1 = cards[0]!.querySelector('.tag-badge')!
    expect(badge1.hasAttribute('data-v-tag-badge')).toBe(true)
    expect(badge1.textContent).toBe('STD') // destructured default
    expect(cards[0]!.querySelector('.price')!.textContent).toBe('$0') // 0 !== undefined!

    const input2 = card2.querySelector('.qty-in')!
    expect(input2.hasAttribute('data-v-product-card-s')).toBe(true)

    // 3. Focus slotted <input> inside ProductCard p2, type mid-cursor, then mutate price & append p3
    input2.focus()
    input2.typeInput('25', 1)
    app.doc.querySelector('.b-upd')!.click()

    const afterUpd = app.doc.querySelectorAll('.product-card')
    expect(afterUpd).toHaveLength(3)
    expect(afterUpd[1]).toBe(card2)
    expect(afterUpd[1]!.querySelector('.qty-in')).toBe(input2)
    expect(app.doc.activeElement).toBe(input2)
    expect(input2.selectionStart).toBe(1)
    expect(card2.domMoveCount).toBe(0)
    expect(card2.querySelector('.price')!.textContent).toBe('$249')
    // Newly appended p3 also carries data-v-product-card and data-v-tag-badge
    expect(afterUpd[2]!.hasAttribute('data-v-product-card')).toBe(true)
    expect(afterUpd[2]!.querySelector('.tag-badge')!.hasAttribute('data-v-tag-badge')).toBe(true)

    // 4. Reverse order: card2 is reused (===), and emit + fallthrough @click reflect latest state
    app.doc.querySelector('.b-rev')!.click()
    expect(app.doc.querySelector('[data-sku="p2"]')).toBe(card2)
    card2.querySelector('.buy-btn')!.click()
    card2.querySelector('.ref-btn')!.click()
    card2.click()
    expect(events).toEqual(['buy:p2:249', 'refund:p2', 'card:p2'])
  })

  it('preserves 0 B erased runtime, inner patchIf DOM identity, and HTML5 <tbody> <template> anchors for stateless components in dynamic v-if', async () => {
    const tableRowSfc = `<script setup lang="ts">
const { label, count } = defineProps<{ label: string; count: number }>()
</script><template><tr class="t-row"><td>{{ label }}</td><td class="cnt">{{ count }}</td></tr></template>`

    const pageSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import TableRow from '../components/TableRow.vue'
const show = ref(true)
const count = ref(1)
function inc() { count.value++ }
function toggle() { show.value = !show.value }
</script>
<template>
  <table>
    <tbody>
      <tr><td>Fixed</td><td>0</td></tr>
      <TableRow v-if="show" label="Dynamic" :count="count" />
    </tbody>
  </table>
  <button class="inc" @click="inc">+</button>
  <button class="tog" @click="toggle">t</button>
</template>`

    const erased = await mountCompiledPage({
      '/src/components/TableRow.vue': tableRowSfc,
      '/src/pages/index.vue': pageSfc,
    })
    expect(erased.npmImports).toEqual([])
    expect(erased.html).toContain('<template data-if="index-if-1" data-vn="1"></template>')

    const signal = await mountCompiledPage({
      '/src/components/TableRow.vue': tableRowSfc,
      '/src/pages/index.vue': forceSignalSfc(pageSfc),
    })

    for (const app of [erased, signal]) {
      const trBefore = app.doc.querySelector('.t-row')!
      app.doc.querySelector('.inc')!.click()
      // Inner count update patches <td> in place without replacing <tr>!
      expect(app.doc.querySelector('.t-row')).toBe(trBefore)
      expect(trBefore.querySelector('.cnt')!.textContent).toBe('2')

      app.doc.querySelector('.tog')!.click()
      expect(app.doc.querySelector('.t-row')).toBeNull()
      app.doc.querySelector('.tog')!.click()
      expect(app.doc.querySelector('.t-row')!.querySelector('.cnt')!.textContent).toBe('2')
    }
  })

  it('reuses DOM nodes for stateless single-root and multi-root components inside dynamic v-if -> keyed v-for', async () => {
    const statPairSfc = `<script setup lang="ts">
const { k, v } = defineProps<{ k: string; v: string }>()
</script><template><dt class="sp-k">{{ k }}</dt><dd class="sp-v">{{ v }}</dd></template>`

    const pageSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import ProductCard from '../components/ProductCard.vue'
import StatPair from '../components/StatPair.vue'

const show = ref(true)
const list = ref([
  { id: 'a', title: 'Alpha', price: 10 },
  { id: 'b', title: 'Beta', price: 20 },
])
function reverseList() { list.value.reverse() }
</script>
<template>
  <section v-if="show" class="panel">
    <ProductCard v-for="item in list" :key="item.id" v-bind="item">
      <input class="in-note" />
    </ProductCard>
    <dl class="stats">
      <StatPair v-for="item in list" :key="item.id" :k="item.id" :v="item.title" />
    </dl>
  </section>
  <button class="rev" @click="reverseList">rev</button>
</template>`

    const app = await mountCompiledPage({
      '/src/components/TagBadge.vue': TAG_BADGE,
      '/src/components/ProductCard.vue': PRODUCT_CARD,
      '/src/components/StatPair.vue': statPairSfc,
      '/src/pages/index.vue': pageSfc,
    })

    const cardA = app.doc.querySelector('[data-sku="a"]')!
    const inputA = cardA.querySelector('.in-note')!
    const dtFirst = app.doc.querySelectorAll('.sp-k')[0]!
    inputA.focus()
    inputA.typeInput('keep-me', 4)

    app.doc.querySelector('.rev')!.click()
    const cardsAfter = app.doc.querySelectorAll('.product-card')
    expect(cardsAfter[1]).toBe(cardA)
    expect(app.doc.activeElement).toBe(inputA)
    expect(inputA.value).toBe('keep-me')
    expect(inputA.selectionStart).toBe(4)
    expect(app.doc.querySelectorAll('.sp-k')[1]).toBe(dtFirst)
  })

  it('supports component v-model (.trim / .number) on root refs in both 0 B local-erasure and signal modes, including dirty :value reset and target validation', async () => {
    const myInputSfc = `<script setup lang="ts">
const { modelValue = '' } = defineProps<{ modelValue?: string | number }>()
const emit = defineEmits<{ 'update:modelValue': [val: string] }>()
</script>
<template>
  <input class="my-in" :value="modelValue" @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)" />
</template>`

    const pageSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import MyInput from '../components/MyInput.vue'

const open = ref(true)
const text = ref('hello')
const amount = ref(10)
const tag = ref('init')

function updateText() { tag.value = 'user-fn' }
function clearAll() {
  text.value = ''
  amount.value = 0
}
</script>
<template>
  <div class="wrap">
    <MyInput v-if="open" class="txt-box" v-model.trim="text" />
    <MyInput v-if="open" class="num-box" v-model.number="amount" />
    <p class="mirror">{{ text }}|{{ amount + 5 }}|{{ tag }}</p>
    <button class="col" @click="updateText">col</button>
    <button class="rst" @click="clearAll">reset</button>
  </div>
</template>`

    const erased = await mountCompiledPage({
      '/src/components/MyInput.vue': myInputSfc,
      '/src/pages/index.vue': pageSfc,
    })
    expect(erased.npmImports).toEqual([])

    const signal = await mountCompiledPage({
      '/src/components/MyInput.vue': myInputSfc,
      '/src/pages/index.vue': forceSignalSfc(pageSfc),
    })
    expect(signal.npmImports.length).toBeGreaterThan(0)

    for (const app of [erased, signal]) {
      const txtIn = app.doc.querySelector('.txt-box')!
      const numIn = app.doc.querySelector('.num-box')!
      expect(txtIn.value).toBe('hello')
      expect(app.doc.querySelector('.mirror')!.textContent).toBe('hello|15|init')

      app.doc.querySelector('.col')!.click()
      txtIn.typeInput('  trimmed world  ')
      numIn.typeInput('37')
      expect(app.doc.querySelector('.mirror')!.textContent).toBe('trimmed world|42|user-fn')

      // Programmatic reset updates dirty <input :value="modelValue"> DOM .value property!
      app.doc.querySelector('.rst')!.click()
      expect(txtIn.value).toBe('')
      expect(numIn.value).toBe('0')
      expect(app.doc.querySelector('.mirror')!.textContent).toBe('|5|user-fn')
    }

    await expect(
      mountCompiledPage({
        '/src/components/MyInput.vue': myInputSfc,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import MyInput from '../components/MyInput.vue'
const open = ref(true)
const text = ref('a')
</script><template><MyInput v-if="open" v-model.lazy="text" /></template>`,
      }),
    ).rejects.toMatchObject({ diagnostic: { code: 'UNSUPPORTED_V_MODEL_MODIFIER' } })

    await expect(
      mountCompiledPage({
        '/src/components/MyInput.vue': myInputSfc,
        '/src/pages/index.vue': `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import MyInput from '../components/MyInput.vue'
const open = ref(true)
const ro = computed(() => 'fixed')
</script><template><MyInput v-if="open" v-model="ro" /></template>`,
      }),
    ).rejects.toMatchObject({ diagnostic: { code: 'INVALID_V_MODEL' } })
  })
})
