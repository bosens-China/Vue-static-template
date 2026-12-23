export const SEARCH_TRACKER_COMPOSABLE = `import { _onScopeDispose } from '@vue-static-template/core/reactivity'
export function useSearchLifecycle(label) {
  __log('mount:' + label)
  _onScopeDispose(() => {
    __log('dispose:' + label)
  })
  return { tag: label }
}`

export const SEARCH_PANEL = `<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vite-plugin-vue-static'
import { useSearchLifecycle } from '../composables/useSearchLifecycle'

const { query } = defineProps<{ query: string }>()
const emit = defineEmits<{ select: [value: string] }>()

const hits = ref(0)
const summary = computed(() => query + '#' + hits.value)
useSearchLifecycle('panel')

watch(
  () => query,
  (next, _prev, onCleanup) => {
    __log('watch:' + next)
    onCleanup(() => __log('watch-cleanup:' + next))
  },
  { flush: 'sync' },
)

watchEffect(
  (onCleanup) => {
    __log('effect:' + summary.value)
    onCleanup(() => __log('effect-cleanup:' + summary.value))
  },
  { flush: 'sync' },
)

function bump() {
  hits.value++
}
function pick() {
  emit('select', summary.value)
}
</script>
<template>
  <section class="search-panel">
    <p class="panel-query">{{ query }}</p>
    <span class="panel-summary">{{ summary }}</span>
    <button class="panel-bump" @click="bump">{{ hits }}</button>
    <button class="panel-pick" @click="pick">Pick</button>
  </section>
</template>
<style scoped>
.search-panel { border: 1px solid #333; }
</style>`

export const USER_CARD = `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'

interface User {
  id: number
  name: string
}

const { user } = defineProps<{ user: User }>()
const emit = defineEmits<{ remove: [id: number] }>()

const likes = ref(0)
const note = ref('')

watch(
  () => user.name,
  (next, _prev, onCleanup) => {
    __log('card-watch:' + user.id + ':' + next)
    onCleanup(() => __log('card-cleanup:' + user.id + ':' + next))
  },
  { immediate: true, flush: 'sync' },
)

function like() {
  likes.value++
}
function onRemove() {
  emit('remove', user.id)
}
</script>
<template>
  <article class="user-card" :data-uid="user.id">
    <h3 class="card-name">{{ user.name }}</h3>
    <input class="card-note" v-model="note" />
    <button class="card-like" @click="like">{{ likes }}</button>
    <button class="card-remove" @click="onRemove">Remove</button>
  </article>
</template>
<style scoped>
.user-card { padding: 8px; }
</style>`

export const ERASED_COUNTER_CARD = `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const { label } = defineProps<{ label: string }>()
const emit = defineEmits<{ ping: [value: string] }>()
const count = ref(0)
const badge = computed(() => label + ':' + count.value)

function inc() {
  count.value++
}
function send() {
  emit('ping', badge.value)
}
</script>
<template>
  <div class="tier-card">
    <span class="tier-badge">{{ badge }}</span>
    <button class="tier-inc" @click="inc">{{ count }}</button>
    <button class="tier-ping" @click="send">Ping</button>
  </div>
</template>
<style scoped>
.tier-card { color: teal; }
</style>`

export const SIGNAL_COUNTER_CARD = `<script setup lang="ts">
import { computed, ref, watchEffect } from 'vite-plugin-vue-static'

const { label } = defineProps<{ label: string }>()
const emit = defineEmits<{ ping: [value: string] }>()
const count = ref(0)
const badge = computed(() => label + ':' + count.value)
watchEffect(() => {
  void badge.value
})

function inc() {
  count.value++
}
function send() {
  emit('ping', badge.value)
}
</script>
<template>
  <div class="tier-card">
    <span class="tier-badge">{{ badge }}</span>
    <button class="tier-inc" @click="inc">{{ count }}</button>
    <button class="tier-ping" @click="send">Ping</button>
  </div>
</template>
<style scoped>
.tier-card { color: teal; }
</style>`

export const MODEL_BOX = `<script setup lang="ts">
import { watch } from 'vite-plugin-vue-static'
const text = defineModel<string>({ default: '' })
watch(
  text,
  (v, _o, onCleanup) => {
    __log('model:' + v)
    onCleanup(() => __log('model-clean:' + v))
  },
  { immediate: true, flush: 'sync' },
)
function appendBang() {
  text.value = text.value + '!'
}
</script>
<template>
  <div class="mbox">
    <span class="mval">{{ text }}</span>
    <button class="mbang" @click="appendBang">!</button>
  </div>
</template>`
