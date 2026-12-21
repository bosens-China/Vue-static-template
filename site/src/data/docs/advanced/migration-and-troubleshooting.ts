import type { DocEntry } from '../../doc-types'
import { troubleshootingDoc } from './troubleshooting.js'

export const migrationAndTroubleshootingDocs: DocEntry[] = [
  {
    slug: 'components',
    group: '迁移、工程化和排错',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    title: 'Vue 组件改造和生态接入',
    summary:
      '分清现有 Vue 生态里哪些能直接安装、哪些适合轻量化改造，再对照 5 个步骤和 3 组真实样板把组件库接入项目。',
    sections: [
      {
        id: 'ecosystem-boundaries',
        heading: '哪些库能直接用，哪些需要改造',
        paragraphs: [
          "本项目对齐的是 Vue 3 SFC 语法与 Volar、`eslint-plugin-vue` 和 Prettier 工具链，而非 `vue` 运行时包：浏览器端不带 Vue 运行时和虚拟 DOM，插件也不劫持 `'vue'`。挑选生态库前只需确认它**是否绑定了 Vue 运行时**：",
        ],
        cards: {
          columns: 2,
          items: [
            {
              icon: 'i-lucide-package',
              title: '纯 JS 工具与无头算法库',
              badge: '直接安装',
              tone: 'primary',
              description:
                '`@floating-ui/dom`、`lodash-es` 和 `dayjs` 等自动 Tree-shaking 并拆入 `assets/js/vendor/`。',
            },
            {
              icon: 'i-lucide-blocks',
              title: '原生 Web Components',
              badge: '直接安装',
              tone: 'info',
              description:
                'Shoelace、Lit 和自研 Custom Elements 与框架解耦，适合日期选择、富文本与图表。',
            },
            {
              icon: 'i-lucide-component',
              title: '源码分发式 Vue 组件',
              badge: '轻量化改造',
              tone: 'warning',
              description:
                'shadcn-vue 风格组件与内部 `.vue` 源码库，去掉多余运行时依赖后可降至 0 B JS 或轻量 ESM。',
            },
            {
              icon: 'i-lucide-ban',
              title: '预编译 VDOM 组件库',
              badge: '不能直接引入',
              tone: 'danger',
              description:
                'Element Plus、Ant Design Vue 和 Naive UI 强依赖 `h()`、`reactive` 与 `Teleport`，需改用原生 HTML5 或改造源码。',
            },
          ],
        },
      },
      {
        id: 'migrating-vue-components',
        heading: '把常规 Vue 3 组件改成静态组件的 5 个动作',
        paragraphs: [
          '改造 shadcn-vue 或存量组件时，把“样式排版”留给静态 HTML/CSS，把“浮层交互”交给原生 HTML5，只对真正需要状态的地方保留 `ref()`：',
        ],
        steps: [
          {
            title: '改用 Vue 3.5 Props 解构默认值',
            badge: '替代 withDefaults()',
            description:
              "写 `const { size = 'md' } = defineProps<...>()`，静态 props 在构建期直接算完，纯展示组件 0 B JS。",
          },
          {
            title: '用静态映射对象替代运行时类名拼接',
            badge: '替代 cva',
            description:
              '用 `variantClasses[variant]` 配合单根属性透传，去掉运行时包装层，UnoCSS 可完整扫描。',
          },
          {
            title: '气泡与手风琴改用 HTML5 原生能力',
            badge: '0 B JS',
            description:
              '改用 `popover="auto"`、`details[name]` 与 `useId()`，ESC 与点击外部关闭均由浏览器原生处理。',
          },
          {
            title: '弹窗改用原生 <dialog> 与 showModal()',
            badge: '替代 Teleport',
            description: '搭配 `useTemplateRef()` 调用 `showModal()`，自带顶层遮罩与焦点管理。',
          },
          {
            title: '收敛状态逻辑与原生 CSS',
            badge: '精简运行时',
            description:
              '用 `ref()`、`computed()`、`watch()`、组合式函数、顶层初始化和原生 CSS 替代 `reactive`、`onMounted` 与 SCSS。',
          },
        ],
        codes: [
          {
            lang: 'vue',
            title: '改造前：依赖 Reka UI 和 withDefaults 的按钮',
            content: `<script setup lang="ts">
import { Primitive } from 'reka-ui'
import { buttonVariants } from './variants'

const props = withDefaults(
  defineProps<{ variant?: 'default' | 'outline'; as?: string }>(),
  { variant: 'default', as: 'button' },
)
</script>

<template>
  <Primitive :as="props.as" :class="buttonVariants({ variant: props.variant })">
    <slot />
  </Primitive>
</template>`,
          },
          {
            lang: 'vue',
            title: '改造后：单根静态组件（自动支持属性和事件透传，0 B JS）',
            content: `<script setup lang="ts">
const { variant = 'default', href = '' } = defineProps<{
  variant?: 'default' | 'outline'
  href?: string
}>()

const variantClasses: Record<string, string> = {
  default: 'bg-primary text-primary-foreground',
  outline: 'border border-input bg-background text-foreground',
}
const btnClass = \`inline-flex items-center px-4 h-9 rounded-md \${variantClasses[variant]}\`
</script>

<template>
  <a v-if="href" :href="href" :class="btnClass"><slot /></a>
  <button v-else type="button" :class="btnClass"><slot /></button>
</template>`,
          },
        ],
      },
      {
        id: 'integration-paths',
        heading: '把组件库接进项目的 3 种方式',
        paragraphs: [
          '插件会自动读取 `vite.config.ts` 的 `resolve.alias`，也支持直接编译 `node_modules` 中以 `.vue` 结尾的源码包。同样的 `.vue` 源码包也可以直接配合 `@vue-static-template/node` 使用。',
        ],
        bullets: [
          '**方式 1（推荐）：源码放进项目目录**（如 `src/components/ui/`）。按需拷贝、随时修改样式，配合语义 HSL 变量和 UnoCSS 维护成本最低。',
          "**方式 2：团队内部 `.vue` 源码 npm 包**。通过 `exports` 暴露规范的 `.vue` 源文件（如 `@acme/static-ui/Card.vue`），Vite 插件和 `@vue-static-template/node` 都会直接编译源码，不打进 `vendor/`。按消费范围选定单一主包（面向 Vite 站点用 `vite-plugin-vue-static`，跨 Vite 和 Node 用 `@vue-static-template/core`）；`.ts`/`.js` 组合式函数若希望在 Node.js 单测中避免加载插件/编译器主入口，可改用对应 `./reactivity` 子路径（均导出轻响应式原语与 `TemplateRef` 类型），不要写 `from 'vue'`，确保 Dev（`optimizeDeps`）与 Build 共用单份响应式实例。",
          '**方式 3：重交互交给 Web Components 或无头引擎**。日期选择、代码编辑器或复杂定位配合 `useTemplateRef()` 引入 `@floating-ui/dom`、CodeMirror 或 Web Components，依赖自动拆入 `assets/js/vendor/`。',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'vite.config.ts：配置别名以同时支持本地源码目录和 .vue 源码包',
            content: `import path from 'node:path'
import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '#ui': path.resolve(import.meta.dirname, 'src/components/ui'),
    },
  },
  plugins: [UnoCSS(), vueStatic()],
})`,
          },
          {
            lang: 'ts',
            title: '.storybook/main.ts：在 Storybook（真实 Vue 3 渲染器）中预览组件库',
            content: `// Storybook 使用 @vitejs/plugin-vue 渲染组件时，用数组正则把框架包精确映射回 'vue'
// 注意：不要用对象形式 { 'vite-plugin-vue-static': 'vue' }，避免前缀匹配误改为不存在的 'vue/reactivity'
export default {
  async viteFinal(config) {
    config.resolve ??= {}
    const existing = Array.isArray(config.resolve.alias)
      ? config.resolve.alias
      : Object.entries(config.resolve.alias ?? {}).map(([find, replacement]) => ({
          find,
          replacement,
        }))
    config.resolve.alias = [
      { find: /^vite-plugin-vue-static(?:\\/reactivity)?$/, replacement: 'vue' },
      ...existing,
    ]
    return config
  },
}`,
          },
        ],
        tip: {
          title: '.vue 源码包里的 UnoCSS 类名也能自动识别',
          body: '构建时插件会把所有编译用到的源文件（包括来自 node_modules 的 .vue）一并交给 UnoCSS 提取器扫描，不需要手动配置 safelist。',
        },
      },
      {
        id: 'reference-samples-primitives',
        heading: '样板 1：纯展示基础组件（0 B JS）',
        paragraphs: [
          '本文档站自身即基于官方零 VDOM 组件库 `@vue-static-template/lulu` 构建。`LuButton`、`LuTag`、`LuBadge`、`LuCard` 和 `LuAlert` 都在构建期直接展开为语义化 HTML 和作用域 CSS，**不产出任何 JS 文件**。',
        ],
        demo: {
          id: 'ui-primitives',
          title: '组件库样板：LuLu Static 基础展示组件',
          description:
            '展示零运行时按钮、徽章、标签、卡片和提示框；点击右下角可展开查看示例源码和 0 B JS 编译产物。',
          badge: '0 B JS',
          sourcePath: 'components/demos/UiPrimitivesDemo.vue',
          defaultExpanded: false,
        },
      },
      {
        id: 'reference-samples-native',
        heading: '样板 2：原生 HTML5 浮层和互斥手风琴（0 B JS）',
        paragraphs: [
          '`LuPopover` 与 `LuCollapse` 借助 HTML5 Popover API 和 `details[name]` 实现浮层与同组互斥折叠，点击展开、按 ESC 和点空白处收起均由浏览器原生处理，`useId()` 在构建期分配稳定 ID，输出严格为 **0 B JS**。',
        ],
        demo: {
          id: 'ui-native-overlay',
          title: '组件库样板：原生 LuPopover 和互斥 LuCollapse',
          description:
            '直接点击体验零 JS 气泡浮层和互斥折叠面板；点击右下角查看示例源码和编译产物。',
          badge: '0 B JS · HTML5 原生',
          sourcePath: 'components/demos/UiNativeOverlayDemo.vue',
          defaultExpanded: false,
        },
      },
      {
        id: 'reference-samples-interactive',
        heading: '样板 3：保留状态的轻响应式控件（轻量 ESM）',
        paragraphs: [
          '`LuDialog`、`LuTab` 和 `LuSwitch` 这类需要维护交互状态的控件，使用 `ref()`、`computed()`、`useTemplateRef()` 和 `defineEmits()` 编写，编译为独立的原生 ESM 初始化函数并通过 `data-c` 隔离多实例。',
        ],
        demo: {
          id: 'ui-interactive',
          title: '组件库样板：LuDialog、LuTab 和 LuSwitch',
          description: '点击操作弹窗、选项卡和开关；点击右下角查看示例源码和真实编译产物。',
          badge: '轻量 ESM',
          sourcePath: 'components/demos/UiInteractiveDemo.vue',
          defaultExpanded: false,
        },
      },
    ],
  },
  troubleshootingDoc,
]
