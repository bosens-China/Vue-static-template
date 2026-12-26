<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import LuForm from '@vue-static-template/lulu/LuForm.vue'
import LuFormItem from '@vue-static-template/lulu/LuFormItem.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'
import LuSelect from '@vue-static-template/lulu/LuSelect.vue'
import LuTextarea from '@vue-static-template/lulu/LuTextarea.vue'
import LuSegmented from '@vue-static-template/lulu/LuSegmented.vue'
import type { LuFormRules, LuSize } from '@vue-static-template/lulu/types'

const sizeOptions = [
  { value: 'sm', label: 'sm' },
  { value: 'md', label: 'md' },
  { value: 'lg', label: 'lg' },
]

const layoutOptions = [
  { value: 'vertical', label: '纵向' },
  { value: 'horizontal', label: '水平' },
]

const stateOptions = [
  { value: 'enabled', label: '可编辑' },
  { value: 'disabled', label: '已禁用' },
]

const deployRegions = [
  { value: 'shanghai', label: '华东 · 上海' },
  { value: 'beijing', label: '华北 · 北京' },
  { value: 'shenzhen', label: '华南 · 深圳' },
]

const formSize = ref<LuSize>('md')
const formLayout = ref<'vertical' | 'horizontal'>('horizontal')
const formState = ref<'enabled' | 'disabled'>('enabled')
const formDisabled = computed(() => formState.value === 'disabled')
const submitNote = ref(
  '切换尺寸、排布与禁用状态，所有子控件通过 CSS 变量与 fieldset 自动级联响应。',
)

const rules = ref<LuFormRules>({
  slug: [
    { required: true, message: '请填写项目标识' },
    { pattern: /^[a-z0-9-]+$/, message: '仅支持小写字母、数字与短横线' },
  ],
  region: [{ required: true, message: '请选择部署区域' }],
})

function onSizeChange(val: string) {
  if (val === 'sm' || val === 'md' || val === 'lg') {
    formSize.value = val
  }
}

function onLayoutChange(val: string) {
  if (val === 'vertical' || val === 'horizontal') {
    formLayout.value = val
  }
}

function onStateChange(val: string) {
  formState.value = val === 'disabled' ? 'disabled' : 'enabled'
}

function onValidSubmit() {
  submitNote.value = '配置校验通过，已触发 @validSubmit。'
}

function onInvalidSubmit(msg: string) {
  submitNote.value = '校验失败：' + msg
}
</script>

<template>
  <div class="demo-layout-wrap">
    <div class="demo-toolbar">
      <div class="demo-ctrl">
        <span class="demo-ctrl-label">尺寸</span>
        <LuSegmented
          :options="sizeOptions"
          :model-value="formSize"
          size="sm"
          aria-label="表单尺寸"
          @change="onSizeChange"
        />
      </div>
      <div class="demo-ctrl">
        <span class="demo-ctrl-label">排布</span>
        <LuSegmented
          :options="layoutOptions"
          :model-value="formLayout"
          size="sm"
          aria-label="表单排布"
          @change="onLayoutChange"
        />
      </div>
      <div class="demo-ctrl">
        <span class="demo-ctrl-label">状态</span>
        <LuSegmented
          :options="stateOptions"
          :model-value="formState"
          size="sm"
          aria-label="表单状态"
          @change="onStateChange"
        />
      </div>
    </div>

    <LuForm
      :size="formSize"
      :layout="formLayout"
      label-width="104px"
      :disabled="formDisabled"
      :rules="rules"
      submit-text="保存配置"
      @valid-submit="onValidSubmit"
      @invalid-submit="onInvalidSubmit"
    >
      <LuFormItem name="slug" label="项目标识" :required="true" hint="仅支持小写字母、数字与短横线">
        <LuInput name="slug" placeholder="例如：lulu-docs" />
      </LuFormItem>

      <LuFormItem name="region" label="部署区域" :required="true">
        <LuSelect name="region" :options="deployRegions" value="shanghai" />
      </LuFormItem>

      <LuFormItem name="outDir" label="产物目录" hint="窄屏（<= 640px）自动回退为纵向排布">
        <LuInput name="outDir" value="dist" />
      </LuFormItem>

      <LuFormItem name="remark" label="备注说明">
        <LuTextarea name="remark" :rows="2" placeholder="可选：记录部署环境或灰度说明" />
      </LuFormItem>
    </LuForm>

    <p class="demo-layout-note">{{ submitNote }}</p>
  </div>
</template>

<style scoped>
.demo-layout-wrap {
  max-width: 560px;
}

.demo-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 18px;
  padding: 12px 14px;
  margin-bottom: 18px;
  border: 1px solid var(--ui-light-border, #ededef);
  border-radius: calc(var(--ui-radius, 4px) + 2px);
  background-color: var(--ui-light, #f7f9fa);
}

.demo-ctrl {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.demo-ctrl-label {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ui-gray, #767f90);
}

.demo-layout-note {
  margin: 12px 0 0;
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}
</style>
