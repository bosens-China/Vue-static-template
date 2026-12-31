<script setup lang="ts">
import type { ResolvedEditorialTable } from './table-mode'

const { table } = defineProps<{
  table: ResolvedEditorialTable
}>()
</script>

<template>
  <div class="fw-table-wrap">
    <table class="fw-table" :class="table.hasTypeCol ? 'is-param-table' : undefined">
      <thead>
        <tr>
          <th
            v-for="(header, colIdx) in table.headers"
            :key="colIdx"
            :class="
              colIdx === 0
                ? 'is-col-name'
                : colIdx === 1 && table.hasTypeCol
                  ? 'is-col-type'
                  : undefined
            "
          >
            {{ header }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, rowIdx) in table.rows" :key="rowIdx">
          <td
            v-for="(cell, colIdx) in row"
            :key="colIdx"
            :data-label="table.headers[colIdx]"
            :class="
              colIdx === 0
                ? 'is-col-name'
                : colIdx === 1 && table.hasTypeCol
                  ? 'is-col-type'
                  : undefined
            "
            v-html="cell"
          ></td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
