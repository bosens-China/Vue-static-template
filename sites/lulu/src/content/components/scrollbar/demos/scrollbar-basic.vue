<script setup lang="ts">
import LuScrollbar from '@vue-static-template/lulu/LuScrollbar.vue'

const rows = Array.from({ length: 12 }, (_, idx) => ({
  id: idx + 1,
  title: `构建产物体积审计记录 #${String(idx + 1).padStart(2, '0')}`,
  detail: idx % 2 === 0 ? '零运行时纯静态输出' : '按需拆分独立模块',
}))
</script>

<template>
  <div class="sb-grid">
    <div class="sb-card">
      <div class="sb-head">悬停显色（默认 thin）</div>
      <LuScrollbar height="200px" size="thin">
        <div class="sb-list">
          <div v-for="row in rows" class="sb-row">
            <span class="sb-title">{{ row.title }}</span>
            <span class="sb-sub">{{ row.detail }}</span>
          </div>
        </div>
      </LuScrollbar>
    </div>

    <div class="sb-card">
      <div class="sb-head">常驻显示（always + md）</div>
      <LuScrollbar height="200px" size="md" :always="true">
        <div class="sb-list">
          <div v-for="row in rows" class="sb-row">
            <span class="sb-title">{{ row.title }}</span>
            <span class="sb-sub">{{ row.detail }}</span>
          </div>
        </div>
      </LuScrollbar>
    </div>
  </div>
</template>

<style scoped>
.sb-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.sb-card {
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: calc(var(--ui-radius, 4px) + 2px);
  background-color: var(--ui-white, #ffffff);
  overflow: hidden;
}

.sb-head {
  padding: 10px 14px;
  border-bottom: 1px solid var(--ui-light-border, #ededef);
  background-color: var(--ui-light, #f7f9fa);
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-heading, #1e2433);
}

.sb-list {
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sb-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--ui-radius, 4px);
  font-size: 13px;
  color: var(--ui-dark, #4c5161);
}

.sb-row:hover {
  background-color: var(--ui-list-hover, #f0f7ff);
}

.sb-title {
  font-weight: 500;
  color: var(--ui-heading, #1e2433);
}

.sb-sub {
  font-size: 12px;
  color: var(--ui-gray, #767f90);
  white-space: nowrap;
}

@media (max-width: 720px) {
  .sb-grid {
    grid-template-columns: 1fr;
  }
}
</style>
