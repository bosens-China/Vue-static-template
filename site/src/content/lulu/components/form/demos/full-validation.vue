<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuForm from '@vue-static-template/lulu/LuForm.vue'
import LuFormItem from '@vue-static-template/lulu/LuFormItem.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'
import LuCheckbox from '@vue-static-template/lulu/LuCheckbox.vue'
import { useLightTip } from '@vue-static-template/lulu/composables/useLightTip'
import type { LuFormRules } from '@vue-static-template/lulu/types'

const tip = useLightTip()
const formStatus = ref(
  '请尝试直接提交、输入 admin（异步查重）或非法格式后失焦，观察行内提示与顶部 ErrorTip。',
)

const rules = ref<LuFormRules>({
  username: [
    { required: true, message: '请输入管理员用户名' },
    { min: 3, max: 16, message: '用户名长度需在 3–16 个字符之间' },
    { pattern: /^[a-z0-9-]+$/, message: '仅支持小写字母、数字与短横线' },
    {
      trigger: 'blur',
      validator: async (val) => {
        await new Promise((resolve) => setTimeout(resolve, 180))
        return val === 'admin' ? '用户名 admin 已被占用，请更换' : ''
      },
    },
  ],
  email: [
    { required: true, message: '请输入管理员邮箱' },
    { type: 'email', message: '请输入有效的邮箱地址' },
  ],
  password: [
    { required: true, message: '请输入登录密码' },
    { min: 6, message: '登录密码至少 6 位' },
    { pattern: /^(?=.*[a-zA-Z])(?=.*\d).+$/, message: '密码需同时包含字母与数字' },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入登录密码' },
    { matchField: 'password', matchMessage: '两次输入的密码不一致' },
  ],
  features: [{ minChecked: 2, message: '请至少选择 2 项启用特性' }],
  agree: [{ required: true, message: '请先阅读并同意零 VDOM 发布规范' }],
})

function onFormValid() {
  formStatus.value = '全部字段校验通过，已成功触发 @validSubmit 回调。'
  tip.success('表单校验通过，数据已提交')
}

function onFormInvalid(firstMsg: string) {
  formStatus.value = '校验未通过：' + firstMsg
  tip.error(firstMsg)
}

function onFormReset() {
  formStatus.value = '表单已重置，校验状态已清空。'
}
</script>

<template>
  <div class="demo-narrow">
    <LuForm
      :rules="rules"
      validate-on="blur"
      submit-text="校验并提交"
      @valid-submit="onFormValid"
      @invalid-submit="onFormInvalid"
      @reset="onFormReset"
    >
      <LuFormItem
        name="username"
        label="用户名"
        :required="true"
        hint="失焦触发异步查重（输入 admin 可模拟占用）"
      >
        <LuInput name="username" placeholder="例如：lulu-dev" autocomplete="username" />
      </LuFormItem>

      <LuFormItem name="email" label="管理员邮箱" :required="true">
        <LuInput name="email" type="email" placeholder="dev@lulu.ui" autocomplete="email" />
      </LuFormItem>

      <LuFormItem
        name="password"
        label="登录密码"
        :required="true"
        hint="至少 6 位，需同时包含字母与数字"
      >
        <LuInput
          name="password"
          type="password"
          placeholder="至少 6 位"
          autocomplete="new-password"
        />
      </LuFormItem>

      <LuFormItem name="confirmPassword" label="确认密码" :required="true">
        <LuInput
          name="confirmPassword"
          type="password"
          placeholder="再次输入密码"
          autocomplete="new-password"
        />
      </LuFormItem>

      <LuFormItem name="features" label="启用特性（至少勾选 2 项）" :required="true">
        <div class="demo-row">
          <LuCheckbox name="features" value="dark" label="暗色主题" />
          <LuCheckbox name="features" value="storybook" label="Storybook 11" />
          <LuCheckbox name="features" value="ts" label="TypeScript 严格校验" />
        </div>
      </LuFormItem>

      <LuFormItem name="agree">
        <LuCheckbox name="agree" label="我已阅读并同意零 VDOM 发布规范" />
      </LuFormItem>
    </LuForm>
    <p class="form-status-note">{{ formStatus }}</p>
  </div>
</template>

<style scoped>
.demo-narrow {
  max-width: 520px;
}
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  padding-top: 2px;
}
.form-status-note {
  margin: 14px 0 0;
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}
</style>
