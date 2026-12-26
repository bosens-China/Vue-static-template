<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuDrawer from '@vue-static-template/lulu/LuDrawer.vue'
import { useLightTip } from '@vue-static-template/lulu/composables/useLightTip'

const tip = useLightTip()
const controlledOpen = ref(false)

function openControlled() {
  controlledOpen.value = true
}

function onConfirm() {
  tip.success('已确认执行抽屉配置')
}
</script>

<template>
  <div class="demo-row">
    <LuDrawer
      title="构建配置检查"
      description="核对本次静态站发布参数"
      placement="right"
      size="md"
      :show-footer="true"
      trigger-label="打开右侧抽屉"
      trigger-variant="primary"
      trigger-icon="panel-right"
      @confirm="onConfirm"
    >
      <p class="demo-copy">
        基于原生 &lt;dialog&gt; 实现，天然具备 Focus Trap、Esc 退出与背景磨砂遮罩。
      </p>
    </LuDrawer>

    <LuDrawer
      title="站点导航目录"
      placement="left"
      size="sm"
      trigger-label="左侧导航抽屉"
      trigger-icon="menu"
    >
      <p class="demo-copy">适合移动端菜单或复杂表单的筛选侧栏。</p>
    </LuDrawer>

    <LuButton variant="ghost" @click="openControlled">受控打开（v-model:open）</LuButton>

    <LuDrawer
      v-model:open="controlledOpen"
      :show-trigger="false"
      title="受控详情抽屉"
      description="隐藏内置触发器，由外部状态控制展开"
      placement="right"
      size="sm"
      :show-footer="true"
      @confirm="onConfirm"
    >
      <p class="demo-copy">
        通过 v-model:open 与 :show-trigger="false"，多个触发入口可共享同一个抽屉实例。
      </p>
    </LuDrawer>
  </div>
</template>

<style scoped>
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.demo-copy {
  margin: 0;
  font-size: 14px;
  line-height: 1.65;
  color: var(--ui-dark, #4c5161);
}
</style>
