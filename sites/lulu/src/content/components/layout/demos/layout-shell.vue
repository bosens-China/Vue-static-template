<script setup lang="ts">
import LuLayout from '@vue-static-template/lulu/LuLayout.vue'
import LuScrollbar from '@vue-static-template/lulu/LuScrollbar.vue'

const navItems = ['概览面板', '组件目录', '设计令牌', '主题定制', '构建审计', '更新日志']
</script>

<template>
  <div class="layout-demo-frame">
    <LuLayout sider-width="180px" :sticky-header="false" :sticky-sider="false">
      <template #header>
        <div class="ld-header">
          <strong>Console Header</strong>
          <span class="ld-muted">顶部栏</span>
        </div>
      </template>

      <template #sider>
        <LuScrollbar height="168px" size="thin">
          <div class="ld-sider-list">
            <span
              v-for="(item, idx) in navItems"
              class="ld-nav-item"
              :class="idx === 1 ? 'ld-nav-item--active' : undefined"
            >
              {{ item }}
            </span>
          </div>
        </LuScrollbar>
      </template>

      <div class="ld-main">
        <div class="ld-main-title">主体内容区域（Main）</div>
        <p class="ld-muted">
          自动占据剩余宽度；窄屏（≤ 960px）自动切换为上下堆叠结构，无需手写媒体查询。
        </p>
      </div>

      <template #footer>
        <div class="ld-footer">Footer · LuLu Edge Layout</div>
      </template>
    </LuLayout>
  </div>
</template>

<style scoped>
.layout-demo-frame {
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: calc(var(--ui-radius, 4px) + 2px);
  overflow: hidden;
}

.ld-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  font-size: 13.5px;
  color: var(--ui-heading, #1e2433);
}

.ld-sider-list {
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ld-nav-item {
  padding: 6px 10px;
  border-radius: var(--ui-radius, 4px);
  font-size: 12.5px;
  color: var(--ui-dark, #4c5161);
}

.ld-nav-item--active {
  background-color: var(--ui-list-selected, #e0f0ff);
  color: var(--ui-blue, #2a80eb);
  font-weight: 600;
}

.ld-main {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ld-main-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-heading, #1e2433);
}

.ld-muted {
  margin: 0;
  font-size: 12.5px;
  color: var(--ui-gray, #767f90);
}

.ld-footer {
  padding: 10px 16px;
  font-size: 12px;
  color: var(--ui-gray, #767f90);
}
</style>
