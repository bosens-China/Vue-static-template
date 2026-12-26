---
name: LuForm
slug: lu-form
title: 表单与校验
category: 表单
order: 17
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuForm.vue'
usageCode: '<LuForm :rules="rules" @valid-submit="onSubmit"><LuFormItem name="email" label="邮箱" :required="true"><LuInput name="email" type="email" /></LuFormItem></LuForm>'
summary: '统一表单体系：LuForm 内置 async-validator 规则引擎与 Standard Schema 校验，配合 0 B JS 的 LuFormItem 与原子控件完成布局、级联尺寸与报错挂载。'
---

推荐的唯一表单编写范式是 **`<LuForm>` + `<LuFormItem>` + 原子控件（`LuInput` / `LuSelect` / `LuTextarea` / `LuCheckbox` / `LuRadio`）**。`LuForm` 负责基于 `async-validator` 的声明式 `:rules`、可选 `:schema`（Zod v4 / Valibot / ArkType）以及原生 HTML5 约束回退校验；`LuFormItem` 作为纯静态 **0 B JS** 字段容器（仍独立导出 `@vue-static-template/lulu/LuFormItem.vue`）统一管理标签、必填星号、提示与错误挂载位。

## 代码演示

:::demo full-validation
title: AntD 风格 `:rules` 完整校验（含异步查重与跨字段比对）
description: 使用 `async-validator` 驱动 `:rules`（内置中文默认提示），演示失焦异步查重、邮箱校验、密码一致性、复选组 `minChecked` 与单选协议确认。
:::

:::demo form-layout-size
title: 级联尺寸、排布与一键禁用（`size` / `layout` / `labelWidth` / `disabled`）
description: 通过 CSS 变量与原生 `<fieldset disabled>` 将尺寸、水平/纵向排布和禁用态级联到表单内全部子控件与默认操作按钮。
:::

## 结合 Standard Schema（Zod / Valibot / ArkType）

除内置 `:rules` 外，`LuForm` 还提供零额外依赖的 `LuStandardSchema`（Standard Schema v1）接口。传入 `:schema` 即可直接复用现有校验库，与 `:rules` 并存时规则校验优先，规则通过后再执行 schema 校验（异步结果内置过期竞态保护）：

```vue
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import * as v from 'valibot'
import LuForm from '@vue-static-template/lulu/LuForm.vue'
import LuFormItem from '@vue-static-template/lulu/LuFormItem.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'

// 含函数或正则的 rules / schema 请用 ref() 声明，以在运行时完整传给 LuForm
const loginSchema = ref(
  v.object({
    email: v.pipe(v.string(), v.nonEmpty('请输入邮箱'), v.email('邮箱格式不正确')),
    port: v.pipe(v.string(), v.transform(Number), v.minValue(1024, '端口需 >= 1024')),
  }),
)

function onSubmit(values: Record<string, unknown>) {
  console.log('校验通过：', values)
}
</script>

<template>
  <LuForm :schema="loginSchema" @valid-submit="onSubmit">
    <LuFormItem name="email" label="邮箱" :required="true">
      <LuInput name="email" type="email" />
    </LuFormItem>
    <LuFormItem name="port" label="端口">
      <LuInput name="port" type="number" value="3000" />
    </LuFormItem>
  </LuForm>
</template>
```

> 表单收集到的原始值均为字符串（单个复选框为布尔值，复选组为 `string[]`），数字字段在 schema 中建议通过 `transform(Number)` 显式转换。若存在无字段路径的全局 issue，会挂载至 `errors._form`。

## `LuFormRule` 规则字段说明

引入类型 `import type { LuFormRules, LuFormRule, LuStandardSchema } from '@vue-static-template/lulu/types'`。单个字段可配置单条规则或规则数组：

- **基础校验**：`required`、`message`、`whitespace`、`enum`、`pattern`、`transform`
- **类型与区间**：`type`（`'string' | 'number' | 'integer' | 'float' | 'boolean' | 'array' | 'regexp' | 'email' | 'url' | 'hex' | 'enum' | 'pattern' | 'any'`，数值型自动转换字符串输入）、`min`、`max`、`len`
- **常用语法糖**：`matchField` / `matchMessage`（跨字段比对，如确认密码）、`minChecked` / `maxChecked`（复选组勾选数量）
- **触发时机**：`trigger?: 'blur' | 'input' | 'submit'`（提交时始终校验全部规则；未指定时跟随 `validateOn`）
- **自定义校验**：`validator: (value, allValues, rule) => string | boolean | void | Error | Promise<...>`（返回非空字符串或抛出 Error 即为失败文案；返回 `false` 使用 `rule.message`）
- **原生回退**：未在 `:rules` 中声明的字段会自动回退读取控件的 `required`、`type="email|url|number"`、`minlength`、`maxlength`、`min`、`max`、`pattern` 与 `LuFormItem` 的 `data-lu-required`

## LuForm Props

