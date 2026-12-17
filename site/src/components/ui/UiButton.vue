<script setup lang="ts">
const {
  variant = 'default',
  size = 'md',
  href = '',
  type = 'button',
} = defineProps<{
  variant?: 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive'
  size?: 'sm' | 'md' | 'lg' | 'icon'
  href?: string
  type?: 'button' | 'submit' | 'reset'
}>()

const variantClasses: Record<string, string> = {
  default: 'bg-primary text-primary-foreground shadow-sm hover:opacity-90',
  secondary: 'bg-secondary text-secondary-foreground hover:opacity-85',
  outline:
    'border border-input bg-background text-foreground hover:bg-accent hover:text-accent-foreground',
  ghost: 'bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground',
  destructive: 'bg-destructive text-destructive-foreground shadow-sm hover:opacity-90',
}

const sizeClasses: Record<string, string> = {
  sm: 'h-8 px-3 text-xs rounded-md',
  md: 'h-9 px-4 text-sm rounded-md',
  lg: 'h-10 px-6 text-sm rounded-lg',
  icon: 'h-9 w-9 p-0 rounded-lg',
}

const btnClass = `ui-btn inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap cursor-pointer no-underline ${variantClasses[variant] ?? variantClasses.default} ${sizeClasses[size] ?? sizeClasses.md}`
</script>

<template>
  <a v-if="href" :href="href" :class="btnClass">
    <slot />
  </a>
  <button v-else :type="type" :class="btnClass">
    <slot />
  </button>
</template>

<style scoped>
.ui-btn {
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    opacity 0.15s ease,
    border-color 0.15s ease;

  &[hidden] {
    display: none;
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid hsl(var(--ring));
    outline-offset: 2px;
  }
}
</style>
