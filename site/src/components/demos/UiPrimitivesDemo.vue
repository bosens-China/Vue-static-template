<script setup lang="ts">
import UiAlert from '../ui/UiAlert.vue'
import UiBadge from '../ui/UiBadge.vue'
import UiButton from '../ui/UiButton.vue'
import UiCard from '../ui/UiCard.vue'
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center gap-2.5">
      <UiButton>Primary</UiButton>
      <UiButton variant="secondary">Secondary</UiButton>
      <UiButton variant="outline">Outline</UiButton>
      <UiButton variant="ghost">Ghost</UiButton>
      <UiButton variant="destructive">Destructive</UiButton>
      <UiBadge variant="soft">0 B JS</UiBadge>
      <UiBadge variant="outline">UnoCSS</UiBadge>
    </div>

    <UiCard
      title="零运行时 UiCard"
      description="基于语义 CSS 变量与具名插槽编译的静态卡片容器，不输出浏览器脚本。"
    >
      <p class="text-sm text-muted-foreground leading-relaxed m-0">
        UiCard 支持默认插槽、#header 和 #footer，未传入插槽内容时由 CSS
        <code>empty:hidden</code> 自动收起多余间距。
      </p>
      <template #footer>
        <UiBadge variant="soft">0 B JS</UiBadge>
        <UiBadge variant="outline">Named Slots</UiBadge>
      </template>
    </UiCard>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <UiAlert
        variant="accent"
        title="强调提示（accent）"
        description="适合说明编译期保证、推荐配置与零运行时约束。"
      />
      <UiAlert
        variant="default"
        title="默认说明（default）"
        description="适合补充背景上下文与兼容性说明，纯静态输出。"
      />
    </div>
  </div>
</template>
