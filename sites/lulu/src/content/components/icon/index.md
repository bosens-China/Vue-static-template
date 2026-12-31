---
name: LuIcon
slug: lu-icon
title: 图标
category: 基础
order: 2
tier: 纯静态 · 0 B JS
importPath: '@vue-static-template/lulu/LuIcon.vue'
usageCode: '<LuIcon name="palette" :size="20" />'
summary: '内置 55+ 高频精选 SVG 图标，覆盖导航、博客内容、筛选与交互反馈，编译期按需静态内联，同时支持 defineIcon、paths、默认插槽自定义与 TypeScript 模块扩充类型提示。'
---

内置常用线性 SVG 图标集，在构建期按需静态内联为 `<svg><path>`，未使用的图标不进入最终产物（0 B JS）。支持 `defineIcon()`、`paths` 与默认插槽三种自定义方式。

## 代码演示

:::demo gallery
title: 内置常用图标集
description: 覆盖导航、主题切换、代码操作、反馈状态与表单筛选等全站高频图标，全部跟随 currentColor 继承文字颜色。
:::

:::demo sizes-tones
title: 尺寸档位、自定义像素与语义色
description: 支持 sm / md / lg 预设或精确数字像素，配合 stroke-width 微调粗细。
:::

:::demo icon-custom
title: 自定义图标扩展（defineIcon / paths / 默认插槽）
description: 无需引入全量图标包，可按需定义独立图标对象、直接传 SVG path 数据，或用默认插槽嵌入任意多元素 SVG。
:::

## Props

| 名称          | 类型                             | 默认值        | 说明                                                                                                                     |
| :------------ | :------------------------------- | :------------ | :----------------------------------------------------------------------------------------------------------------------- |
| `name`        | `LuIconName`                     | `'info'`      | 内置图标名称或通过 `LuCustomIconRegistry` 扩充的自定义名称                                                               |
| `icon`        | `LuIconDefinition`               | `undefined`   | 通过 `defineIcon(paths, viewBox?, filled?)` 创建的按需自定义图标对象（优先级最高）                                       |
| `paths`       | `string \| readonly string[]`    | `undefined`   | 直接传入自定义 SVG `<path d="...">` 字符串或数组                                                                         |
| `viewBox`     | `string`                         | `'0 0 24 24'` | 自定义 SVG `viewBox` 坐标系                                                                                              |
| `size`        | `number \| 'sm' \| 'md' \| 'lg'` | `18`          | 图标宽高（`sm` = `15`、`md` = `18`、`lg` = `22`）                                                                        |
| `strokeWidth` | `number`                         | `1.8`         | SVG 描边粗细（实心图标自动省略描边属性）                                                                                 |
| `fill`        | `string`                         | `undefined`   | SVG 填充色；留空时按图标类型自动决定（线性图标用 `'none'`，内置 `github` 等 `filled: true` 实心图标用 `'currentColor'`） |
| `label`       | `string`                         | `''`          | 有独立语义时传入 `aria-label`，留空自动标记 `aria-hidden="true"`                                                         |

## Slots

| 插槽名     | 说明                                                                                               |
| :--------- | :------------------------------------------------------------------------------------------------- |
| `#default` | 自定义 SVG 内部图形元素（如 `<path>`、`<circle>`、`<rect>`），传入时覆盖 `name` / `icon` / `paths` |

## 运行时切换图标

`name` 默认在构建期按需静态内联 SVG。需要在运行时切换图标（明暗主题、复制成功、播放 / 暂停）时，推荐并排放置多个静态 `<LuIcon>` 并用 `v-show` 切换（放入 `LuButton` 时使用 `#icon` 插槽），以保持 `LuButton` 零额外脚本并避免打入完整的 `utils/icons.js` 图标表；`vite-plugin-vue-static >= 0.20.0` 亦已支持直接传递响应式 `:icon`，详见「按钮」组件文档。

## 实心品牌图标与 TypeScript 自定义类型扩展

内置 `github` 等实心品牌图标已在元数据中标记 `filled: true`，直接使用 `<LuIcon name="github" :size="18" />` 即可自动以 `fill="currentColor"` 且无描边渲染。自定义实心图标可通过 `defineIcon(paths, '0 0 24 24', true)` 或 `LuIconDefinition` 的 `filled?: boolean` 字段声明。

通过模块扩充 `LuCustomIconRegistry`，可为自定义图标名提供完整的编辑器自动补全与类型检查：

```ts
// env.d.ts — 扩展后 <LuIcon name="brand-rocket" /> 即可获得完整 TS 自动补全
declare module '@vue-static-template/lulu/utils/icons' {
  interface LuCustomIconRegistry {
    'brand-rocket': true
  }
}
```
