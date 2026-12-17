<script>
import UiBadge from './ui/UiBadge.vue'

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
  if (!text || !navigator.clipboard) return
  navigator.clipboard
    .writeText(text)
    .then(() => {
      copied.value = true
      setTimeout(() => {
        copied.value = false
      }, 1600)
    })
    .catch(() => undefined)
}
</script>

<template>
  <section
    class="demo-block rounded-2xl border border-border bg-card text-card-foreground overflow-hidden shadow-sm"
  >
    <header
      class="px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-muted/40"
    >
      <div class="space-y-1 min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-base font-bold text-foreground m-0">{{ title }}</h3>
          <UiBadge v-if="badge" variant="soft">{{ badge }}</UiBadge>
        </div>
        <p v-if="description" class="text-xs sm:text-sm text-muted-foreground m-0">
          {{ description }}
        </p>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          :title="toggleLabel"
          :aria-label="toggleLabel"
          :aria-expanded="showCode ? 'true' : 'false'"
          class="demo-icon-btn inline-flex items-center justify-center w-8 h-8 rounded-lg border border-input bg-background text-muted-foreground cursor-pointer"
          :class="{ 'demo-icon-active': showCode }"
          @click="toggleCode"
        >
          <span class="i-lucide-code-2 text-base" aria-hidden="true"></span>
        </button>
        <button
          type="button"
          :title="copyLabel"
          :aria-label="copyLabel"
          class="demo-icon-btn inline-flex items-center justify-center w-8 h-8 rounded-lg border border-input bg-background text-muted-foreground cursor-pointer"
          :class="{ 'demo-icon-active': copied }"
          @click="copyCode"
        >
          <span v-show="!copied" class="i-lucide-copy text-base" aria-hidden="true"></span>
          <span v-show="copied" class="i-lucide-check text-base" aria-hidden="true"></span>
        </button>
      </div>
    </header>

    <div class="p-5 sm:p-6 bg-background/60">
      <slot />
    </div>

    <div v-show="showCode" class="border-t border-border bg-muted/30">
      <div
        class="px-4 py-2 border-b border-border flex items-center justify-between text-xs text-muted-foreground"
      >
        <span class="font-mono">Vue SFC 源码</span>
        <span class="uppercase">vue</span>
      </div>
      <div ref="codeBlock">
        <div v-if="highlightedCode" v-html="highlightedCode"></div>
        <pre
          v-else
          class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-foreground m-0"
          >{{ code }}</pre>
      </div>
    </div>
  </section>
</template>

<style scoped>
.demo-icon-btn {
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    color 0.15s ease;

  &:hover {
    border-color: hsl(var(--primary));
    color: hsl(var(--primary));
  }

  &.demo-icon-active {
    background-color: hsl(var(--primary-soft));
    border-color: hsl(var(--primary) / 0.4);
    color: hsl(var(--primary));
  }
}
</style>
