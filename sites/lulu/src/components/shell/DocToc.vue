<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import { enLuluUi, zhLuluUi } from '@/data/en/ui.js'
import type { TocItem } from '@/data/types.js'

const { toc, markdownHref } = defineProps<{
  toc: readonly TocItem[]
  markdownHref: string
}>()

const page = usePage()
const ui = page.locale === 'en' ? enLuluUi : zhLuluUi
</script>

<template>
  <aside class="lulu-toc" :aria-label="ui.tocTitle">
    <div class="lulu-toc-title">{{ ui.tocTitle }}</div>
    <ul v-if="toc.length > 0" class="lulu-toc-list">
      <li v-for="item in toc" :key="item.id">
        <a
          :href="'#' + item.id"
          class="lulu-toc-link"
          :class="item.level === 3 ? 'is-sub' : undefined"
          :data-toc-id="item.id"
        >
          {{ item.title }}
        </a>
      </li>
    </ul>

    <div class="lulu-toc-utils">
      <a v-if="markdownHref" :href="markdownHref" class="lulu-toc-action" data-no-prerender>
        <LuIcon name="file-text" :size="14" />
        <span>{{ ui.viewMarkdown }}</span>
      </a>
      <button type="button" class="lulu-toc-action" data-scroll-top="true">
        <LuIcon name="arrow-up" :size="14" />
        <span>{{ ui.backToTop }}</span>
      </button>
    </div>
  </aside>
</template>
