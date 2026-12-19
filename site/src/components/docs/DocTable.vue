<script setup lang="ts">
const { headers = [], rows = [] } = defineProps<{
  headers: string[]
  rows: string[][]
}>()
</script>

<template>
  <div class="doc-scroll overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
    <table class="doc-table w-full min-w-[600px] text-left text-sm border-collapse">
      <thead class="bg-muted/55 border-b border-border text-muted-foreground">
        <tr>
          <th
            v-for="header in headers"
            class="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap"
          >
            {{ header }}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border/80">
        <tr v-for="row in rows" class="doc-table-row">
          <td
            v-for="cell in row"
            class="doc-cell px-4 py-3.5 text-card-foreground/90 leading-6 align-top"
            v-html="cell"
          ></td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.doc-table .doc-cell:first-child {
  font-weight: 600;
  color: hsl(var(--foreground));
  min-width: 12.5rem;
}

.doc-table-row {
  transition: background-color 0.12s ease;

  &:nth-child(even) {
    background-color: hsl(var(--muted) / 0.22);
  }

  &:hover {
    background-color: hsl(var(--primary-soft) / 0.35);
  }
}
</style>
