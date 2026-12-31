---
name: LuLightTip
slug: lu-light-tip
title: 轻提示
category: 反馈
order: 25
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuLightTip.vue'
usageCode: '<LuLightTip trigger-label="保存成功提示" message="已同步至本地存储" variant="success" />'
summary: '顶部浮动轻量反馈提示，既支持声明式组件触发，也配套导出 useLightTip() 命令式 Composable 供全站复用。'
---

顶部居中浮动的轻量操作反馈。简单按钮反馈可直接使用 `<LuLightTip>`，跨组件或异步回调场景推荐使用命令式 `useLightTip()`。

## 代码演示

:::demo declarative
title: 声明式轻提示与多语义色调
description: 点击按钮触发顶部悬浮提示，2.6 秒自动消失，点击提示条可提前关闭。
:::

:::demo composable
title: useLightTip() 命令式调用
description: 任意业务脚本中调用 tip.success() / tip.error()，无需耦合内置触发按钮。
:::

## Props

| 名称           | 类型                                              | 默认值         | 说明                                     |
| :------------- | :------------------------------------------------ | :------------- | :--------------------------------------- |
| `triggerLabel` | `string`                                          | `'显示轻提示'` | 默认触发按钮文案                         |
| `message`      | `string`                                          | `'操作已完成'` | 轻提示正文内容                           |
| `variant`      | `'default' \| 'success' \| 'danger' \| 'loading'` | `'success'`    | 语义色调与图标                           |
| `duration`     | `number`                                          | `2600`         | 自动关闭延迟毫秒数（`0` 表示不自动关闭） |

## Slots

| 插槽名     | 说明           |
| :--------- | :------------- |
| `#trigger` | 自定义触发按钮 |

## `useLightTip()` 命令式 API

从 `@vue-static-template/lulu/composables/useLightTip` 导入，可在任意脚本中触发全局提示：

| 名称      | 类型                                                                        | 默认值 | 说明                                          |
| :-------- | :-------------------------------------------------------------------------- | :----- | :-------------------------------------------- |
| `show`    | `(message: string, variant?: LuLightTipVariant, duration?: number) => void` | `—`    | 显示指定变体与时长的轻提示                    |
| `success` | `(message: string, duration?: number) => void`                              | `—`    | 显示成功提示（默认 `2400ms`）                 |
| `danger`  | `(message: string, duration?: number) => void`                              | `—`    | 显示危险提示（默认 `3000ms`）                 |
| `error`   | `(message: string, duration?: number) => void`                              | `—`    | `danger()` 的别名方法（默认 `3000ms`）        |
| `loading` | `(message: string, duration?: number) => void`                              | `—`    | 显示加载提示（默认常驻，需手动调用 `hide()`） |
| `hide`    | `() => void`                                                                | `—`    | 立即关闭当前轻提示并清理计时器                |

## CSS Tokens

| Token                   | 默认值                  | 说明               |
| :---------------------- | :---------------------- | :----------------- |
| `--lu-light-tip-radius` | `var(--ui-radius, 4px)` | 轻提示浮层圆角半径 |
