<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuTab from '@vue-static-template/lulu/LuTab.vue'

const activeTab = ref('overview')

const items = [
  { key: 'overview', label: '编译原理' },
  { key: 'bundle', label: '按需体积' },
  { key: 'theme', label: '双主题机制' },
  { key: 'slots', label: '动态插槽' },
  { key: 'vmodel', label: '双向绑定' },
  { key: 'a11y', label: '键盘无障碍' },
  { key: 'legacy', label: '旧版兼容（禁用）', disabled: true },
]

function jumpToVmodel() {
  activeTab.value = activeTab.value === 'vmodel' ? 'overview' : 'vmodel'
}
</script>

<template>
  <LuSpace direction="vertical" size="md">
    <LuSpace size="sm" align="center">
      <LuButton size="sm" @click="jumpToVmodel">父级切换至「双向绑定 / 编译原理」</LuButton>
      <span class="demo-tab-status">当前 key：<strong>{{ activeTab }}</strong></span>
    </LuSpace>

    <LuTab v-model="activeTab" :items="items" variant="line">
      <template #overview
        ><p class="demo-copy">静态模板直接编译为原生 HTML，零 VDOM 差量开销。</p></template
      >
      <template #bundle
        ><p class="demo-copy">按需导入单个组件时，未引用组件 0 字节进入构建产物。</p></template
      >
      <template #theme
        ><p class="demo-copy">
          全部样式通过 --ui-* CSS 变量驱动，Light / Dark 瞬时切换。
        </p></template
      >
      <template #slots
        ><p class="demo-copy">
          基于静态 &lt;slot :name="item.key"&gt;，支持任意数量页签并兼容 #panel1..N 写法。
        </p></template
      >
      <template #vmodel
        ><p class="demo-copy">
          支持标准 Vue 3 v-model，父级修改 ref 时自动同步激活页签与面板。
        </p></template
      >
      <template #a11y
        ><p class="demo-copy">
          支持方向键、Home / End 快捷键循环聚焦，并自动跳过禁用页签。
        </p></template
      >
    </LuTab>
  </LuSpace>
</template>

<style scoped>
.demo-copy {
  margin: 0;
  font-size: 14px;
  line-height: 1.65;
  color: var(--ui-dark, #4c5161);
}
.demo-tab-status {
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}
.demo-tab-status strong {
  font-family: var(--ui-font-mono, monospace);
  color: var(--ui-blue, #2a80eb);
}
</style>
