import type { DocSection } from '../../doc-types.js'

export const markdownComponentsSections: DocSection[] = [
  {
    id: 'components-and-containers',
    heading: 'components 与 containers（编译期组件映射）',
    badge: '进阶按需',
    signature: {
      lang: 'ts',
      title: '@vue-static-template/markdown',
      content: `export type MarkdownComponentKey = 'code' | 'blockquote' | 'table' | 'img' | 'a'

export type MarkdownComponentMapping<Ctx> =
  | string
  | {
      component: string
      props?: (ctx: Ctx) => Record<string, unknown>
    }

export type MarkdownComponentsOption = Partial<{
  code: MarkdownComponentMapping<MarkdownCodeComponentContext>
  blockquote: MarkdownComponentMapping<MarkdownBlockquoteComponentContext>
  table: MarkdownComponentMapping<MarkdownTableComponentContext>
  img: MarkdownComponentMapping<MarkdownImgComponentContext>
  a: MarkdownComponentMapping<MarkdownLinkComponentContext>
}>

export interface MarkdownCodeComponentContext {
  code: string
  lang: string
  meta: string
  title?: string
  attrs: Record<string, string | boolean>
  highlightedHtml?: string
}

export interface MarkdownBlockquoteComponentContext {
  html: string
  text: string
}

export interface MarkdownTableComponentContext {
  html: string
}

export interface MarkdownImgComponentContext {
  src: string
  alt: string
  title?: string
}

export interface MarkdownLinkComponentContext {
  href: string
  title?: string
  text: string
  isExternal: boolean
}

export interface MarkdownContainerContext {
  name: string
  title?: string
  params: string
  attrs: Record<string, string | boolean>
  body: string
}

export type MarkdownContainerMapping =
  | string
  | {
      component: string
      props?: (ctx: MarkdownContainerContext) => Record<string, unknown>
    }`,
    },
    paragraphs: [
      '通过 `components` 将 Markdown 元素（`code`、`blockquote`、`table`、`img` 和 `a`）或通过 `containers` 将自定义容器（`:::name ... :::`）直接映射为零 VDOM 的 Vue SFC 组件。启用且命中至少一处映射时，扩展返回虚拟 `sfc` 交由核心编译器按正常页面流程编译（`ContentTransformResult.sfc` + `CompilePageOptions.inlineSource`）；未配置或未命中时继续走纯 `rawHtml` 快路径。',
      '两种映射写法均支持：直接传组件导入路径字符串（使用默认 props），或传 `{ component, props }` 对象自定义 props 转换函数。路径支持 `@/` 别名和 npm 包子路径导入。',
      '围栏代码块会自动解析信息串（如 ```` ```ts title="vite.config.ts" ````），拆出 `lang`、`meta`、`title` 和布尔/键值 `attrs`。若同时配置了 `highlight`，每个代码块只会调用一次 `highlight(code, lang)`，结果通过 `highlightedHtml` 传入组件上下文和默认 props。',
      '安全与体积行为保持不变：图片和链接在调用 `props()` 前已完成相对路径重写与危险协议拦截；普通正文 HTML 在占位符展开前执行 `html` 策略并自动标记 `v-pre`，确保文档里的 `{{ count }}`、`v-if` 等示例不会被当作模板表达式解析（渲染结果中不会保留 `v-pre` 属性）。纯静态映射组件编译后仍为 0 B JS（兼容 `strictStatic: true`），交互组件自动去重拆为共享 `assets/js/components/*.js`。',
      '`getPages()` 仍只返回轻量元信息（`path`、`route`、`slug`、`frontmatter`、`excerpt` 和 `headings`），不会打包组件或全文 HTML。提取摘要和标题时会自动展开已注册的 `:::name ... :::` 容器内容，未注册的 `:::foo` 原样保留。',
    ],
    table: {
      headers: ['目标', '上下文（ctx）', '默认 props（字符串简写时）', '默认插槽'],
      rows: [
        [
          '`code`',
          '`code`、`lang`、`meta`、`title?`、`attrs`、`highlightedHtml?`',
          '`{ code, lang, title?, highlightedHtml? }`',
          '无',
        ],
        ['`blockquote`', '`html`、`text`', '`{}`', '内部渲染后的 Markdown'],
        ['`table`', '`html`', '`{}`', '渲染后的 `<table>...</table>`'],
        ['`img`', '`src`、`alt`、`title?`（已重写和校验）', '`{ src, alt, title? }`', '无'],
        [
          '`a`',
          '`href`、`title?`、`text`、`isExternal`（已重写和校验）',
          '`{ href, title? }`',
          '内部行内内容',
        ],
        [
          '`containers[name]`',
          '`name`、`title?`、`params`、`attrs`、`body`',
          '`{ name, title?, params, attrs }`',
          '递归渲染后的内部 Markdown（支持嵌套容器）',
        ],
      ],
    },
    codes: [
      {
        lang: 'ts',
        title: 'vite.config.ts：字符串简写与对象映射',
        content: `import { markdown } from '@vue-static-template/markdown'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    vueStatic({
      extensions: [
        markdown({
          highlight: (code, lang) => highlightToHtml(code, lang),
          components: {
            // 字符串简写：直接接收默认 props（code、lang、title?、highlightedHtml?）
            code: '@vue-static-template/lulu/LuCodeBlock.vue',
          },
          containers: {
            // 对象映射：自定义传入组件的 props
            tip: {
              component: '@vue-static-template/lulu/LuAlert.vue',
              props: ({ title }) => ({ variant: 'info', title }),
            },
          },
        }),
      ],
    }),
  ],
})`,
      },
      {
        lang: 'md',
        title: 'docs/guide.md：在 Markdown 中使用容器与代码元数据',
        content: `:::tip 提示标题
正文中可以直接写 \`{{ count }}\` 或 \`v-if="open"\`，不会触发 Vue 模板求值。
:::

\`\`\`ts title="vite.config.ts"
export const ok = true
\`\`\``,
      },
    ],
  },
]
