# 支持语法清单（单一规范版）

本清单遵循**“每项能力只保留唯一规范写法”**原则：不维护 Vue 历史兼容别名，降低心智与编译器负担，并由 `vue-static check` 统一校验。

---

## 一、单文件结构（SFC）

| 块标签                     | 支持状态         | 规范说明                                                                                                                                                   |
| -------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<template>`               | 支持             | 允许多个根节点（Fragments）；不写 `<!DOCTYPE html>` 和 `<html>`，由外部 `index.html` 壳提供                                                                |
| `<script setup lang="ts">` | 支持（唯一写法） | 唯一支持的脚本块写法（纯静态模板组件可省略脚本块），直接复用 Volar 与 Oxlint；**禁止裸 `<script>`、`<script setup>`、`<script lang="ts">` 和 Options API** |
| `<style>`                  | 支持             | 固定现代原生 CSS（支持原生嵌套、`var()`、`calc()`、`clamp()` 和 `color-mix()` 等）；**禁止 `lang` 属性**                                                   |
| `<style scoped>`           | 支持             | 固定现代原生 CSS；仅对被选择器命中的元素按需添加可读的 `data-v-<component>` 属性，同类组件样式自动去重；支持 Vite PostCSS 管线                             |

---

## 二、`<script setup lang="ts">` 语法

### 1. 模块导入与编译期宏

**导入与宏规则**：

- **全局免导入**：`defineProps`、`defineEmits`、`defineSlots` 和 `defineModel` 保持 Vue 3 原生全局宏写法（`client.d.ts` 提供全局类型）。
- **显式导入**：轻响应式原语（`ref`、`shallowRef`、`computed`、`watch`、`watchEffect`、`onWatcherCleanup`、`effect`、`nextTick`、`isRef`、`unref` 和 `toValue`）与编译期专用宏（`useTemplateRef`、`useId`、`usePage`、`href`、`definePageMeta`、`defineAsyncComponent` 和 `hydrateOn*`）须从当前安装包（`vite-plugin-vue-static`、`@vue-static-template/node` 或 `@vue-static-template/core`）显式导入；`.ts`/`.js` 组合式函数也可从 `@vue-static-template/core/reactivity` 导入响应式原语。如需省略导入，可按需配合 `unplugin-auto-import`。
- **单变量声明与 `'vue'` 隔离**：所有响应式原语与宏须单变量独立声明，编译期专用宏禁止在外部 `.ts`/`.js` 运行时导入。`.vue` 内从 `'vue'` 导入运行时符号会触发 `UNSUPPORTED_VUE_IMPORT`（纯 `import type` 允许），`.vue` 外交由 Vite 原生处理。
- **按需擦除与共享内核**：无逃逸的局部标量 `ref` 和 `computed` 在编译期彻底擦除（0 B 运行时）；涉及 Object、Array、`Map`、`Set` 深层状态、引用逃逸、`shallowRef`、`nextTick`、`defineModel`、外部 `useXxx`、`watch` 或 `watchEffect` 时，自动按需共享单份惰性深层 `Proxy` 信号内核（`@vue-static-template/core/reactivity`）。

| 语法                                                                                         | 支持状态           | 编译行为                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `import { ref, computed, watch, definePageMeta } from 'vite-plugin-vue-static'`              | 支持（推荐默认）   | 可证明安全的局部标量 `ref` 和 `computed` 编译期彻底擦除（0 B 运行时）；涉及对象/数组/`Map`/`Set` 深层 `ref`、引用逃逸、外部 `use*` 组合式函数、`watch` 或 `watchEffect` 时自动引入单份共享 `vendor/reactivity-[hash].js`（`.vue` 内禁止从 `'vue'` 导入运行时符号，纯 `import type` 允许）                                       |
| `import { useDark } from '@/composables/useDark'`                                            | 支持（组合式函数） | 须遵循 `useXxx`（`/^use[A-Z]/`）命名规范；构建期不在 Node.js 执行，保留为浏览器模块并跨组件去重输出至 `assets/js/composables/<name>.js`；支持传入本地 `ref` 与 `useTemplateRef`，模板内自动拆包订阅 DOM 更新                                                                                                                    |
| `import { clamp } from '@/utils/range'`（本地工具函数）                                      | 支持（工具模块）   | 仅用于静态常量或静态模板的同步纯函数在编译期直接求值（0 B JS）；被事件或浏览器逻辑引用的函数保留原生 ESM 导入并输出至 `assets/js/utils/<name>.js`，不开启信号内核；构建期包（如 `marked`、`shiki`）勿与浏览器工具混写在同一 `.ts` 文件，避免裸副作用 `vendor` 告警                                                              |
| `import Comp from './Comp.vue'`                                                              | 支持               | 自动注册子组件，模板内展开 HTML，样式按层序并入站点 CSS（`common-[hash].css` 或 `pages/<page>.css`），交互按需拆至 `assets/js/components/<name>.js`（同名组件按相对目录前缀消歧，静态分支多变体采用确定性顺序编号 `-2`、`-3`，零十六进制哈希）                                                                                  |
| `import data from './data.json'` 或静态常量模块                                              | 支持               | 构建期静态解析；仅用于静态 HTML 展开或 `ref(data.length)` 折叠为常量时不进入浏览器产物 JS                                                                                                                                                                                                                                       |
| `import '@/styles/prose.css'`（副作用 CSS 导入）                                             | 支持               | 按文件路径全站去重并按外到内布局优先于当前页的层叠顺序并入站点 CSS（经 PostCSS、相对 `url(...)` 重写和 Lightning CSS 处理；放根 `layout.vue` 可稳定进入 `common-[hash].css`），纯静态页保持 0 B JS；支持本地、`@/` 别名和 `node_modules` CSS                                                                                    |
| `import hero from '@/assets/hero.png'`、`?raw`、`?url` 和 `?inline`                          | 支持               | 构建期解析为静态字符串（`?raw` 返回源码文本，`?inline` 返回 base64 Data URI，图片和字体等资源以及 `?url` 按 Vite `assetsInlineLimit` 和 Layout A 输出带哈希静态资源并返回准确相对路径或 `base` 路径），纯静态页保持 0 B JS                                                                                                      |
| `import { debounce } from 'lodash-es'`（npm 包）                                             | 支持               | 浏览器用到的第三方包由 Rolldown 自动 Tree-shaking 并压缩拆至 `assets/js/vendor/<pkg>-[hash].js`，与业务代码清晰分离；`?worker`、`.wasm?init` 和 `virtual:*` 等浏览器运行时导入请放入独立 `.ts` 工具模块交由 Vite 8（Rolldown）原生打包                                                                                          |
| `const { title = '默认' } = defineProps<Props>()`                                            | 支持（全局免导入） | 仅支持 Vue 3.5 类型加解构默认值写法（支持内联、本地或跨文件导入/重导出的 `interface`、`type`、`extends`、联合与交叉类型）；禁止运行时数组或对象写法以及 `withDefaults()`；入口模板与批量路由自动校验必填字段缺失（`[MISSING_REQUIRED_PROP]`，支持 `strictProps: true`）；父传响应式 prop 时自动生成子组件 `update()` 细粒度同步 |
| `const emit = defineEmits<Emits>()`                                                          | 支持（全局免导入） | 仅支持类型声明写法（支持内联、本地或跨文件导入的 `interface`、`type`、具名元组和调用签名）；编译为子组件 `initXxx(root, { onClose })` 回调参数                                                                                                                                                                                  |
| `defineSlots<{ ... }>()`                                                                     | 支持（全局免导入） | 纯 TypeScript 插槽类型提示宏，编译期擦除                                                                                                                                                                                                                                                                                        |
| `const open = defineModel<boolean>('open', { default: false })`                              | 支持（全局免导入） | 支持默认与具名写法以及 `default`、`required`，自动使用共享信号内核；禁止 `[model, modifiers]` 解构、`get` / `set`、非字面量名称和重复声明（`INVALID_DEFINE_MODEL`）                                                                                                                                                             |
| `definePageMeta({ title, description, lang, canonical, meta, links })`                       | 支持（显式导入）   | 接收静态对象字面量，字段值支持字符串字面量及构建期可静态求值的常量、props 和模板字符串；编译期擦除并注入对应 HTML 的 `<head>` 和 `<html>`                                                                                                                                                                                       |
| `usePage<Frontmatter>()`                                                                     | 支持（显式导入）   | 构建期展开当前页面上下文（`pathname`、`route`、`params`、`rootPrefix`、`base`、`site`、`url`、`meta`、`frontmatter` 和 `headings`），纯静态页面保持 0 B JS                                                                                                                                                                      |
| `href(route, params?)`                                                                       | 支持（显式导入）   | 结合 `rootPrefix` 与 `cleanUrls` 解析站内链接（静态参数折叠为 0 B 字符串，动态参数按需注入轻量辅助函数），配合 `.vue-static/routes.d.ts` 提供类型检查                                                                                                                                                                           |
| `useId()`                                                                                    | 支持（显式导入）   | Vue 3.5 唯一 ID 原语，编译期直接生成稳定 ID 并写入静态 HTML                                                                                                                                                                                                                                                                     |
| `defineAsyncComponent({ loader: () => import('./Chart.vue'), hydrate: hydrateOnVisible() })` | 支持（显式导入）   | HTML 完整输出，组件 JS 拆为独立产物并按时机激活；`hydrate` 必填，可选 `hydrateOnVisible(options?)`、`hydrateOnIdle(maxTimeout?)`、`hydrateOnInteraction(events)` 和 `hydrateOnMediaQuery(query)`；纯静态组件不产出激活代码；动态加载路径与 SPA 选项报 `INVALID_ASYNC_COMPONENT`                                                 |

### 2. 浏览器轻响应式与 DOM 交互

| 语法                                                         | 支持状态           | 编译行为                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------ | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `const count = ref(0)`                                       | 支持（显式导入）   | 无逃逸、无提前退出控制流写入的局部标量基本值擦除为 `let count = 0` 和作用域消歧后的细粒度更新函数（0 B 运行时，同步块内连续重复更新自动合并）；持有 Object、Array、`Map`、`Set` 或存在引用逃逸时自动切为惰性深层 `Proxy` `ref`                                                               |
| `const double = computed(() => count.value * 2)`             | 支持（显式导入）   | 依赖纯局部可静态内联的标量状态时编译为普通 getter 函数；其余场景或信号模式下为带两层异常恢复的懒计算缓存 `computed`                                                                                                                                                                          |
| `const items = shallowRef<Item[]>([])`                       | 支持（显式导入）   | 跳过深层 `Proxy` 包装，仅在 `.value` 整体替换时触发更新，适合大型只读索引与 JSON 数据（自动使用共享信号内核）                                                                                                                                                                                |
| `watch(source, cb, opts?)` 和 `watchEffect(fn, opts?)`       | 支持（显式导入）   | 按需引入单份信号内核，支持单源、getter 和多源数组、`immediate`、`once`、`deep: boolean \| number`、`flush: 'post' \| 'sync'`（默认微任务批处理去重，禁止 `flush: 'pre'`，编译期触发 `UNSUPPORTED_WATCH_FLUSH`）和 `onCleanup`；DOM `effect()` 保持同步更新，配 `nextTick()` 等待侦听队列清空 |
| `onWatcherCleanup(fn)`                                       | 支持（显式导入）   | 在 `watch` / `watchEffect` 回调的同步阶段注册清理函数，下次触发或停止前执行，便于在组合式函数内部清理资源                                                                                                                                                                                    |
| `import { useLocalStorage } from '@vue-static-template/use'` | 支持（可选官方包） | 提供事件监听、元素观察、媒体查询、本地存储、防抖节流和 `useAsyncAction`，按需 Tree-shaking，作用域销毁时自动清理                                                                                                                                                                             |
| `const { copied, copy } = useClipboard()`                    | 支持（组合式函数） | 外部 `use*` 组合式函数独立输出为共享 `assets/js/composables/*.js`，模板绑定自动编译为精准 DOM `effect(() => ...)`，零 VDOM                                                                                                                                                                   |
| `useTemplateRef('box')`                                      | 支持（显式导入）   | 简单模式编译为 `root.querySelector('[data-ref="box"]')`；信号模式保持 `{ value: el }` 形态以支持直接传入 `useDialog(el)` 等组合式函数                                                                                                                                                        |
| `顶层浏览器逻辑（事件函数、setInterval、fetch 等）`          | 支持               | 构建期不执行，原样保留到格式化后的产物 JS 中随页面加载直接运行（零生命周期）                                                                                                                                                                                                                 |

> **深层 `ref` 边界约定**：信号模式下 `ref()` 通过 `WeakMap` 双向缓存对普通 Object、Array、`Map` 和 `Set` 提供惰性深层 `Proxy`（代理身份稳定，赋入代理自动解包原始对象；普通对象上的嵌套 `Ref` 属性自动解包读写 `.value`，数组、`Map` 和 `Set` 内的嵌套 `Ref` 保持显式 `.value`；`Date`、`RegExp`、`Promise`、`WeakMap`、`WeakSet`、DOM 节点和冻结对象跳过代理；`MAX_FLUSH_ITERATIONS = 100` 死循环刷新保护与两层 `computed` 抛错恢复常驻生效）。

---

## 三、`<template>` 唯一规范写法

### 1. 基础与静态展开语法

| 能力      | 唯一规范写法                                                                                   | 禁止的旧写法或冗余写法                                                       | 说明                                                                                                                                                                                                |
| --------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 文本插值  | `{{ expr }}`                                                                                   | `v-text`                                                                     | 自动 HTML 转义，防范 XSS                                                                                                                                                                            |
| 原始 HTML | `v-html="htmlStr"`                                                                             | —                                                                            | 插入原始 HTML 字符串（更新时会替换容器内部全部子节点，不保留内部子节点状态）                                                                                                                        |
| 原样输出  | `v-pre`                                                                                        | —                                                                            | 跳过该元素及其子树的插值、指令和组件展开，输出原文并移除 `v-pre` 属性（0 B JS，保留宿主 `data-v-*` 作用域）                                                                                         |
| 属性绑定  | `:href="url"`、同名简写 `:href`、`v-bind="obj"`                                                | `v-bind:href="url"`                                                          | 支持全部 HTML 属性，以及 `:class` 和 `:style`                                                                                                                                                       |
| 事件绑定  | `@click="handleClick"`、`@click="handleSelect(item.id)"`（含 `.prevent`、`.stop` 和 `.once`）  | `v-on:click`、内联赋值 `@click="count++"`、匿名箭头函数 `@click="() => ..."` | 必须绑定具名事件处理函数；支持传参，需原生事件对象时传 `$event`                                                                                                                                     |
| 显隐控制  | `v-show="visible"`                                                                             | —                                                                            | 静态直接输出 `style="display: none"`；动态编译为 `el.style.display` 切换                                                                                                                            |
| 双向绑定  | `v-model="phone"`、`v-model:open="isOpen"`                                                     | —                                                                            | 原生 `input`、`textarea` 和 `select` 支持 `v-model`（`<input type="number">` 自动按数值转换）；自定义组件支持 `v-model`、`v-model:arg` 以及 `.trim` 和 `.number` 修饰符，并自动支持父到子响应式同步 |
| 逻辑分组  | `<template>`                                                                                   | —                                                                            | 不产生多余外层 DOM                                                                                                                                                                                  |
| 插槽      | `<slot>`、`<slot name="header">`、`<slot :name="staticExpr">`、`#header`、`#header="{ item }"` | `v-slot:header`、`slot="header"`、响应式 `<slot :name="refVar">`             | 支持默认、具名、静态表达式 `:name` 和作用域插槽                                                                                                                                                     |

### 2. `v-if` 与 `v-for` 的动静分工

| 场景                                     | 触发条件                                       | 初始 HTML 产物                                                                                              | 浏览器 JS 产物                                                                                                                                                                                                                                                      |
| ---------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **静态 `v-if`、`v-else-if` 和 `v-else`** | 条件仅依赖 `props` 或静态常量                  | 编译期直接决定保留或省略该段 DOM                                                                            | 零 JS                                                                                                                                                                                                                                                               |
| **静态 `v-for`**                         | 数据源仅依赖 `props` 或静态常量（无需 `:key`） | 编译期直接展开为多段真实 DOM                                                                                | 零 JS                                                                                                                                                                                                                                                               |
| **动态 `v-if`**                          | 条件依赖 `ref()` 或 `computed()`               | 初始值可静态求值且顶层初始化未改写状态时**预渲染首屏命中分支 HTML**；否则客户端初始化立即同步或留空挂载容器 | 分离分支条件切换与分支内部局部更新：命中分支不变时仅原地更新内部绑定并保留兄弟 `<input>` 节点身份与焦点；支持内联展开无状态子组件，以及挂载单根有状态子组件（离开分支时自动清理）                                                                                   |
| **动态 `v-for`**                         | 数据源依赖 `ref()` 或 `computed()`             | 初始集合可静态求值且顶层初始化未改写状态时**预渲染首屏列表项**；否则客户端初始化立即同步或留空挂载容器      | 带 `:key` 时按键值表复用真实 DOM 行节点、保留焦点与选区并维护可变行闭包（无 `:key` 的可编辑列表报 `[UNKEYED_EDITABLE_V_FOR]` 告警并回退 `DocumentFragment` 替换）；支持内联展开无状态子组件，以及挂载单根有状态子组件（按 `:key` 复用实例，无 `:key` 时按位置复用） |

---

## 四、多页路由与嵌套布局约定（`src/pages/`）

| 文件约定                                                    | 编译输出与行为                                                                                                                                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/pages/index.vue`                                       | 唯一入口目录约定（无 `src/App.vue` 回退）；输出 `dist/index.html`（`routePath: '/'`）                                                                                                       |
| `src/pages/404.vue`                                         | 输出 `dist/404.html`（`routePath: '/404'`）                                                                                                                                                 |
| `src/pages/guide/syntax.vue`                                | 默认输出 `dist/guide/syntax.html`（开启 `cleanUrls: true` 时输出 `dist/guide/syntax/index.html`），资源与 JS 导入自动按层级计算 `../` 深度                                                  |
| `src/pages/(marketing)/hero.vue`                            | `(group)/` 分组段从输出 URL 中剥离，但组内 `layout.vue` 仍对该组页面生效                                                                                                                    |
| `src/pages/docs/[slug].vue` 与 `[slug].paths.{ts,js,json}`  | 批量静态页面模板：由同级 `.paths.*`（经 Vite 8 `ModuleRunner` 在 Node.js 中执行，支持链式本地 `.ts` 导入）提供 `{ params, props?, meta? }`，支持 `metaOverride` 和纯静态零 JS；缺文件时报错 |
| `src/pages/**/layout.vue`                                   | 不生成独立 HTML，按祖先到同级由外向内嵌套（外层布局在外，子页面位于最内层 `<slot />`）；若声明 `defineProps`，自动注入 `currentPath`、`pageTitle` 和 `rootPrefix`                           |
| `src/pages/**/*.ts` 文件端点与 `files` 插件选项             | 统一在构建期输出并由开发服务器提供非 HTML 静态文件（如 `src/pages/rss.xml.ts` 或 `files: () => ({ 'llms.txt': '...' })`），自动推断 `Content-Type`                                          |
| `src/pages/**/*.md`（可选 `@vue-static-template/markdown`） | 通过 `extensions: [markdown()]` 接入，支持嵌套 `layout.vue`、`layout: false`、YAML Frontmatter、标题锚点和相对链接/资源重写；与同路由 `.vue` 并存时触发 `ROUTE_CONFLICT`                    |

---

## 五、明确不支持的 Vue 特性（编译期报错）

遇到以下语法时，编译器中止构建并输出带行列号的英文错误与替代指引：

- **样式与脚本旧形态**：`<style lang="less">`、`<style lang="scss">`、裸 `<script>`、`<script setup>`、`<script lang="ts">`、`<script setup lang="js">`、顶层 `await`（异步数据加载请放入 `.ts` 数据模块或 `[param].paths.ts`）、Options API（`export default { data(), methods, components }`）、JSX 和 TSX。
- **非规范写法别名**：`v-bind:attr`、`v-on:event` 和 `v-slot:name` 由 `vue-static check`（`checkSfc()`）拦截而不阻塞编译出包；无法编译的 `v-on="obj"`、传统 `slot="..."`、`v-text`、内联事件赋值和匿名箭头函数、`withDefaults()`，以及非类型版 `defineProps(['a'])` 和 `defineEmits(['a'])` 在编译期直接报错。
- **非静态页面元数据**：向 `definePageMeta()` 传入响应式变量、浏览器运行时表达式、非字符串求值结果、展开运算符或不支持的字段。
- **动态块内不支持的子组件形态**：动态 `v-if` 或 `v-for` 块支持编译期内联展开无状态子组件（支持单根与多根片段、`defineProps` 解构默认值与 `v-bind`、`defineEmits` 事件转发、组件 `v-model` 含 `.trim`/`.number`、默认/具名/作用域 `<slot>`，以及完整 `<style scoped>` 与 `:slotted()` 作用域隔离且零额外组件 JS 产出），也支持挂载单根有状态子组件（同步 props、透传属性，并在切换分支或删行时清理）。以下形态报 `NO_COMPONENT_IN_DYNAMIC_BLOCK`：`defineAsyncComponent`、多根或根节点带 `v-if`、`v-for` 的有状态子组件、递归自引用、动态 `<slot :name>`、向有状态子组件传入作用域、交互、含组件或依赖响应式状态的插槽内容，以及动态挂载模板内的 `useId()`（请通过 props 传入稳定且唯一的 ID）。`<component :is>` 报 `NO_DYNAMIC_COMPONENT`。
- **从 `'vue'` 导入运行时 API**：在 `.vue` `<script setup lang="ts">` 内从 `'vue'` 导入运行时符号或副作用 `import 'vue'`（`UNSUPPORTED_VUE_IMPORT`）；请改从当前安装包（`vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core` 或 `@vue-static-template/core/reactivity`）导入，纯 `import type` 仍允许。
- **复杂响应式与生命周期**：`reactive`、`toRefs`、`toRef`、`watchPostEffect`、`watchSyncEffect`、`onMounted` 及其他生命周期钩子。
- **内置运行时组件**：`<KeepAlive>`、`<Transition>`、`<TransitionGroup>`、`<Teleport>`、`<Suspense>` 和 `<component :is>`（`NO_DYNAMIC_COMPONENT`）。
- **其他高级特性**：`provide` 和 `inject`、自定义指令（`v-xxx`）、动态指令参数（`@[evt]`、`:[attr]` 和 `#[name]`）、依赖响应式状态的 `<slot :name="refVar">`、`v-memo` 和 `v-once`。