| 名称          | 类型                            | 默认值       | 说明                                                                                   |
| :------------ | :------------------------------ | :----------- | :------------------------------------------------------------------------------------- |
| `validateOn`  | `'blur' \| 'input' \| 'submit'` | `'blur'`     | 默认实时校验触发时机                                                                   |
| `rules`       | `LuFormRules`                   | `undefined`  | 基于 `async-validator` 的 AntD 风格字段校验规则映射（内置中文默认文案）                |
| `schema`      | `LuStandardSchema`              | `undefined`  | 可选 Standard Schema 对象（Zod v4 / `zod/mini` / Valibot / ArkType）                   |
| `size`        | `'sm' \| 'md' \| 'lg'`          | `undefined`  | 通过 CSS 变量级联缩放内部所有控件与默认操作按钮（未设置时继承外层 `LuConfigProvider`） |
| `layout`      | `'vertical' \| 'horizontal'`    | `'vertical'` | 级联控制子 `LuFormItem` 排布方式（`<= 640px` 自动回退纵向）                            |
| `labelWidth`  | `string`                        | `''`         | 水平排布时级联写入 `--lu-form-item-label-width`                                        |
| `disabled`    | `boolean`                       | `false`      | 通过原生 `<fieldset disabled>` 一键禁用表单内全部控件与默认提交/重置按钮               |
| `submitText`  | `string`                        | `'提交表单'` | 默认底栏提交按钮文案                                                                   |
| `resetText`   | `string`                        | `'重置'`     | 默认底栏重置按钮文案                                                                   |
| `showReset`   | `boolean`                       | `true`       | 是否在默认底栏显示重置按钮                                                             |
| `showActions` | `boolean`                       | `true`       | 是否渲染底部操作区                                                                     |
| `showSummary` | `boolean`                       | `true`       | 校验失败时是否在顶部显示 ErrorTip 汇总                                                 |

## LuForm Events

| 事件名           | 参数                                                        | 说明                                           |
| :--------------- | :---------------------------------------------------------- | :--------------------------------------------- |
| `@validSubmit`   | `(values: Record<string, FormFieldValue>) => void`          | 全部字段校验通过并提交时触发                   |
| `@invalidSubmit` | `(message: string, errors: Record<string, string>) => void` | 存在校验错误时触发，返回首条摘要与字段错误映射 |
| `@reset`         | `() => void`                                                | 表单重置并清空校验状态后触发                   |

## LuForm Slots

| 插槽名     | 说明                                                   |
| :--------- | :----------------------------------------------------- |
| `#default` | 表单字段与分组内容区                                   |
| `#actions` | 自定义底部操作区（默认内置 `LuButton` 提交与重置按钮） |

## LuFormItem Props

> 独立子路径导出：`@vue-static-template/lulu/LuFormItem.vue`（纯静态 **0 B JS**，不引入 `async-validator`）。

| 名称         | 类型                         | 默认值       | 说明                                                                                                 |
| :----------- | :--------------------------- | :----------- | :--------------------------------------------------------------------------------------------------- |
| `name`       | `string`                     | `''`         | 对应表单字段名，渲染 `data-lu-field` 供 `LuForm` 精确挂载行内错误并隐藏重复静态提示                  |
| `label`      | `string`                     | `''`         | 字段标签文本（同步写入 `data-lu-label` 作为校验错误中的字段显示名）                                  |
| `forId`      | `string`                     | `''`         | 关联输入控件的 `id`，点击标签时自动聚焦                                                              |
| `required`   | `boolean`                    | `false`      | 是否显示必填星号标记（同步写入 `data-lu-required`）                                                  |
| `hint`       | `string`                     | `''`         | 控件下方的辅助说明文案                                                                               |
| `error`      | `string`                     | `''`         | 静态校验错误文案（存在时优先于 `hint` 展示并高亮子控件边框；受 `LuForm` 动态报错接管时自动避免重复） |
| `layout`     | `'vertical' \| 'horizontal'` | `'vertical'` | 标签与控件的排布方式                                                                                 |
| `labelWidth` | `string`                     | `''`         | 水平排布时的标签列宽度，未设置时继承 `--lu-form-item-label-width`（默认 `112px`）                    |

## LuFormItem Slots

| 插槽名     | 说明                         |
| :--------- | :--------------------------- |
| `#default` | 表单控件内容区域             |
| `#label`   | 自定义字段标签内容           |
| `#extra`   | 标签右侧的辅助操作或字数提示 |

## CSS Tokens

| Token                        | 默认值  | 说明                                                                                  |
| :--------------------------- | :------ | :------------------------------------------------------------------------------------ |
| `--lu-form-gap`              | `16px`  | 表单字段与表单区块之间的垂直间距（`size="sm/md/lg"` 时自动设为 `12px / 16px / 20px`） |
| `--lu-form-item-label-width` | `112px` | `layout="horizontal"` 时通过 `labelWidth` 级联给子 `LuFormItem` 的标签列宽度          |
