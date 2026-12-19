<script setup lang="ts">
import type { DocDiagramId } from '@/data/doc-types'
import ArchitectureDiagrams from './diagrams/ArchitectureDiagrams.vue'
import WorkflowDiagrams from './diagrams/WorkflowDiagrams.vue'

const { id } = defineProps<{
  id: DocDiagramId
}>()

const isArchitecture =
  id === 'package-layers' ||
  id === 'compile-pipeline' ||
  id === 'layout-a-tree' ||
  id === 'runtime-adapters'
</script>

<template>
  <figure
    class="doc-diagram-frame rounded-2xl border border-border bg-card overflow-hidden m-0 shadow-sm"
  >
    <ArchitectureDiagrams v-if="isArchitecture" :id="id" />
    <WorkflowDiagrams v-else :id="id" />
  </figure>
</template>
