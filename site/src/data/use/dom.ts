import type { DocEntry } from '../doc-types.js'
import { useDomSections } from './sections/dom.js'

export const useDomDoc: DocEntry = {
  slug: 'dom',
  group: 'DOM 与浏览器',
  badgeClass:
    'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  title: 'DOM 副作用、事件与观察器',
  summary:
    '覆盖 useElementEffect、useEventListener、useResizeObserver、useIntersectionObserver、useClickOutside 与 useMediaQuery，统一支持 Ref / useTemplateRef / getter 输入并在作用域销毁时自动清理。',
  sections: useDomSections,
}
