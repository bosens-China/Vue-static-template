<script setup lang="ts">
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import ImportBar from './ImportBar.vue'
import type { ComponentMeta } from '@/data/types.js'

const { doc, categoryLabel } = defineProps<{
  doc: ComponentMeta
  categoryLabel: string
}>()
</script>

<template>
  <header class="lulu-doc-header">
    <div class="lulu-doc-meta-row">
      <p class="lulu-doc-eyebrow">{{ categoryLabel || doc.category }}</p>
      <LuTag :variant="doc.isZeroJs ? 'success' : 'primary'" size="sm">
        {{ doc.tier }}
      </LuTag>
      <LuTag
        v-for="alias in doc.aliases"
        :key="alias"
        variant="default"
        appearance="outline"
        size="sm"
      >
        {{ alias }}
      </LuTag>
    </div>

    <h1 class="lulu-doc-h1">
      <span>{{ doc.name }}</span>
      <span class="lulu-doc-title-sub">{{ doc.title }}</span>
    </h1>
    <p class="lulu-doc-lead">{{ doc.summary }}</p>
    <ImportBar :name="doc.name" :import-path="doc.importPath" />
  </header>
</template>
