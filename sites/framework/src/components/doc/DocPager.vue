<script setup lang="ts">
const {
  prevTitle = '',
  prevHref = '',
  nextTitle = '',
  nextHref = '',
  prevLabel = 'Previous',
  nextLabel = 'Next',
  ariaLabel = 'Pagination',
} = defineProps<{
  prevTitle?: string
  prevHref?: string
  nextTitle?: string
  nextHref?: string
  prevLabel?: string
  nextLabel?: string
  ariaLabel?: string
}>()
</script>

<template>
  <nav v-if="prevHref || nextHref" class="fw-pager" :aria-label="ariaLabel">
    <a v-if="prevHref" :href="prevHref" class="fw-pager-link">
      <span class="fw-pager-k">
        <svg class="fw-svg" width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 12H5m6 6-6-6 6-6" />
        </svg>
        <span>{{ prevLabel }}</span>
      </span>
      <span class="fw-pager-v">{{ prevTitle }}</span>
    </a>
    <a v-if="nextHref" :href="nextHref" class="fw-pager-link is-next" data-prerender="eager">
      <span class="fw-pager-k">
        <span>{{ nextLabel }}</span>
        <svg class="fw-svg" width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14m-6-6 6 6-6 6" />
        </svg>
      </span>
      <span class="fw-pager-v">{{ nextTitle }}</span>
    </a>
  </nav>
</template>