---

## 六、编译产物结构与代码对照示意

### 源码：`src/components/Counter.vue`

```vue
<script setup lang="ts">
import { debounce } from 'lodash-es'
import { computed, ref } from 'vite-plugin-vue-static'

const { label = '点赞', start = 0 } = defineProps<{
  label?: string
  start?: number
}>()

const emit = defineEmits<{
  change: [value: number]
}>()

const count = ref(start)
const double = computed(() => count.value * 2)

const handleAdd = debounce(() => {
  count.value++
  emit('change', count.value)
}, 200)
</script>

<template>
  <div class="counter">
    <button @click="handleAdd">{{ label }}：{{ count }}（双倍 {{ double }}）</button>
  </div>
</template>

<style scoped>
.counter {
  display: inline-block;

  button {
    padding: 6px 12px;
  }
}
</style>
```

### 编译后产物目录（Layout A · HTML 和 JS 轻量排版，CSS 默认 Lightning CSS 压缩）

```text
dist/
├── index.html                           # 注入展开后的干净 DOM、页面元数据和资源引用（默认轻量排版可读）
├── 404.html                             # 纯静态页面（零 <script>、零 JS）
├── docs/
│   └── syntax.html                      # 批量静态页（自动使用 ../ 相对路径，共享样式与入口）
├── playground/
│   └── index.html                       # 交互页面
└── assets/
    ├── css/                             # 默认 build.cssCodeSplit: true 且 Lightning CSS 压缩（每页最多 1～2 个 <link>）
    │   ├── common-[hash].css            # 多页站点全站共同头部前缀（UnoCSS、transitions、shared 与根布局样式，带内容哈希）
    │   └── pages/
    │       ├── index.css                # 单页全量样式，或多页下该页剩余样式（零 CSS 不产出空文件）
    │       └── docs-slug.css            # 批量模板共享剩余样式（多页去重，静态分支差异自动消歧；cssCodeSplit: false 合并为 style-[hash].css）
    ├── js/                              # 默认 build.minify: false 保持可读；如需压缩整份业务 JS 可设 build.minify: true
    │   ├── pages/
    │   │   ├── docs-slug.js             # 批量模板共享入口 JS（有布局交互时按内容去重，保持可读）
    │   │   └── playground/index.js      # 页面入口逻辑与细粒度按 ref 更新函数（保持可读）
    │   ├── components/
    │   │   └── counter.js               # 可复用的 initCounter(root, props)（保持可读）
    │   ├── composables/
    │   │   └── use-dark.js              # 跨组件复用的组合式函数（按需输出，保持可读）
    │   ├── utils/
    │   │   └── range.js                 # 浏览器侧引用的本地 .ts 工具模块（按需输出，保持可读）
    │   └── vendor/
    │       ├── reactivity-[hash].js     # 按需共享的惰性深层 Proxy 信号内核（深层 ref、引用逃逸、组合式函数或 watch 时输出）
    │       └── lodash-es-[hash].js      # 第三方 npm 依赖独立导出（Rolldown Tree-shaking、压缩并带哈希）
    ├── images/                          # 图片静态资源（按需输出）
    └── fonts/                           # 字体静态资源（按需输出）
```

其中 `dist/assets/js/components/counter.js` 示意：

```js
import { debounce } from '../vendor/lodash-es-CMYGGfac.js'

export function initCounter(root, { start = 0, onChange } = {}) {
  let count = start
  const getDouble = () => count * 2

  const btn = root.querySelector('[data-ref="counter-button-1"]')
  const countEl = root.querySelector('[data-bind="counter-t-1"]')
  const doubleEl = root.querySelector('[data-bind="counter-t-2"]')

  function updateCount() {
    countEl.textContent = count
    doubleEl.textContent = getDouble()
  }

  const handleAdd = debounce(() => {
    count++
    updateCount()
    onChange?.(count)
  }, 200)

  btn.addEventListener('click', handleAdd)
}
```
