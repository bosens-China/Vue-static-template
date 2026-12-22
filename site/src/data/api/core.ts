import type { DocEntry } from '../doc-types.js'
import { coreExtraSections } from './sections/core-extra.js'

export const coreApiDoc: DocEntry = {
  slug: 'core',
  group: '编程式与扩展 API',
  badgeClass:
    'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  title: '@vue-static-template/core',
  summary:
    '纯编译内核 @vue-static-template/core，不含文件系统读取和 HTML 壳组装。提供 Node.js 默认入口、零 Node.js 依赖的 ./browser 入口与 ./reactivity 轻信号内核，适合自定义构建器、浏览器在线游乐场和边缘运行时。',
  sections: [
    {
      id: 'compile-page',
      heading: 'compilePage(options)',
      badge: 'Node.js',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/core',
        content: `function compilePage(options: CompilePageOptions): Promise<CompilePageResult>

interface CompilePageOptions {
  entryFile: string
  resolver: StaticDataResolver
  props?: Record<string, unknown>
  layouts?: string[]
  pagePrefix?: string
  routePath?: string
  rootPrefix?: string
  cleanUrls?: boolean
  indexRoutes?: ReadonlySet<string>
  pageContext?: Partial<PageContext>
  rawHtml?: string
  styleFileName?: string
  scriptFileName?: string
  metaOverride?: PageMeta
  format?: FormatOption
  runtime?: CompilerRuntime
  identityRegistry?: ComponentIdentityRegistry
  compileCache?: CompilePageCache
}

interface CompilePageResult {
  html: string
  styles: CompiledAsset[]
  scripts: CompiledAsset[]
  localModules?: CompiledLocalModule[]
  npmImports: string[]
  usedFiles: string[]
  meta?: PageMeta
  warnings?: CompileDiagnostic[]
}`,
      },
      paragraphs: [
        '`compilePage()` 是编译完整页面的纯内核入口，负责子组件递归展开、副作用共享 CSS 与作用域样式去重、轻响应式 JS 模块生成，以及按固定层叠顺序输出样式数组。',
        '传入 `layouts` 时，祖先到同级 `layout.vue` 会由外向内嵌套，子页面挂载在最内层 `<slot />`。多页批量构建时可传入共享的 `compileCache` 和 `identityRegistry`，跨页复用 SFC 解析结果并保持稳定的组件 ID。',
      ],
      table: {
        headers: ['选项', '类型', '默认值和说明'],
        rows: [
          ['entryFile', 'string', '必填；入口页面 .vue 文件的绝对路径'],
          [
            'resolver',
            'StaticDataResolver',
            '必填；负责路径解析、文件读取、二进制读取、资源 URL 映射和静态数据加载',
          ],
          ['props?', 'Record<string, unknown>', '传递给入口页面的静态初始 props'],
          ['layouts?', 'string[]', '祖先 layout.vue 绝对路径数组（由外向内排序）'],
          ['pagePrefix?', 'string', "默认 'index'；页面自有产物路径前缀（如 'docs/syntax'）"],
          ['routePath?', 'string', "当前标准化路由路径（如 '/docs/syntax'），注入布局 currentPath"],
          [
            'rootPrefix?',
            'string',
            "相对根路径前缀（如 './'、'../' 或 Vite base），注入布局和页面",
          ],
          ['cleanUrls?', 'boolean', '默认 false；用于编译期 href() 解析是否生成无后缀目录链接'],
          [
            'indexRoutes?',
            'ReadonlySet<string>',
            '无尾斜杠的目录索引路由集合（如 "/playground"），供 href() 正确拼接',
          ],
          [
            'pageContext?',
            'Partial<PageContext>',
            '覆写或补充 usePage() 返回的页面上下文（含 site、url 和 frontmatter）',
          ],
          [
            'rawHtml?',
            'string',
            '直接传入已预渲染的 HTML 正文（如内容扩展产出的 Markdown HTML），仍参与外层 layout.vue 嵌套',
          ],
          [
            'styleFileName?',
            'string',
            "共享样式文件名（如 'assets/css/components/docs-slug.css'），用于批量页去重",
          ],
          ['scriptFileName?', 'string', '覆盖入口脚本文件名，用于统一批量页入口脚本去重'],
          [
            'metaOverride?',
            'PageMeta',
            '合并覆盖页面内静态 definePageMeta，并同步注入布局 pageTitle',
          ],
          [
            'format?',
            'boolean | CodeFormatter',
            '默认 true；使用内置轻量排版器，设为 false 关闭，或传入自定义回调',
          ],
          [
            'runtime?',
            'CompilerRuntime',
            '默认 nodeRuntime；可注入自定义 AST 或格式化运行时适配器',
          ],
          [
            'identityRegistry?',
            'ComponentIdentityRegistry',
            '跨页共享组件作用域与文件名注册表，由 createComponentIdentityRegistry() 创建',
          ],
          [
            'compileCache?',
            'CompilePageCache',
            '跨页共享 SFC AST、脚本分析与作用域 CSS 缓存，由 createCompilePageCache() 创建',
          ],
        ],
      },
      code: {
        lang: 'ts',
        title: '示例：编译带嵌套布局与跨页缓存的文档页',
        content: `import {
  compilePage,
  createCompilePageCache,
  createComponentIdentityRegistry,
} from '@vue-static-template/core'

const compileCache = createCompilePageCache()
const identityRegistry = createComponentIdentityRegistry()

const result = await compilePage({
  entryFile: '/abs/src/pages/docs/[slug].vue',
  layouts: ['/abs/src/pages/layout.vue', '/abs/src/pages/docs/layout.vue'],
  pagePrefix: 'docs/introduction',
  routePath: '/docs/introduction',
  rootPrefix: '../',
  styleFileName: 'assets/css/components/docs-slug.css',
  metaOverride: { title: '设计初衷和选包指南 · 文档', description: '设计理念' },
  props: { article },
  resolver,
  compileCache,
  identityRegistry,
  format: true,
})`,
      },
      tip: {
        title: '注意事项',
        body: 'Node.js 入口默认挂载 nodeRuntime（基于 oxc-parser、oxc-transform 和零依赖内置轻量排版器）。静态 v-if 为假的分支及其子组件不会进入 usedFiles、styles 或 scripts。需要开箱即用的文件解析和 HTML 壳组装，请改用独立包 @vue-static-template/node。',
      },
    },
    {
      id: 'compile-sfc',
      heading: 'compileSfc(source, filePath, options?)',
      badge: 'Node.js',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/core',
        content: `function compileSfc(
  source: string,
  filePath: string,
  options?: CompileSfcOptions,
): Promise<CompiledComponent>

interface CompileSfcOptions {
  props?: Record<string, unknown>
  format?: FormatOption
  runtime?: CompilerRuntime
}

interface CompiledComponent {
  id: string
  name: string
  filePath: string
  html: string
  css: string
  js: string
  hasInteraction: boolean
  usedNpmPackages: string[]
}`,
      },
      paragraphs: [
        '`compileSfc()` 对单个 `.vue` 字符串执行解析、规范校验、静态求值和代码生成，适合在构建脚本、文档示例对照和单元测试中独立调用。',
      ],
      table: {
        headers: ['返回字段', '类型', '说明'],
        rows: [
          ['id 和 name', 'string', '确定性组件作用域标识和标准化组件名'],
          ['html、css 和 js', 'string', '编译并按需格式化后的原生 HTML、CSS 和 JS 字符串'],
          [
            'hasInteraction',
            'boolean',
            '组件是否包含响应式状态、事件或 DOM 交互（false 时 js 为空）',
          ],
          ['usedNpmPackages', 'string[]', '组件浏览器端脚本实际引用的第三方 npm 包名列表'],
        ],
      },
      code: {
        lang: 'ts',
        title: '示例：独立编译单个 SFC 字符串',
        content: `import { compileSfc } from '@vue-static-template/core'

const source = \`<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const count = ref(0)
function inc() { count.value++ }
</script>
<template><button @click="inc">{{ count }}</button></template>\`

const compiled = await compileSfc(source, 'Counter.vue', { format: true })
console.log(compiled.html, compiled.js)`,
      },
    },
    ...coreExtraSections,
  ],
}
