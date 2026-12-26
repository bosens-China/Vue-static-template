<script setup lang="ts">
import './LuSteps.css'
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'

export type LuStepStatus = 'wait' | 'process' | 'finish' | 'error'
export type LuStepsVariant = 'default' | 'plain'
export type LuStepsBadgeAppearance = 'subtle' | 'plain'

export interface LuStepItem {
  readonly title: string
  readonly description?: string
  readonly badge?: string
  readonly status?: LuStepStatus
  readonly icon?: LuIconName
}

const {
  items = [],
  direction = 'vertical',
  variant = 'default',
  badgeAppearance,
  current,
  numbered = true,
  ariaLabel = '步骤流程',
} = defineProps<{
  items?: readonly LuStepItem[]
  direction?: 'vertical' | 'horizontal'
  variant?: LuStepsVariant
  badgeAppearance?: LuStepsBadgeAppearance
  current?: number
  numbered?: boolean
  ariaLabel?: string
}>()
</script>

<template>
  <ol
    class="lu-steps"
    :class="[
      `lu-steps--${direction}`,
      `lu-steps--${variant}`,
      `lu-steps--badge-${badgeAppearance ?? (variant === 'plain' ? 'plain' : 'subtle')}`,
    ]"
    :aria-label="ariaLabel"
  >
    <li
      v-for="(item, idx) in items"
      class="lu-step"
      :class="`lu-step--${item.status ?? (current !== undefined ? (idx < current ? 'finish' : idx === current ? 'process' : 'wait') : 'wait')}`"
      :aria-current="
        (item.status ??
          (current !== undefined
            ? idx < current
              ? 'finish'
              : idx === current
                ? 'process'
                : 'wait'
            : 'wait')) === 'process'
          ? 'step'
          : undefined
      "
    >
      <div class="lu-step-rail" aria-hidden="true">
        <span class="lu-step-dot">
          <LuIcon v-if="item.icon" :name="item.icon" :size="15" />
          <LuIcon
            v-else-if="
              (item.status ??
                (current !== undefined
                  ? idx < current
                    ? 'finish'
                    : idx === current
                      ? 'process'
                      : 'wait'
                  : 'wait')) === 'finish'
            "
            name="check"
            :size="15"
          />
          <LuIcon
            v-else-if="
              (item.status ??
                (current !== undefined
                  ? idx < current
                    ? 'finish'
                    : idx === current
                      ? 'process'
                      : 'wait'
                  : 'wait')) === 'error'
            "
            name="x"
            :size="15"
          />
          <span v-else-if="numbered" class="lu-step-num">{{
            idx < 9 ? `0${idx + 1}` : idx + 1
          }}</span>
          <span v-else class="lu-step-bullet" />
        </span>
        <span v-if="idx < items.length - 1" class="lu-step-line" />
      </div>

      <div class="lu-step-body">
        <div class="lu-step-head">
          <span class="lu-step-title">{{ item.title }}</span>
          <span v-if="item.badge" class="lu-step-badge">{{ item.badge }}</span>
        </div>
        <p v-if="item.description" class="lu-step-desc">{{ item.description }}</p>
      </div>
    </li>
  </ol>
</template>
