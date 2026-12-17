<script>
const {
  title,
  description = '',
  code,
  highlightedCode = '',
  badge = '',
} = defineProps<{
  title: string
  description?: string
  code: string
  highlightedCode?: string
  badge?: string
}>()

const showCode = ref(false)
const copied = ref(false)
const codeBlock = useTemplateRef('codeBlock')

const toggleLabel = computed(() => (showCode.value ? '收起源码' : '查看源码'))
const copyLabel = computed(() => (copied.value ? '已复制' : '复制代码'))

function toggleCode() {
  showCode.value = !showCode.value
}

function copyCode() {
  const text = codeBlock.value?.textContent ?? ''
  if (!text) return
  navigator.clipboard?.writeText(text)
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 1600)
}
</script>

<template>
  <section
    class="demo-block rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm"
  >
    <header
      class="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/80"
    >
      <div class="space-y-1 min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ title }}</h3>
          <span
            v-if="badge"
            class="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
          >
            {{ badge }}
          </span>
        </div>
        <p v-if="description" class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          {{ description }}
        </p>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <button
          type="button"
          class="demo-action px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer"
          @click="toggleCode"
        >
          {{ toggleLabel }}
        </button>
        <button
          type="button"
          class="demo-action px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-medium cursor-pointer"
          @click="copyCode"
        >
          {{ copyLabel }}
        </button>
      </div>
    </header>

    <div class="p-5 sm:p-6 bg-white dark:bg-slate-950/60">
      <slot />
    </div>

    <div
      v-show="showCode"
      class="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
    >
      <div
        class="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400"
      >
        <span class="font-mono">Vue SFC 源码</span>
        <span class="uppercase">vue</span>
      </div>
      <div ref="codeBlock">
        <div v-if="highlightedCode" v-html="highlightedCode"></div>
        <pre
          v-else
          class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-slate-800 dark:text-slate-100 m-0"
          >{{ code }}</pre>
      </div>
    </div>
  </section>
</template>

<style scoped>
.demo-action {
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    color 0.15s ease;

  &:hover {
    border-color: #10b981;
  }
}
</style>
