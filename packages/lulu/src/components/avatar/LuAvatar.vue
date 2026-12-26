<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'
import {
  getAvatarFontSize,
  getAvatarInitials,
  getAvatarMaxChars,
} from '../../../dist/utils/display.js'

const {
  src = '',
  alt = '',
  name = '',
  icon,
  size = 'md',
  shape = 'circle',
  variant = 'default',
  status,
} = defineProps<{
  src?: string
  alt?: string
  name?: string
  icon?: LuIconName
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number
  shape?: 'circle' | 'square'
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'danger'
  status?: 'online' | 'busy' | 'away' | 'offline'
}>()

defineSlots<{
  default?: () => unknown
}>()

const SIZE_MAP: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', number> = {
  xs: 24,
  sm: 30,
  md: 38,
  lg: 46,
  xl: 58,
}

const STATUS_LABEL_MAP: Record<'online' | 'busy' | 'away' | 'offline', string> = {
  online: '在线',
  busy: '忙碌',
  away: '离开',
  offline: '离线',
}
</script>

<template>
  <span
    class="lu-avatar"
    :class="[`lu-avatar--${shape}`, `lu-avatar--${variant}`]"
    :style="`--_avatar-size: ${typeof size === 'number' ? size : SIZE_MAP[size]}px; --_avatar-font: ${getAvatarFontSize(typeof size === 'number' ? size : SIZE_MAP[size])}px`"
    :role="src ? undefined : 'img'"
    :aria-label="
      src
        ? undefined
        : status
          ? `${alt || name || '用户头像'}（${STATUS_LABEL_MAP[status]}）`
          : alt || name || '用户头像'
    "
  >
    <img
      v-if="src"
      class="lu-avatar-img"
      :src="src"
      :alt="
        status
          ? `${alt || name || '用户头像'}（${STATUS_LABEL_MAP[status]}）`
          : alt || name || '用户头像'
      "
      referrerpolicy="no-referrer"
    />
    <span v-else class="lu-avatar-fallback">
      <slot>
        <LuIcon
          v-if="icon"
          :name="icon"
          :size="
            Math.max(12, Math.round((typeof size === 'number' ? size : SIZE_MAP[size]) * 0.48))
          "
        />
        <span
          v-else-if="getAvatarInitials(name)"
          class="lu-avatar-initials"
          :class="
            getAvatarMaxChars(typeof size === 'number' ? size : SIZE_MAP[size]) === 1
              ? 'lu-avatar-initials--compact'
              : undefined
          "
          >{{
            getAvatarInitials(
              name,
              getAvatarMaxChars(typeof size === 'number' ? size : SIZE_MAP[size]),
            )
          }}</span
        >
        <LuIcon
          v-else
          name="user"
          :size="
            Math.max(12, Math.round((typeof size === 'number' ? size : SIZE_MAP[size]) * 0.48))
          "
        />
      </slot>
    </span>
    <span
      v-if="status"
      class="lu-avatar-status"
      :class="`lu-avatar-status--${status}`"
      :title="STATUS_LABEL_MAP[status]"
      aria-hidden="true"
    ></span>
  </span>
</template>

<style scoped>
.lu-avatar {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--_avatar-size, 38px);
  height: var(--_avatar-size, 38px);
  flex-shrink: 0;
  border-radius: var(--lu-avatar-radius, 50%);
  border: 1px solid var(--ui-border, #d0d0d5);
  background-color: var(--ui-light, #f7f9fa);
  color: var(--ui-heading, #1e2433);
  font-size: var(--_avatar-font, 13px);
  font-weight: 600;
  line-height: 1;
  vertical-align: middle;
  user-select: none;
}

.lu-avatar--square {
  border-radius: var(--lu-avatar-radius, calc(var(--ui-radius, 4px) + 2px));
}

.lu-avatar--primary {
  border-color: color-mix(in srgb, var(--ui-blue, #2a80eb) 28%, transparent);
  background-color: color-mix(in srgb, var(--ui-blue, #2a80eb) 14%, var(--ui-white, #ffffff));
  color: var(--ui-blue, #2a80eb);
}

.lu-avatar--success {
  border-color: color-mix(in srgb, var(--ui-green, #1cad70) 28%, transparent);
  background-color: color-mix(in srgb, var(--ui-green, #1cad70) 14%, var(--ui-white, #ffffff));
  color: var(--ui-green, #1cad70);
}

.lu-avatar--warning {
  border-color: color-mix(in srgb, var(--ui-orange, #f59b00) 32%, transparent);
  background-color: color-mix(in srgb, var(--ui-orange, #f59b00) 16%, var(--ui-white, #ffffff));
  color: var(--ui-orange, #f59b00);
}

.lu-avatar--danger {
  border-color: color-mix(in srgb, var(--ui-red, #eb4646) 28%, transparent);
  background-color: color-mix(in srgb, var(--ui-red, #eb4646) 14%, var(--ui-white, #ffffff));
  color: var(--ui-red, #eb4646);
}

.lu-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: inherit;
  display: block;
}

.lu-avatar-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  overflow: hidden;
}

.lu-avatar-initials {
  max-width: 100%;
  white-space: nowrap;
  letter-spacing: 0.02em;
  text-align: center;
}

.lu-avatar-initials--compact {
  letter-spacing: 0;
}

.lu-avatar-status {
  position: absolute;
  right: -1px;
  bottom: -1px;
  width: max(8px, calc(var(--_avatar-size, 38px) * 0.25));
  height: max(8px, calc(var(--_avatar-size, 38px) * 0.25));
  border-radius: 50%;
  border: 2px solid var(--ui-page-bg, #ffffff);
  background-color: var(--ui-gray, #767f90);
}

.lu-avatar-status--online {
  background-color: var(--ui-green, #1cad70);
}

.lu-avatar-status--busy {
  background-color: var(--ui-red, #eb4646);
}

.lu-avatar-status--away {
  background-color: var(--ui-orange, #f59b00);
}

.lu-avatar-status--offline {
  background-color: var(--ui-gray, #767f90);
}
</style>
