import type { DocEntry } from '../doc-types.js'
import { useStoreSections } from '../api/use/store.js'

export const useStoreDoc: DocEntry = {
  slug: 'store',
  group: '状态与异步',
  badgeClass:
    'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  title: 'defineStore 与首屏防闪烁',
  summary:
    '基于独立分离作用域的轻量共享状态管理：支持同页多组件实时同步、按需 local/session 跨页持久化、pick/omit 字段筛选，以及配合 vite-plugin-vue-static 的零闪烁 <head> 属性水合。',
  sections: [
    ...useStoreSections,
    {
      id: 'store-head-hydration',
      heading: '零闪烁 <head> 属性水合机制',
      badge: '构建期自动注入',
      paragraphs: [
        '在静态多页站点（MPA）中，主题模式、侧栏折叠或字体缩放等偏好通常保存在 `localStorage`。若等到页面模块脚本加载后再写入 `<html>` 属性，首屏会出现明显的闪白或布局跳动。',
        "当 `defineStore()` 同时声明了静态的 `persist`（`'local'` 或 `'session'`）与 `htmlAttrs` 且使用默认 JSON 序列化器时，`vite-plugin-vue-static` 会在开发与构建期分析每个页面实际引用到的 Store，仅在用到该 Store 的页面 `<head>` 顶部自动注入一段极简同步脚本，在首次绘制前恢复对应属性。",
      ],
      bullets: [
        '**按页精准注入**：未引入该 Store 的纯静态页面保持 0 B 注入，不污染无关页面。',
        '**可写 `ref` 优先恢复**：持久化存储中保存的是 `setup()` 返回的可写 `ref` 值；`computed` 派生属性不会写入存储，会在模块脚本就绪后接管同步。',
        '**安全兜底**：注入脚本自动包裹 `try/catch`，隐私模式或禁用 Storage 时静默回退默认值。',
        '**静态字面量要求**：`id`、`persist`、`key` 与 `htmlAttrs` 需写为静态字面量；若传入自定义 `serializer`，插件会自动跳过 `<head>` 注入以避免反序列化不一致。',
      ],
      table: {
        headers: ['条件', '是否自动注入 <head> 脚本', '说明'],
        rows: [
          [
            "`persist: 'local' | 'session'` + `htmlAttrs`（静态字面量）",
            '是（仅用到的页面）',
            '首帧绘制前恢复 `document.documentElement` 属性，避免主题/布局闪烁',
          ],
          ['`persist: false`（默认）', '否', '仅同页内存单例，不读写 Web Storage'],
          ['配置了自定义 `serializer`', '否', '跳过构建期注入，由运行时 Store 自行反序列化并同步'],
          ['页面未导入该 Store', '否（0 B）', '构建期按页面依赖图裁剪，保持纯静态页零脚本开销'],
        ],
      },
    },
  ],
}
