<script>
definePageMeta({
  title: '404 · 页面未找到 · Vue Static Template',
  description: '您访问的页面不存在，可返回站点首页、文档目录或游乐场继续浏览。',
  lang: 'zh-CN',
})
</script>

<template>
  <main class="max-w-xl mx-auto px-4 sm:px-6 py-20 sm:py-24 text-center space-y-5">
    <p class="text-6xl font-extrabold text-emerald-600 dark:text-emerald-400">404</p>
    <h1 class="text-2xl font-bold text-slate-900 dark:text-slate-50">页面未找到</h1>
    <p class="text-slate-600 dark:text-slate-400 text-sm">
      你访问的地址不存在或已变更，可返回首页、查阅文档或前往游乐场。
    </p>
    <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
      <a
        href="./index.html"
        class="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold no-underline hover:bg-emerald-700"
      >
        返回首页
      </a>
      <a
        href="./docs/introduction.html"
        class="inline-block px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-sm font-semibold no-underline hover:border-emerald-400"
      >
        浏览文档
      </a>
      <a
        href="./playground/index.html"
        class="inline-block px-5 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-sm font-semibold no-underline"
      >
        进入游乐场
      </a>
    </div>
  </main>
</template>
