<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import UiButton from '../UiButton.vue'

const {
  tab1Label = '概览',
  tab2Label = '代码',
  tab3Label = '配置',
  defaultTab = 1,
} = defineProps<{
  tab1Label?: string
  tab2Label?: string
  tab3Label?: string
  defaultTab?: number
}>()

const activeTab = ref(defaultTab)

function selectTab1() {
  activeTab.value = 1
}

function selectTab2() {
  activeTab.value = 2
}

function selectTab3() {
  activeTab.value = 3
}
</script>

<template>
  <div class="space-y-3">
    <div
      role="tablist"
      class="inline-flex items-center gap-0.5 rounded-lg bg-muted p-1 text-muted-foreground"
    >
      <UiButton
        variant="ghost"
        size="sm"
        role="tab"
        :aria-selected="activeTab === 1 ? 'true' : 'false'"
        class="ui-tab-btn"
        :class="{ 'ui-tab-active': activeTab === 1 }"
        @click="selectTab1"
      >
        {{ tab1Label }}
      </UiButton>
      <UiButton
        variant="ghost"
        size="sm"
        role="tab"
        :aria-selected="activeTab === 2 ? 'true' : 'false'"
        class="ui-tab-btn"
        :class="{ 'ui-tab-active': activeTab === 2 }"
        @click="selectTab2"
      >
        {{ tab2Label }}
      </UiButton>
      <UiButton
        variant="ghost"
        size="sm"
        role="tab"
        :aria-selected="activeTab === 3 ? 'true' : 'false'"
        class="ui-tab-btn"
        :class="{ 'ui-tab-active': activeTab === 3 }"
        @click="selectTab3"
      >
        {{ tab3Label }}
      </UiButton>
    </div>

    <div
      v-show="activeTab === 1"
      role="tabpanel"
      class="rounded-lg border border-border bg-card p-5 text-sm text-card-foreground leading-relaxed"
    >
      <slot name="tab1" />
    </div>
    <div
      v-show="activeTab === 2"
      role="tabpanel"
      class="rounded-lg border border-border bg-card p-5 text-sm text-card-foreground leading-relaxed"
    >
      <slot name="tab2" />
    </div>
    <div
      v-show="activeTab === 3"
      role="tabpanel"
      class="rounded-lg border border-border bg-card p-5 text-sm text-card-foreground leading-relaxed"
    >
      <slot name="tab3" />
    </div>
  </div>
</template>

<style scoped>
.ui-tab-btn {
  background-color: transparent;
  color: hsl(var(--muted-foreground));
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    box-shadow 0.15s ease;

  &:hover {
    color: hsl(var(--foreground));
  }

  &.ui-tab-active {
    background-color: hsl(var(--background));
    color: hsl(var(--primary));
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
  }
}
</style>
