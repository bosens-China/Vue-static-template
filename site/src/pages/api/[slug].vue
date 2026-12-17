<script>
interface ApiSection {
  id: string
  heading: string
  paragraphs: string[]
  tip?: { title: string; body: string }
  code?: { lang: string; title: string; content: string; highlightedHtml?: string }
  table?: { headers: string[]; rows: string[][] }
}

interface ApiDoc {
  slug: string
  group: string
  badgeClass: string
  title: string
  summary: string
  sections: ApiSection[]
}

interface NavItem {
  title: string
  href: string
}

const {
  article,
  prev = null,
  next = null,
} = defineProps<{
  article: ApiDoc
  prev?: NavItem | null
  next?: NavItem | null
}>()
</script>

<template>
  <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_210px] gap-10 items-start">
    <article class="doc-article min-w-0 space-y-10">
      <header class="space-y-3 pb-6 border-b border-slate-200/80 dark:border-slate-800">
        <span
          class="inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold"
          :class="article.badgeClass"
        >
          {{ article.group }}
        </span>
        <h1
          class="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50 break-words"
        >
          {{ article.title }}
        </h1>
        <p class="text-base leading-relaxed text-slate-600 dark:text-slate-400">
          {{ article.summary }}
        </p>
      </header>

      <section
        v-for="section in article.sections"
        :id="section.id"
        class="doc-section space-y-4 scroll-mt-24"
      >
        <h2 class="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {{ section.heading }}
        </h2>

        <p
          v-for="paragraph in section.paragraphs"
          class="text-base leading-7 text-slate-700 dark:text-slate-300"
        >
          {{ paragraph }}
        </p>

        <div
          v-if="section.tip"
          class="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 px-5 py-4 space-y-1"
        >
          <p
            class="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300"
          >
            {{ section.tip.title }}
          </p>
          <p class="text-sm leading-6 text-emerald-900 dark:text-emerald-200">
            {{ section.tip.body }}
          </p>
        </div>

        <div
          v-if="section.code"
          class="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
        >
          <div
            class="flex items-center justify-between px-4 py-2 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400"
          >
            <span class="font-mono">{{ section.code.title }}</span>
            <span class="uppercase">{{ section.code.lang }}</span>
          </div>
          <div v-if="section.code.highlightedHtml" v-html="section.code.highlightedHtml"></div>
          <pre
            v-else
            class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-slate-800 dark:text-slate-100 m-0"
            >{{ section.code.content }}</pre>
        </div>

        <div
          v-if="section.table"
          class="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800"
        >
          <table class="doc-table w-full min-w-[600px] text-left text-sm border-collapse">
            <thead
              class="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            >
              <tr>
                <th
                  v-for="header in section.table.headers"
                  class="px-4 py-3 font-semibold whitespace-nowrap"
                >
                  {{ header }}
                </th>
              </tr>
            </thead>
            <tbody
              class="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-950/60"
            >
              <tr v-for="row in section.table.rows">
                <td
                  v-for="cell in row"
                  class="doc-cell px-4 py-3 text-slate-700 dark:text-slate-300 leading-6 align-top"
                >
                  {{ cell }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <nav
        class="pt-8 mt-10 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4"
      >
        <a
          v-if="prev"
          :href="prev.href"
          class="pager-link rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 no-underline block"
        >
          <span class="block text-xs text-slate-400 mb-1">← 上一篇</span>
          <span class="block text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            {{ prev.title }}
          </span>
        </a>
        <div v-else></div>

        <a
          v-if="next"
          :href="next.href"
          class="pager-link rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 no-underline text-right block"
        >
          <span class="block text-xs text-slate-400 mb-1">下一篇 →</span>
          <span class="block text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            {{ next.title }}
          </span>
        </a>
      </nav>
    </article>

    <aside
      class="hidden xl:block sticky top-24 space-y-3 pl-5 border-l border-slate-200/80 dark:border-slate-800"
    >
      <p class="text-xs font-bold uppercase tracking-wider text-slate-400">本页目录</p>
      <ul class="space-y-2 text-sm list-none p-0 m-0">
        <li v-for="section in article.sections">
          <a
            :href="'#' + section.id"
            class="toc-link no-underline text-slate-500 dark:text-slate-400"
          >
            {{ section.heading }}
          </a>
        </li>
      </ul>
    </aside>
  </div>
</template>

<style scoped>
.doc-table .doc-cell:first-child {
  white-space: nowrap;
}

.pager-link {
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;

  &:hover {
    border-color: #10b981;
    background-color: rgba(16, 185, 129, 0.08);
  }
}

.toc-link {
  transition: color 0.15s ease;

  &:hover {
    color: #10b981;
  }
}
</style>
