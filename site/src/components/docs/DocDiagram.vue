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
  <figure class="doc-diagram-frame">
    <ArchitectureDiagrams v-if="isArchitecture" :id="id" />
    <WorkflowDiagrams v-else :id="id" />
  </figure>
</template>

<style scoped>
.doc-diagram-frame {
  margin: 0;
  border-radius: calc(var(--ui-radius, 6px) + 6px);
  border: 1px solid var(--ui-border, #d0d0d5);
  background-color: var(--ui-white, #ffffff);
  overflow: hidden;
  box-shadow: var(--ui-shadow-sm);
}
</style>
